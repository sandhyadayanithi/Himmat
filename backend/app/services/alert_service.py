"""Emergency alert lifecycle management, FCM dispatch, and idempotency control."""

from datetime import datetime, timezone, timedelta
import json
import logging
import uuid
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.config import get_settings
from app.models.alert import AlertEvent, EmergencyNotificationLog
from app.models.contact import TrustedContact
from app.schemas.alert import (
    AlertCreateRequest,
    AlertResponse,
    NotificationLogItem,
    AlertListResponse,
)
from app.schemas.risk import SafetyCheckRespondRequest, SafetyCheckRespondResponse
from app.services.notification_service import notification_service
from app.services.location_service import location_service
from app.services.risk_engine import risk_engine

logger = logging.getLogger("hershield.alert_service")
settings = get_settings()

DEFAULT_MOCK_CONTACTS = [
    {
        "id": "mock_contact_1",
        "name": "Priya Sharma",
        "phone": "+91 98765 43210",
        "relationship": "Sister",
        "fcm_token": "mock_fcm_token_priya_123",
        "is_primary": True,
    },
    {
        "id": "mock_contact_2",
        "name": "Ananya Verma",
        "phone": "+91 98111 22334",
        "relationship": "Mother",
        "fcm_token": "mock_fcm_token_ananya_456",
        "is_primary": False,
    },
]


class AlertService:
    """Handles emergency dispatch, idempotency, duplicate suppression, and escalation."""

    def create_emergency_alert(
        self,
        request: AlertCreateRequest,
        db: Session,
        authenticated_user: Optional[Any] = None,
    ) -> AlertResponse:
        """Create emergency alert with strict idempotency and duplicate notification prevention."""
        user_id = (
            authenticated_user.id
            if authenticated_user is not None
            else (request.user_id or "mock_user_123")
        )
        session_id = request.session_id
        now = datetime.now(timezone.utc)

        logger.info(
            "SOS alert requested: auth_user_id=%s request_user_id=%s session_id=%s source=%s",
            authenticated_user.id if authenticated_user is not None else None,
            request.user_id,
            session_id,
            request.trigger_source,
        )

        # 1. Idempotency Key Validation
        if request.idempotency_key:
            existing_by_key = (
                db.query(AlertEvent)
                .filter(AlertEvent.idempotency_key == request.idempotency_key)
                .first()
            )
            if existing_by_key:
                logger.info(
                    "Idempotency hit: Alert with key '%s' already exists (%s). Suppressing duplicate.",
                    request.idempotency_key,
                    existing_by_key.id,
                )
                resp = self._format_alert_response(existing_by_key)
                resp.idempotent_replay = True
                return resp

        # 2. Cooldown & Duplicate Alert Prevention
        # Prevent spamming contacts if an active alert was generated within cooldown window
        # Manual SOS uses a shorter 10s debounce so deliberate manual clicks aren't blocked by earlier checks
        cooldown_seconds = 10 if request.trigger_source == "MANUAL_SOS" else settings.ALERT_COOLDOWN_SECONDS
        cooldown_cutoff = now - timedelta(seconds=cooldown_seconds)
        recent_alert = (
            db.query(AlertEvent)
            .filter(
                AlertEvent.session_id == session_id,
                AlertEvent.severity == request.severity,
                AlertEvent.status.in_(["TRIGGERED", "DISPATCHED", "DELIVERED"]),
                AlertEvent.created_at >= cooldown_cutoff,
            )
            .order_by(desc(AlertEvent.created_at))
            .first()
        )
        if recent_alert:
            logger.info(
                "Duplicate alert suppressed for session %s within %ds cooldown window. Existing alert: %s",
                session_id,
                cooldown_seconds,
                recent_alert.id,
            )
            resp = self._format_alert_response(recent_alert)
            resp.idempotent_replay = True
            return resp

        # 3. Resolve Real User & Pull Latest GPS Coordinates
        from app.modules.safety_session.models import EmergencyContact, SafetySession, User

        real_user = authenticated_user
        if not real_user and session_id:
            sess = db.query(SafetySession).filter(SafetySession.id == session_id).first()
            if sess and sess.user_id:
                real_user = db.query(User).filter(User.id == sess.user_id).first()
        if not real_user and user_id:
            real_user = (
                db.query(User)
                .filter((User.id == user_id) | (User.firebase_uid == user_id))
                .first()
            )

        logger.info(
            "SOS user resolution: resolved_user_id=%s has_real_user=%s",
            real_user.id if real_user else user_id,
            bool(real_user),
        )

        effective_user_name = (
            request.user_name
            or (real_user.full_name if real_user and real_user.full_name else None)
            or "HerShield User"
        )

        latitude = request.latitude
        longitude = request.longitude
        if latitude is None or longitude is None:
            latest_loc = location_service.get_latest_location(session_id, db)
            if latest_loc:
                latitude = latest_loc.latitude
                longitude = latest_loc.longitude

        maps_link = request.maps_link or (
            f"https://maps.google.com/?q={latitude},{longitude}"
            if (latitude is not None and longitude is not None)
            else None
        )
        location_str = request.address or (
            f"{latitude:.5f}, {longitude:.5f}"
            if (latitude is not None and longitude is not None)
            else "Location unavailable"
        )

        # 4. Create Alert Record (starts as TRIGGERED; promoted to DISPATCHED only after confirmed delivery)
        alert = AlertEvent(
            session_id=session_id,
            user_id=real_user.id if real_user else user_id,
            severity=request.severity,
            status="TRIGGERED",
            trigger_source=request.trigger_source,
            idempotency_key=request.idempotency_key,
            risk_score=request.risk_score,
            latitude=latitude,
            longitude=longitude,
            address=request.address or (location_str if latitude is not None else "Location unavailable"),
            notes=request.notes,
            created_at=now,
        )
        db.add(alert)
        db.commit()
        db.refresh(alert)

        # 5. Collect All Trusted Contacts (EmergencyContact + TrustedContact)
        contact_targets: List[Dict[str, Any]] = []
        seen_phones: set[str] = set()
        user_ids_to_check = {uid for uid in [real_user.id if real_user else None, user_id] if uid}
        contact_source = "none"

        try:
            if user_ids_to_check:
                emergency_contacts = (
                    db.query(EmergencyContact)
                    .filter(EmergencyContact.user_id.in_(list(user_ids_to_check)))
                    .all()
                )
                if emergency_contacts:
                    contact_source = "emergency_contacts"
                for ec in emergency_contacts:
                    clean_phone = (ec.phone or "").strip()
                    if clean_phone and clean_phone not in seen_phones:
                        seen_phones.add(clean_phone)
                        contact_targets.append(
                            {
                                "id": ec.id,
                                "name": ec.name,
                                "phone": clean_phone,
                                "fcm_token": None,
                                "push_target_id": None,
                                "email": None,
                            }
                        )

                trusted_contacts = (
                    db.query(TrustedContact)
                    .filter(TrustedContact.user_id.in_(list(user_ids_to_check)))
                    .all()
                )
                if trusted_contacts:
                    contact_source = (
                        f"{contact_source}+trusted_contacts"
                        if contact_source != "none"
                        else "trusted_contacts"
                    )
                for tc in trusted_contacts:
                    clean_phone = (tc.phone or "").strip()
                    if clean_phone and clean_phone not in seen_phones:
                        seen_phones.add(clean_phone)
                        contact_targets.append(
                            {
                                "id": tc.id,
                                "name": tc.name,
                                "phone": clean_phone,
                                "fcm_token": tc.fcm_token,
                                "push_target_id": getattr(tc, "push_target_id", None),
                                "email": getattr(tc, "email", None),
                            }
                        )
        except Exception as exc:
            logger.error(
                "SOS contact lookup error: resolved_user_id=%s error=%s",
                real_user.id if real_user else user_id,
                exc,
            )
            raise RuntimeError(f"Failed to retrieve trusted contacts: {exc}") from exc

        # Demo-mode fallback ONLY for the intended demo user when no DB contacts exist,
        # without inserting or mutating rows in trusted_contacts during alert creation.
        if not contact_targets and not real_user and user_id == "mock_user_123":
            contact_source = "demo_fallback"
            for item in DEFAULT_MOCK_CONTACTS:
                clean_phone = (item["phone"] or "").strip()
                if clean_phone and clean_phone not in seen_phones:
                    seen_phones.add(clean_phone)
                    contact_targets.append(
                        {
                            "id": item["id"],
                            "name": item["name"],
                            "phone": clean_phone,
                            "fcm_token": item.get("fcm_token"),
                            "push_target_id": None,
                            "email": None,
                        }
                    )

        logger.info(
            "SOS contacts retrieved: alert_id=%s source=%s count=%d",
            alert.id,
            contact_source,
            len(contact_targets),
        )

        # 6. Format Concise SMS & Push Messages with User Name, Location, and Google Maps Link
        alert_data = {
            "alert_id": alert.id,
            "session_id": session_id,
            "severity": request.severity,
            "latitude": str(latitude) if latitude is not None else "",
            "longitude": str(longitude) if longitude is not None else "",
            "maps_link": maps_link or "",
        }
        is_manual = request.trigger_source == "MANUAL_SOS"
        status_phrase = (
            f"Emergency SOS triggered by {effective_user_name}"
            if is_manual
            else f"Distress detected for {effective_user_name}"
        )
        maps_part = f" Maps: {maps_link}." if maps_link else ""
        sms_message = (
            f"SOS ALERT: {status_phrase}. Current location: {location_str}.{maps_part} "
            f"Please check on them immediately."
        )
        push_title = f"SOS ALERT: {effective_user_name}"

        sms_sent_count = 0
        sms_failed_count = 0

        for contact in contact_targets:
            # A. Bird SMS to Contact's phone number
            try:
                sms_res = notification_service.send_sms(
                    phone_number=contact["phone"],
                    message=sms_message,
                    data=alert_data,
                )
                sms_status = sms_res.status if getattr(sms_res, "success", True) else "FAILED"
                if sms_status != "FAILED":
                    sms_sent_count += 1
                else:
                    sms_failed_count += 1

                sms_log = EmergencyNotificationLog(
                    alert_id=alert.id,
                    contact_id=contact["id"],
                    contact_name=contact["name"],
                    contact_target=contact["phone"],
                    channel="BIRD_SMS",
                    status=sms_status,
                    provider_message_id=sms_res.provider_message_id,
                    fcm_message_id=sms_res.provider_message_id,
                    payload_json=json.dumps(sms_res.payload),
                    error_message=getattr(sms_res, "error", None),
                    sent_at=now,
                )
                db.add(sms_log)
            except Exception as exc:
                sms_failed_count += 1
                logger.error(
                    "Failed to send Bird SMS to %s (%s): %s",
                    contact["name"],
                    contact["phone"],
                    exc,
                )
                db.add(
                    EmergencyNotificationLog(
                        alert_id=alert.id,
                        contact_id=contact["id"],
                        contact_name=contact["name"],
                        contact_target=contact["phone"],
                        channel="BIRD_SMS",
                        status="FAILED",
                        payload_json=json.dumps({"error": str(exc)}),
                        error_message=str(exc),
                        sent_at=now,
                    )
                )

            # B. Appwrite Web Push to contact target (if configured or mock)
            push_target = (
                contact["push_target_id"]
                or contact["fcm_token"]
                or f"mock_target_{contact['id']}"
            )
            try:
                push_res = notification_service.send_push(
                    target_token=push_target,
                    title=push_title,
                    body=sms_message,
                    data=alert_data,
                )
                push_log = EmergencyNotificationLog(
                    alert_id=alert.id,
                    contact_id=contact["id"],
                    contact_name=contact["name"],
                    contact_target=push_target,
                    channel="APPWRITE_PUSH",
                    status=push_res.status,
                    provider_message_id=push_res.provider_message_id,
                    fcm_message_id=push_res.provider_message_id,
                    payload_json=json.dumps(push_res.payload),
                    sent_at=now,
                )
                db.add(push_log)
            except Exception as exc:
                logger.error("Failed to send Appwrite Push to %s: %s", contact["name"], exc)

            # C. Optional Bird Email (if contact has email address)
            if contact["email"] and notification_service.email_provider.is_configured:
                try:
                    email_res = notification_service.send_email(
                        email_address=contact["email"],
                        subject=push_title,
                        body=sms_message,
                        data=alert_data,
                    )
                    email_log = EmergencyNotificationLog(
                        alert_id=alert.id,
                        contact_id=contact["id"],
                        contact_name=contact["name"],
                        contact_target=contact["email"],
                        channel="BIRD_EMAIL",
                        status=email_res.status,
                        provider_message_id=email_res.provider_message_id,
                        fcm_message_id=email_res.provider_message_id,
                        payload_json=json.dumps(email_res.payload),
                        sent_at=now,
                    )
                    db.add(email_log)
                except Exception as exc:
                    logger.error("Failed to send Bird Email to %s: %s", contact["email"], exc)

        # Promote alert status ONLY when actual SMS delivery is confirmed
        if sms_sent_count > 0 and sms_failed_count > 0:
            alert.status = "PARTIAL"
        elif sms_sent_count > 0:
            alert.status = "DISPATCHED"
        elif len(contact_targets) == 0:
            alert.status = "NO_CONTACTS"
        else:
            alert.status = "FAILED"

        logger.info(
            "SOS alert completed: alert_id=%s final_status=%s sms_sent=%d sms_failed=%d total_contacts=%d",
            alert.id,
            alert.status,
            sms_sent_count,
            sms_failed_count,
            len(contact_targets),
        )

        db.commit()
        db.refresh(alert)

        return self._format_alert_response(
            alert,
            user_name=effective_user_name,
            maps_link=maps_link,
        )

    def get_alerts(
        self,
        db: Session,
        session_id: Optional[str] = None,
        status: Optional[str] = None,
        severity: Optional[str] = None,
        trigger_source: Optional[str] = None,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
        user_ids: Optional[List[str]] = None,
        session_ids: Optional[List[str]] = None,
        limit: int = 50,
    ) -> AlertListResponse:
        """Fetch alert history with rich filtering by user, session, status, severity, trigger source, and date range."""
        from sqlalchemy import or_

        query = db.query(AlertEvent).order_by(desc(AlertEvent.created_at))
        if user_ids is not None or session_ids is not None:
            ownership_clauses = []
            if user_ids:
                ownership_clauses.append(AlertEvent.user_id.in_(user_ids))
            if session_ids:
                ownership_clauses.append(AlertEvent.session_id.in_(session_ids))
            if ownership_clauses:
                query = query.filter(or_(*ownership_clauses))
            else:
                return AlertListResponse(total=0, alerts=[])

        if session_id:
            query = query.filter(AlertEvent.session_id == session_id)
        if status:
            query = query.filter(AlertEvent.status == status.upper())
        if severity:
            query = query.filter(AlertEvent.severity == severity.upper())
        if trigger_source:
            query = query.filter(AlertEvent.trigger_source == trigger_source.upper())
        if start_date:
            query = query.filter(AlertEvent.created_at >= start_date)
        if end_date:
            query = query.filter(AlertEvent.created_at <= end_date)

        alerts = query.limit(limit).all()
        return AlertListResponse(
            total=len(alerts),
            alerts=[self._format_alert_response(a) for a in alerts],
        )

    def resolve_alert(
        self, alert_id: str, notes: str, db: Session
    ) -> Optional[AlertResponse]:
        """Resolve active alert with safety PIN or confirmation."""
        alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
        if not alert:
            return None

        alert.status = "RESOLVED"
        alert.resolved_at = datetime.now(timezone.utc)
        if notes:
            alert.notes = (alert.notes or "") + f" | Resolved: {notes}"
        db.commit()
        db.refresh(alert)

        # Notify contacts of cancellation/resolution
        for notif in alert.notifications:
            notification_service.send_push(
                target_token=notif.contact_target or f"mock_target_{notif.contact_id}",
                title="Himmat Update: Alert Resolved",
                body=f"Safety confirmed by user. Emergency alert {alert.id} has been marked safe.",
                data={"alert_id": alert.id, "status": "RESOLVED"},
            )

        return self._format_alert_response(alert)

    def handle_safety_check_response(
        self, request: SafetyCheckRespondRequest, db: Session
    ) -> SafetyCheckRespondResponse:
        """Handle user response to a discreet safety check prompt.

        Follows graduated escalation policy:
        - SAFE: Clears any active alert and resets risk engine temporal window.
        - DURESS: Triggers immediate silent CRITICAL emergency alert without alerting potential aggressor.
        - TIMEOUT: Invokes non-response policy: non-response alone is NOT proof of danger.
        """
        session_id = request.session_id

        if request.response.upper() == "SAFE":
            # User confirmed they are safe
            risk_engine.clear_session(session_id)
            # Resolve any pending alerts for this session
            active_alerts = (
                db.query(AlertEvent)
                .filter(
                    AlertEvent.session_id == session_id,
                    AlertEvent.status.in_(["TRIGGERED", "DISPATCHED"]),
                )
                .all()
            )
            for a in active_alerts:
                a.status = "RESOLVED"
                a.resolved_at = datetime.now(timezone.utc)
                a.notes = (a.notes or "") + " | Confirmed SAFE by user via discreet check"
            db.commit()

            return SafetyCheckRespondResponse(
                session_id=session_id,
                status="RESOLVED",
                action_taken="SAFETY_CONFIRMED",
                message="Safety check confirmed. Session returned to normal monitoring.",
                escalated_to_alert=False,
            )

        elif request.response.upper() == "DURESS":
            # Silent duress trigger (e.g. forced to type or duress button)
            logger.warning("Duress code triggered for session %s!", session_id)
            alert_resp = self.create_emergency_alert(
                AlertCreateRequest(
                    session_id=session_id,
                    severity="CRITICAL",
                    trigger_source="DURESS_TRIGGER",
                    notes="Discreet duress code activated by user during safety check",
                    idempotency_key=f"duress_{session_id}_{int(datetime.now(timezone.utc).timestamp())}",
                ),
                db=db,
            )
            return SafetyCheckRespondResponse(
                session_id=session_id,
                status="ESCALATED",
                action_taken="EMERGENCY_DISPATCHED",
                message="Emergency protocol initiated.",
                escalated_to_alert=True,
                alert_id=alert_resp.alert_id,
            )

        else:
            # TIMEOUT / NON-RESPONSE
            # Requirement: Non-response alone must not be treated as proof of danger!
            policy_result = risk_engine.register_missed_safety_check(session_id)
            return SafetyCheckRespondResponse(
                session_id=session_id,
                status=policy_result["status"],
                action_taken=policy_result["action"],
                message=policy_result["message"],
                escalated_to_alert=policy_result["dispatch_emergency"],
            )

    def _format_alert_response(
        self,
        alert: AlertEvent,
        user_name: Optional[str] = None,
        maps_link: Optional[str] = None,
    ) -> AlertResponse:
        """Format AlertEvent ORM into AlertResponse matching contracts/alert.schema.json."""
        notifs = []
        if alert.notifications:
            for n in alert.notifications:
                msg_id = getattr(n, "provider_message_id", None) or n.fcm_message_id
                notifs.append(
                    NotificationLogItem(
                        id=n.id,
                        contact_id=n.contact_id,
                        contact_name=n.contact_name,
                        contact_target=n.contact_target,
                        channel=n.channel,
                        status=n.status,
                        provider_message_id=msg_id,
                        fcm_message_id=msg_id,
                        sent_at=n.sent_at.isoformat() if n.sent_at else None,
                    )
                )

        resolved_maps_link = maps_link or (
            f"https://maps.google.com/?q={alert.latitude},{alert.longitude}"
            if (alert.latitude is not None and alert.longitude is not None)
            else None
        )

        return AlertResponse(
            alert_id=alert.id,
            session_id=alert.session_id,
            severity=alert.severity,
            status=alert.status,
            trigger_source=alert.trigger_source,
            user_id=alert.user_id,
            user_name=user_name,
            risk_score=alert.risk_score,
            latitude=alert.latitude,
            longitude=alert.longitude,
            address=alert.address,
            maps_link=resolved_maps_link,
            notes=alert.notes,
            created_at=alert.created_at.isoformat() if alert.created_at else None,
            resolved_at=alert.resolved_at.isoformat() if alert.resolved_at else None,
            notifications=notifs,
            idempotent_replay=False,
        )


alert_service = AlertService()

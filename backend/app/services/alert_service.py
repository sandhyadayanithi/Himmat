"""Emergency alert lifecycle management, Appwrite Push dispatch, and idempotency control."""

from datetime import datetime, timezone, timedelta
import json
import logging
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import desc, or_

from app.config import get_settings
from app.models.alert import AlertEvent, EmergencyNotificationLog
from app.models.contact import TrustedContact
from app.shared.datetime_utils import to_utc_iso
from app.schemas.alert import (
    AlertCreateRequest,
    AlertResponse,
    NotificationLogItem,
    AlertListResponse,
    IncomingAlertItem,
    IncomingAlertListResponse,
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
        "recipient_user_id": "mock_recipient_1",
        "name": "Priya Sharma",
        "email": "priya.mock@himmat.local",
        "fcm_token": "mock_fcm_token_priya_123",
    },
    {
        "id": "mock_contact_2",
        "recipient_user_id": "mock_recipient_2",
        "name": "Ananya Verma",
        "email": "ananya.mock@himmat.local",
        "fcm_token": "mock_fcm_token_ananya_456",
    },
]


class AlertService:
    """Handles emergency push dispatch, persistent in-app notifications, and acknowledgements."""

    def create_emergency_alert(
        self,
        request: AlertCreateRequest,
        db: Session,
        authenticated_user: Optional[Any] = None,
    ) -> AlertResponse:
        """Create emergency alert with idempotency, persistent in-app records, and Appwrite Push."""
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
                    "Idempotency hit: Alert with key '%s' already exists (%s).",
                    request.idempotency_key,
                    existing_by_key.id,
                )
                resp = self._format_alert_response(existing_by_key)
                resp.idempotent_replay = True
                return resp

        # 2. Cooldown & Duplicate Alert Prevention
        cooldown_seconds = 10 if request.trigger_source == "MANUAL_SOS" else settings.ALERT_COOLDOWN_SECONDS
        cooldown_cutoff = now - timedelta(seconds=cooldown_seconds)
        recent_alert = (
            db.query(AlertEvent)
            .filter(
                AlertEvent.session_id == session_id,
                AlertEvent.severity == request.severity,
                AlertEvent.status.in_(["UNACKNOWLEDGED", "ACKNOWLEDGED", "CREATED", "QUEUED", "SENT", "DISPATCHED", "PARTIAL"]),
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
        from app.modules.safety_session.models import EmergencyContact, SafetySession, User, UserDevice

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

        effective_user_name = (
            request.user_name
            or (real_user.full_name if real_user and real_user.full_name else None)
            or "Someone you trust"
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

        # 4. Create Alert Record (starts as CREATED)
        alert = AlertEvent(
            session_id=session_id,
            user_id=real_user.id if real_user else user_id,
            severity=request.severity,
            status="CREATED",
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

        # 5. Resolve Trusted Contacts to Himmat User IDs
        contact_targets: List[Dict[str, Any]] = []
        seen_recipient_keys: set[str] = set()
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
                    recipient_uid = ec.contact_user_id
                    if not recipient_uid and ec.email:
                        matched = (
                            db.query(User)
                            .filter(User.email.ilike(ec.email.strip()))
                            .first()
                        )
                        if matched:
                            recipient_uid = matched.id
                    dedupe_key = recipient_uid or ec.id
                    if dedupe_key not in seen_recipient_keys:
                        seen_recipient_keys.add(dedupe_key)
                        contact_targets.append(
                            {
                                "id": ec.id,
                                "recipient_user_id": recipient_uid,
                                "name": ec.name,
                                "email": ec.email,
                                "mock_target": None,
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
                    recipient_uid = None
                    if tc.email:
                        matched = (
                            db.query(User)
                            .filter(User.email.ilike(tc.email.strip()))
                            .first()
                        )
                        if matched:
                            recipient_uid = matched.id
                    dedupe_key = recipient_uid or tc.id
                    if dedupe_key not in seen_recipient_keys:
                        seen_recipient_keys.add(dedupe_key)
                        contact_targets.append(
                            {
                                "id": tc.id,
                                "recipient_user_id": recipient_uid,
                                "name": tc.name,
                                "email": getattr(tc, "email", None),
                                "mock_target": getattr(tc, "push_target_id", None) or tc.fcm_token,
                            }
                        )
        except Exception as exc:
            logger.error(
                "SOS contact lookup error: resolved_user_id=%s error=%s",
                real_user.id if real_user else user_id,
                exc,
            )
            raise RuntimeError(f"Failed to retrieve trusted contacts: {exc}") from exc

        # Demo-mode fallback ONLY for mock_user_123 when no DB contacts exist
        if not contact_targets and not real_user and user_id == "mock_user_123":
            contact_source = "demo_fallback"
            for item in DEFAULT_MOCK_CONTACTS:
                contact_targets.append(
                    {
                        "id": item["id"],
                        "recipient_user_id": item["recipient_user_id"],
                        "name": item["name"],
                        "email": item["email"],
                        "mock_target": item["fcm_token"],
                    }
                )

        logger.info(
            "SOS contacts retrieved: alert_id=%s source=%s count=%d",
            alert.id,
            contact_source,
            len(contact_targets),
        )

        # 6. Build Safe Push Payload (no sensitive tokens/phones)
        push_title = "🚨 Emergency SOS Alert"
        push_body = (
            "Someone you trust has triggered an SOS alert. "
            "Open Himmat immediately to check their location and respond."
        )
        push_data = {
            "alert_id": alert.id,
            "session_id": session_id,
            "type": "SOS_ALERT",
            "severity": request.severity,
            "sender_name": effective_user_name,
            "route": f"/alerts?id={alert.id}",
        }

        notif_statuses: List[str] = []

        # 7. Universal In-App Notification + Native Push Dispatch for Registered Mobile Devices
        for contact in contact_targets:
            recipient_uid = contact.get("recipient_user_id")
            active_devices = []
            if recipient_uid:
                active_devices = (
                    db.query(UserDevice)
                    .filter(
                        UserDevice.user_id == recipient_uid,
                        UserDevice.is_active.is_(True),
                    )
                    .all()
                )

            # Identify eligible registered native mobile devices (Android / iOS)
            mobile_devices = [
                d for d in active_devices
                if d.platform.lower() in ("android", "ios") and (d.device_token or d.appwrite_target_id)
            ]
            device_tokens = [d.device_token for d in mobile_devices if d.device_token]
            target_ids = [d.appwrite_target_id for d in mobile_devices if d.appwrite_target_id]
            primary_device_id = mobile_devices[0].id if mobile_devices else None

            # Fallback mock target only for mock/demo contact items in test environment
            if not target_ids and not device_tokens and contact.get("mock_target"):
                target_ids = [contact["mock_target"]]

            if not target_ids and not device_tokens:
                # Recipient has no registered native mobile devices:
                # Universal persistent in-app SOS notification is created!
                # Do NOT attempt push. Do NOT treat as failure.
                notif_statuses.append("CREATED")
                db.add(
                    EmergencyNotificationLog(
                        alert_id=alert.id,
                        recipient_user_id=recipient_uid,
                        device_id=None,
                        contact_id=contact["id"],
                        contact_name=contact["name"],
                        contact_target=recipient_uid or contact["id"],
                        channel="IN_APP",
                        status="CREATED",
                        error_message=None,
                        sent_at=now,
                    )
                )
                continue

            # Recipient has registered mobile devices:
            # 1. Direct FCM Push for real native devices (bypassing third-party proxy)
            # 2. Appwrite Push for multi-channel / webhook / test compatibility
            push_status = "SENT"
            provider_msg_id = None
            fcm_msg_id = None
            push_error = None

            # Always dispatch directly to FCM if device tokens are present
            if device_tokens:
                try:
                    from app.services.fcm_push_service import fcm_push_service
                    fcm_res = fcm_push_service.send_push_to_devices(
                        device_tokens=device_tokens,
                        title=push_title,
                        body=push_body,
                        data=push_data,
                        correlation_id=alert.id,
                    )
                    if fcm_res.success:
                        fcm_msg_id = fcm_res.provider_message_id
                        push_status = fcm_res.status
                    if fcm_res.invalid_tokens:
                        for it in fcm_res.invalid_tokens:
                            for d in active_devices:
                                if d.device_token == it:
                                    d.is_active = False
                except Exception as exc:
                    logger.warning("FCM direct dispatch error for contact=%s: %s", contact["id"], exc)

            # Also dispatch via Appwrite targets (for tests & Appwrite dashboard tracking)
            if target_ids:
                try:
                    push_res = notification_service.send_push_to_targets(
                        target_ids=target_ids,
                        title=push_title,
                        body=push_body,
                        data=push_data,
                    )
                    push_status = push_res.status if getattr(push_res, "success", True) else "FAILED"
                    provider_msg_id = push_res.provider_message_id
                    if not push_res.success:
                        push_error = getattr(push_res, "error", None)
                except Exception as exc:
                    logger.error("Failed Appwrite Push for contact=%s: %s", contact["id"], exc)
                    if not fcm_msg_id:
                        push_status = "FAILED"
                        push_error = str(exc)
            elif fcm_msg_id:
                push_status = "SENT"
                provider_msg_id = fcm_msg_id

            notif_statuses.append(push_status)
            db.add(
                EmergencyNotificationLog(
                    alert_id=alert.id,
                    recipient_user_id=recipient_uid,
                    device_id=primary_device_id,
                    contact_id=contact["id"],
                    contact_name=contact["name"],
                    contact_target=",".join(target_ids or [mask_token(t) for t in device_tokens]),
                    channel="APPWRITE_PUSH" if target_ids else "FCM_PUSH",
                    status=push_status,
                    provider_message_id=provider_msg_id,
                    fcm_message_id=fcm_msg_id or provider_msg_id,
                    payload_json=json.dumps(push_data) if push_data else None,
                    error_message=push_error,
                    sent_at=now,
                )
            )

        alert.status = self._compute_alert_status(len(contact_targets), notif_statuses)
        logger.info(
            "SOS alert completed: alert_id=%s final_status=%s statuses=%s total_contacts=%d",
            alert.id,
            alert.status,
            notif_statuses,
            len(contact_targets),
        )

        db.commit()
        db.refresh(alert)

        return self._format_alert_response(
            alert,
            user_name=effective_user_name,
            maps_link=maps_link,
        )

    def _compute_alert_status(self, total_contacts: int, notif_statuses: List[str]) -> str:
        """Derive AlertEvent.status according to the unified 3-state SOS lifecycle.
        - UNACKNOWLEDGED: SOS triggered, awaiting contact response.
        - ACKNOWLEDGED: At least one contact has acknowledged the SOS.
        - RESOLVED: Sender has confirmed safe and resolved the emergency.
        - NO_CONTACTS: No trusted contacts were configured.
        """
        if total_contacts == 0:
            return "NO_CONTACTS"
        if any(s == "ACKNOWLEDGED" for s in notif_statuses):
            return "ACKNOWLEDGED"
        return "UNACKNOWLEDGED"

    def refresh_alert_delivery_statuses(self, alert: AlertEvent, db: Session) -> None:
        """Poll Appwrite Messaging for any QUEUED push logs and sync downstream results."""
        if alert.status == "RESOLVED":
            return
        push_logs = [n for n in (alert.notifications or []) if n.channel in ("APPWRITE_PUSH", "FCM_PUSH")]
        if not push_logs:
            return

        changed = False
        for log in push_logs:
            if log.status == "QUEUED" and log.provider_message_id:
                remote = notification_service.push_provider.fetch_message_status(log.provider_message_id)
                if remote and (remote["status"] != log.status or remote.get("error") != log.error_message):
                    log.status = remote["status"]
                    if remote.get("error"):
                        log.error_message = remote["error"]
                    changed = True

        if changed:
            alert.status = self._compute_alert_status(
                len(push_logs), [n.status for n in push_logs]
            )
            db.commit()
            db.refresh(alert)

    def apply_push_delivery_webhook(
        self,
        provider_message_id: str,
        status: str,
        error_message: Optional[str],
        db: Session,
    ) -> Optional[AlertResponse]:
        """Handle downstream Appwrite push delivery status callbacks."""
        logs = (
            db.query(EmergencyNotificationLog)
            .filter(EmergencyNotificationLog.provider_message_id == provider_message_id)
            .all()
        )
        if not logs:
            return None

        normalized = status.strip().upper()
        for log in logs:
            if log.status not in ("OPENED", "ACKNOWLEDGED") and normalized in ("SENT", "QUEUED", "FAILED"):
                log.status = normalized
            if error_message:
                log.error_message = error_message

        alert = db.query(AlertEvent).filter(AlertEvent.id == logs[0].alert_id).first()
        if alert and alert.status != "RESOLVED":
            push_logs = [n for n in (alert.notifications or []) if n.channel in ("APPWRITE_PUSH", "FCM_PUSH")]
            alert.status = self._compute_alert_status(
                len(push_logs), [n.status for n in push_logs]
            )
        db.commit()
        if alert:
            db.refresh(alert)
            return self._format_alert_response(alert)
        return None

    def get_incoming_alerts(self, recipient_user_id: str, db: Session, limit: int = 50) -> IncomingAlertListResponse:
        """Fetch all persistent emergency alerts intended for the authenticated recipient."""
        from app.modules.safety_session.models import User

        rows = (
            db.query(EmergencyNotificationLog, AlertEvent)
            .join(AlertEvent, EmergencyNotificationLog.alert_id == AlertEvent.id)
            .filter(EmergencyNotificationLog.recipient_user_id == recipient_user_id)
            .order_by(desc(AlertEvent.created_at))
            .limit(limit)
            .all()
        )

        sender_ids = {alert.user_id for _, alert in rows if alert.user_id}
        sender_names: Dict[str, str] = {}
        if sender_ids:
            for u in db.query(User).filter(User.id.in_(list(sender_ids))).all():
                sender_names[u.id] = u.full_name or u.email

        items: List[IncomingAlertItem] = []
        for notif, alert in rows:
            maps_link = (
                f"https://maps.google.com/?q={alert.latitude},{alert.longitude}"
                if (alert.latitude is not None and alert.longitude is not None)
                else None
            )
            items.append(
                IncomingAlertItem(
                    alert_id=alert.id,
                    notification_id=notif.id,
                    sender_user_id=alert.user_id,
                    sender_name=sender_names.get(alert.user_id or "", "Trusted Contact"),
                    severity=alert.severity,
                    trigger_source=alert.trigger_source,
                    alert_status=alert.status,
                    notification_status=notif.status,
                    latitude=alert.latitude,
                    longitude=alert.longitude,
                    address=alert.address,
                    maps_link=maps_link,
                    created_at=to_utc_iso(alert.created_at),
                    opened_at=to_utc_iso(notif.opened_at),
                    acknowledged_at=to_utc_iso(notif.acknowledged_at),
                )
            )
        return IncomingAlertListResponse(total=len(items), alerts=items)

    def get_alert_for_user(
        self, alert_id: str, user_id: str, firebase_uid: Optional[str], db: Session
    ) -> Optional[AlertResponse]:
        """Return alert details ONLY if user is the sender or an intended recipient."""
        from app.modules.safety_session.models import User

        alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
        if not alert:
            return None

        is_sender = alert.user_id in {uid for uid in (user_id, firebase_uid) if uid}
        is_recipient = any(
            n.recipient_user_id == user_id for n in (alert.notifications or [])
        )
        if not is_sender and not is_recipient:
            return None

        has_queued = any(n.status == "QUEUED" for n in (alert.notifications or []))
        if has_queued and alert.status != "RESOLVED":
            self.refresh_alert_delivery_statuses(alert, db)

        sender_name = None
        if alert.user_id:
            sender = db.query(User).filter(User.id == alert.user_id).first()
            if sender:
                sender_name = sender.full_name
        return self._format_alert_response(alert, user_name=sender_name)

    def mark_notification_opened(self, alert_id: str, recipient_user_id: str, db: Session) -> Optional[AlertResponse]:
        """Mark a recipient's notification as OPENED when they open the SOS screen."""
        notif = (
            db.query(EmergencyNotificationLog)
            .filter(
                EmergencyNotificationLog.alert_id == alert_id,
                EmergencyNotificationLog.recipient_user_id == recipient_user_id,
            )
            .first()
        )
        if not notif:
            return None

        now = datetime.now(timezone.utc)
        if notif.opened_at is None:
            notif.opened_at = now
        if notif.status not in ("OPENED", "ACKNOWLEDGED"):
            notif.status = "OPENED"

        alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
        db.commit()
        if alert:
            db.refresh(alert)
            return self._format_alert_response(alert)
        return None

    def acknowledge_alert(self, alert_id: str, recipient_user_id: str, db: Session) -> Optional[AlertResponse]:
        """Record recipient's 'I'm responding' acknowledgement on the emergency alert."""
        notif = (
            db.query(EmergencyNotificationLog)
            .filter(
                EmergencyNotificationLog.alert_id == alert_id,
                EmergencyNotificationLog.recipient_user_id == recipient_user_id,
            )
            .first()
        )
        if not notif:
            return None

        now = datetime.now(timezone.utc)
        if notif.opened_at is None:
            notif.opened_at = now
        notif.acknowledged_at = now
        notif.status = "ACKNOWLEDGED"

        alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
        if alert and alert.status != "RESOLVED":
            alert.status = "ACKNOWLEDGED"
        db.commit()
        if alert:
            db.refresh(alert)
            return self._format_alert_response(alert)
        return None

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
        for a in alerts:
            if a.status != "RESOLVED" and any(n.status == "QUEUED" for n in (a.notifications or [])):
                self.refresh_alert_delivery_statuses(a, db)

        return AlertListResponse(
            total=len(alerts),
            alerts=[self._format_alert_response(a) for a in alerts],
        )

    def resolve_alert(
        self,
        alert_id: str,
        notes: str,
        db: Session,
        resolving_user_id: Optional[str] = None,
    ) -> Optional[AlertResponse]:
        """Resolve active alert and notify contacts. Only the SOS sender may resolve."""
        alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
        if not alert:
            return None

        # Authorization: Only the SOS sender can resolve their emergency
        if resolving_user_id and alert.user_id and resolving_user_id != alert.user_id:
            from fastapi import HTTPException
            raise HTTPException(
                status_code=403,
                detail="Only the SOS sender can resolve their emergency alert.",
            )

        alert.status = "RESOLVED"
        alert.resolved_at = datetime.now(timezone.utc)
        alert.resolved_by_user_id = resolving_user_id or alert.user_id
        if notes:
            alert.notes = (alert.notes or "") + f" | Resolved: {notes}"
        db.commit()
        db.refresh(alert)

        target_ids = [
            notif.contact_target
            for notif in (alert.notifications or [])
            if notif.contact_target and not notif.contact_target.startswith("mock_")
        ]
        if target_ids:
            notification_service.send_push_to_targets(
                target_ids=target_ids,
                title="Himmat Update: Alert Resolved",
                body="Your trusted contact has marked the emergency alert as safe.",
                data={"alert_id": alert.id, "status": "RESOLVED", "route": f"/alerts?id={alert.id}"},
            )

        return self._format_alert_response(alert)

    def handle_safety_check_response(
        self, request: SafetyCheckRespondRequest, db: Session
    ) -> SafetyCheckRespondResponse:
        """Handle user response to a safety check prompt."""
        session_id = request.session_id

        if request.response.upper() == "SAFE":
            risk_engine.clear_session(session_id)
            active_alerts = (
                db.query(AlertEvent)
                .filter(
                    AlertEvent.session_id == session_id,
                    AlertEvent.status.in_(["CREATED", "QUEUED", "SENT", "DISPATCHED"]),
                )
                .all()
            )
            for a in active_alerts:
                a.status = "RESOLVED"
                a.resolved_at = datetime.now(timezone.utc)
                a.notes = (a.notes or "") + " | Confirmed SAFE by user"
            db.commit()

            return SafetyCheckRespondResponse(
                session_id=session_id,
                status="RESOLVED",
                action_taken="SAFETY_CONFIRMED",
                message="Safety check confirmed. Session returned to normal monitoring.",
                escalated_to_alert=False,
            )

        elif request.response.upper() == "DURESS":
            logger.warning("Duress code triggered for session %s!", session_id)
            alert_resp = self.create_emergency_alert(
                AlertCreateRequest(
                    session_id=session_id,
                    severity="CRITICAL",
                    trigger_source="DURESS_TRIGGER",
                    notes="Silent duress PIN entered by user during safety check.",
                    idempotency_key=f"duress_{session_id}",
                ),
                db=db,
            )
            return SafetyCheckRespondResponse(
                session_id=session_id,
                status="DURESS_DISPATCHED",
                action_taken="EMERGENCY_DISPATCHED",
                message="Discreet check recorded.",
                escalated_to_alert=True,
                alert_id=alert_resp.alert_id,
            )

        else:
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
        """Format AlertEvent ORM into AlertResponse."""
        notifs = []
        if alert.notifications:
            for n in alert.notifications:
                msg_id = getattr(n, "provider_message_id", None) or n.fcm_message_id
                notifs.append(
                    NotificationLogItem(
                        id=n.id,
                        recipient_user_id=getattr(n, "recipient_user_id", None),
                        device_id=getattr(n, "device_id", None),
                        contact_id=n.contact_id,
                        contact_name=n.contact_name,
                        contact_target=n.contact_target,
                        channel=n.channel,
                        status=n.status,
                        provider_message_id=msg_id,
                        fcm_message_id=msg_id,
                        error_message=getattr(n, "error_message", None),
                        sent_at=to_utc_iso(n.sent_at),
                        opened_at=to_utc_iso(getattr(n, "opened_at", None)),
                        acknowledged_at=to_utc_iso(getattr(n, "acknowledged_at", None)),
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
            created_at=to_utc_iso(alert.created_at),
            resolved_at=to_utc_iso(alert.resolved_at),
            resolved_by_user_id=getattr(alert, "resolved_by_user_id", None),
            notifications=notifs,
            idempotent_replay=False,
        )


alert_service = AlertService()

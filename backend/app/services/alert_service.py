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

    def _ensure_mock_contacts(self, user_id: str, db: Session):
        """Seed default contacts if none exist for user."""
        existing = db.query(TrustedContact).filter(TrustedContact.user_id == user_id).first()
        if not existing:
            for item in DEFAULT_MOCK_CONTACTS:
                contact = TrustedContact(
                    id=item["id"],
                    user_id=user_id,
                    name=item["name"],
                    phone=item["phone"],
                    relationship=item["relationship"],
                    fcm_token=item["fcm_token"],
                    is_primary=item["is_primary"],
                )
                db.add(contact)
            db.commit()

    def create_emergency_alert(
        self, request: AlertCreateRequest, db: Session
    ) -> AlertResponse:
        """Create emergency alert with strict idempotency and duplicate notification prevention."""
        user_id = request.user_id or "mock_user_123"
        session_id = request.session_id
        now = datetime.now(timezone.utc)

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
        cooldown_cutoff = now - timedelta(seconds=settings.ALERT_COOLDOWN_SECONDS)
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
                settings.ALERT_COOLDOWN_SECONDS,
                recent_alert.id,
            )
            resp = self._format_alert_response(recent_alert)
            resp.idempotent_replay = True
            return resp

        # 3. Pull latest GPS coordinates if not directly supplied
        latitude = request.latitude
        longitude = request.longitude
        if latitude is None or longitude is None:
            latest_loc = location_service.get_latest_location(session_id, db)
            if latest_loc:
                latitude = latest_loc.latitude
                longitude = latest_loc.longitude

        # 4. Create Alert Record
        alert = AlertEvent(
            session_id=session_id,
            user_id=user_id,
            severity=request.severity,
            status="DISPATCHED",
            trigger_source=request.trigger_source,
            idempotency_key=request.idempotency_key,
            risk_score=request.risk_score,
            latitude=latitude,
            longitude=longitude,
            address=request.address or "Live GPS coordinates broadcasted",
            notes=request.notes,
            created_at=now,
        )
        db.add(alert)
        db.commit()
        db.refresh(alert)

        # 5. Dispatch Multi-Channel Notifications (Bird SMS & Appwrite Push) to Trusted Contacts
        self._ensure_mock_contacts(user_id, db)
        contacts = db.query(TrustedContact).filter(TrustedContact.user_id == user_id).all()

        alert_data = {
            "alert_id": alert.id,
            "session_id": session_id,
            "severity": request.severity,
            "latitude": str(latitude),
            "longitude": str(longitude),
        }
        title = f"HERShield EMERGENCY ALERT: Immediate attention needed for user!"
        body = f"High distress detected at GPS {latitude or 'unknown'}, {longitude or 'unknown'}. Source: {request.trigger_source}."

        for contact in contacts:
            # A. Bird SMS to Contact's phone number
            sms_res = notification_service.send_sms(
                phone_number=contact.phone,
                message=f"{title}\n{body}",
                data=alert_data,
            )
            sms_log = EmergencyNotificationLog(
                alert_id=alert.id,
                contact_id=contact.id,
                contact_name=contact.name,
                contact_target=contact.phone,
                channel="BIRD_SMS",
                status=sms_res.status,
                provider_message_id=sms_res.provider_message_id,
                fcm_message_id=sms_res.provider_message_id,
                payload_json=json.dumps(sms_res.payload),
                sent_at=now,
            )
            db.add(sms_log)

            # B. Appwrite Web Push to contact target (if configured or mock)
            push_target = contact.push_target_id or contact.fcm_token or f"mock_target_{contact.id}"
            push_res = notification_service.send_push(
                target_token=push_target,
                title=title,
                body=body,
                data=alert_data,
            )
            push_log = EmergencyNotificationLog(
                alert_id=alert.id,
                contact_id=contact.id,
                contact_name=contact.name,
                contact_target=push_target,
                channel="APPWRITE_PUSH",
                status=push_res.status,
                provider_message_id=push_res.provider_message_id,
                fcm_message_id=push_res.provider_message_id,
                payload_json=json.dumps(push_res.payload),
                sent_at=now,
            )
            db.add(push_log)

            # C. Optional Bird Email (if contact has email address)
            if contact.email and notification_service.email_provider.is_configured:
                email_res = notification_service.send_email(
                    email_address=contact.email,
                    subject=title,
                    body=body,
                    data=alert_data,
                )
                email_log = EmergencyNotificationLog(
                    alert_id=alert.id,
                    contact_id=contact.id,
                    contact_name=contact.name,
                    contact_target=contact.email,
                    channel="BIRD_EMAIL",
                    status=email_res.status,
                    provider_message_id=email_res.provider_message_id,
                    fcm_message_id=email_res.provider_message_id,
                    payload_json=json.dumps(email_res.payload),
                    sent_at=now,
                )
                db.add(email_log)

        db.commit()
        db.refresh(alert)

        return self._format_alert_response(alert)

    def get_alerts(
        self,
        db: Session,
        session_id: Optional[str] = None,
        status: Optional[str] = None,
        severity: Optional[str] = None,
        trigger_source: Optional[str] = None,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
        limit: int = 50,
    ) -> AlertListResponse:
        """Fetch alert history with rich filtering by session, status, severity, trigger source, and date range."""
        query = db.query(AlertEvent).order_by(desc(AlertEvent.created_at))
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
                title="HERShield Update: Alert Resolved",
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

    def _format_alert_response(self, alert: AlertEvent) -> AlertResponse:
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

        return AlertResponse(
            alert_id=alert.id,
            session_id=alert.session_id,
            severity=alert.severity,
            status=alert.status,
            trigger_source=alert.trigger_source,
            user_id=alert.user_id,
            risk_score=alert.risk_score,
            latitude=alert.latitude,
            longitude=alert.longitude,
            address=alert.address,
            notes=alert.notes,
            created_at=alert.created_at.isoformat() if alert.created_at else None,
            resolved_at=alert.resolved_at.isoformat() if alert.resolved_at else None,
            notifications=notifs,
            idempotent_replay=False,
        )


alert_service = AlertService()

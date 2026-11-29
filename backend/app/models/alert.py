"""Emergency alerts and notification delivery logs."""

from datetime import datetime, timezone
import json
import uuid
from sqlalchemy import Column, String, Float, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from app.database import Base


class AlertEvent(Base):
    """Emergency alert records with idempotency tracking and graduation state."""

    __tablename__ = "alert_events"

    id = Column(String(36), primary_key=True, default=lambda: f"alert_{uuid.uuid4().hex[:12]}")
    session_id = Column(String(64), index=True, nullable=False)
    user_id = Column(String(64), index=True, default="mock_user_123")
    severity = Column(String(16), nullable=False)  # LOW, MEDIUM, HIGH, CRITICAL
    status = Column(String(32), default="UNACKNOWLEDGED", nullable=False)  # UNACKNOWLEDGED, ACKNOWLEDGED, RESOLVED, NO_CONTACTS
    trigger_source = Column(String(32), nullable=False)  # AUTOMATIC_VOICE_RISK, MANUAL_SOS, SAFETY_CHECK_TIMEOUT, DURESS_TRIGGER
    idempotency_key = Column(String(128), index=True, nullable=True, unique=True)
    risk_score = Column(Float, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    address = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    resolved_at = Column(DateTime, nullable=True)
    resolved_by_user_id = Column(String(64), nullable=True)

    notifications = relationship(
        "EmergencyNotificationLog",
        back_populates="alert",
        cascade="all, delete-orphan",
        lazy="joined"
    )

    def to_dict(self):
        return {
            "alert_id": self.id,
            "session_id": self.session_id,
            "user_id": self.user_id,
            "severity": self.severity,
            "status": self.status,
            "trigger_source": self.trigger_source,
            "idempotency_key": self.idempotency_key,
            "risk_score": round(self.risk_score, 4) if self.risk_score is not None else None,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "address": self.address,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "resolved_by_user_id": self.resolved_by_user_id,
            "notifications": [n.to_dict() for n in self.notifications] if self.notifications else [],
        }


class EmergencyNotificationLog(Base):
    """Persistent per-recipient emergency notification and acknowledgement log."""

    __tablename__ = "emergency_notification_logs"

    id = Column(String(36), primary_key=True, default=lambda: f"notif_{uuid.uuid4().hex[:12]}")
    alert_id = Column(String(36), ForeignKey("alert_events.id", ondelete="CASCADE"), nullable=False)
    recipient_user_id = Column(String(36), index=True, nullable=True)
    device_id = Column(String(36), nullable=True)
    contact_id = Column(String(64), nullable=False)
    contact_name = Column(String(128), nullable=False)
    contact_target = Column(String(255), nullable=False)  # Appwrite target ID or user ID
    channel = Column(String(32), default="APPWRITE_PUSH", nullable=False)
    status = Column(String(16), default="CREATED", nullable=False)  # CREATED, QUEUED, SENT, FAILED, OPENED, ACKNOWLEDGED
    provider_message_id = Column(String(128), nullable=True)
    fcm_message_id = Column(String(128), nullable=True)
    payload_json = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    sent_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    opened_at = Column(DateTime, nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)

    alert = relationship("AlertEvent", back_populates="notifications")

    def to_dict(self):
        payload = None
        if self.payload_json:
            try:
                payload = json.loads(self.payload_json)
            except Exception:
                payload = self.payload_json

        msg_id = self.provider_message_id or self.fcm_message_id
        return {
            "id": self.id,
            "alert_id": self.alert_id,
            "recipient_user_id": self.recipient_user_id,
            "device_id": self.device_id,
            "contact_id": self.contact_id,
            "contact_name": self.contact_name,
            "contact_target": self.contact_target,
            "channel": self.channel,
            "status": self.status,
            "provider_message_id": msg_id,
            "fcm_message_id": msg_id,
            "payload": payload,
            "error_message": self.error_message,
            "sent_at": self.sent_at.isoformat() if self.sent_at else None,
            "opened_at": self.opened_at.isoformat() if self.opened_at else None,
            "acknowledged_at": self.acknowledged_at.isoformat() if self.acknowledged_at else None,
        }

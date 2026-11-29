"""Pydantic schemas for emergency alerts and contact notifications."""

from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class AlertCreateRequest(BaseModel):
    """Payload to trigger an emergency alert."""

    session_id: str
    severity: str = Field(default="HIGH", description="LOW, MEDIUM, HIGH, or CRITICAL")
    trigger_source: str = Field(
        default="MANUAL_SOS",
        description="AUTOMATIC_VOICE_RISK, MANUAL_SOS, SAFETY_CHECK_TIMEOUT, DURESS_TRIGGER"
    )
    user_id: Optional[str] = "mock_user_123"
    user_name: Optional[str] = None
    risk_score: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    maps_link: Optional[str] = None
    notes: Optional[str] = None
    idempotency_key: Optional[str] = None


class NotificationLogItem(BaseModel):
    id: str
    recipient_user_id: Optional[str] = None
    device_id: Optional[str] = None
    contact_id: str
    contact_name: str
    contact_target: str
    channel: str
    status: str
    provider_message_id: Optional[str] = None
    fcm_message_id: Optional[str] = None
    error_message: Optional[str] = None
    sent_at: Optional[str] = None
    opened_at: Optional[str] = None
    acknowledged_at: Optional[str] = None


class IncomingAlertItem(BaseModel):
    """Persistent in-app SOS alert item visible to a trusted contact recipient."""

    alert_id: str
    notification_id: str
    sender_user_id: Optional[str] = None
    sender_name: str
    severity: str
    trigger_source: str
    alert_status: str
    notification_status: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    maps_link: Optional[str] = None
    created_at: Optional[str] = None
    opened_at: Optional[str] = None
    acknowledged_at: Optional[str] = None


class IncomingAlertListResponse(BaseModel):
    total: int
    alerts: List[IncomingAlertItem]


class AlertResponse(BaseModel):
    """Matches contracts/alert.schema.json required keys with rich metadata."""

    alert_id: str
    session_id: str
    severity: str
    status: str = "UNACKNOWLEDGED"
    trigger_source: str = "MANUAL_SOS"
    user_id: Optional[str] = "mock_user_123"
    user_name: Optional[str] = None
    risk_score: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    maps_link: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None
    resolved_at: Optional[str] = None
    resolved_by_user_id: Optional[str] = None
    notifications: List[NotificationLogItem] = Field(default_factory=list)
    idempotent_replay: bool = False

    model_config = {
        "json_schema_extra": {
            "example": {
                "alert_id": "alert_f81d4fae7dec",
                "session_id": "session_123",
                "severity": "HIGH",
                "status": "DISPATCHED",
                "trigger_source": "MANUAL_SOS",
            }
        }
    }


class AlertListResponse(BaseModel):
    total: int
    alerts: List[AlertResponse]


class AlertResolveRequest(BaseModel):
    alert_id: str
    notes: Optional[str] = "Resolved by user"
    pin: Optional[str] = None

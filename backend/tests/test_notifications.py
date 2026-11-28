"""Tests for Appwrite Push, Bird SMS, optional Bird Email, and notification service abstraction."""

import pytest
from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_sms import BirdSMSProvider
from app.services.notifications.bird_email import BirdEmailProvider
from app.services.notification_service import notification_service
from app.models.alert import EmergencyNotificationLog


def test_appwrite_push_provider_mock_fallback():
    """Appwrite Push gracefully falls back to mock dispatch when unconfigured."""
    provider = AppwritePushProvider()
    result = provider.send_notification(
        target="mock_target_user_1",
        title="Emergency Test",
        body="This is an emergency test push notification.",
        data={"alert_id": "test_alert_1"},
    )
    assert result.channel == "APPWRITE_PUSH"
    assert result.success is True
    assert result.status in ("MOCK_SENT", "SENT", "DELIVERED")
    assert result.provider_message_id is not None
    assert result.provider_message_id.startswith("appwrite_push_")


def test_bird_sms_provider_mock_fallback():
    """Bird SMS provider gracefully formats and dispatches SMS alerts."""
    provider = BirdSMSProvider()
    result = provider.send_notification(
        target="+91 98765 43210",
        title="HERShield EMERGENCY",
        body="Immediate distress detected at live GPS coordinates.",
    )
    assert result.channel == "BIRD_SMS"
    assert result.success is True
    assert result.status in ("MOCK_SENT", "SENT", "DELIVERED")
    assert result.provider_message_id is not None
    assert result.provider_message_id.startswith("bird_sms_")
    assert result.payload["recipient"] == "+91 98765 43210"


def test_optional_bird_email_provider():
    """Bird Email provider is strictly optional and handles unconfigured state without error."""
    provider = BirdEmailProvider()
    # Unconfigured should safely return MOCK_SENT or SKIPPED without throwing
    result = provider.send_notification(
        target="emergency_contact@example.com",
        title="HERShield Alert",
        body="Emergency alert notification.",
    )
    assert result.channel == "BIRD_EMAIL"
    assert result.success is True

    # Empty target should be skipped
    empty_result = provider.send_notification(
        target="",
        title="HERShield Alert",
        body="Emergency alert notification.",
    )
    assert empty_result.status == "SKIPPED"


def test_multi_channel_emergency_alert_dispatch(client, db_session):
    """Triggering an alert dispatches both Bird SMS and Appwrite Push to contacts."""
    payload = {
        "session_id": "session_multi_channel_test",
        "severity": "CRITICAL",
        "trigger_source": "MANUAL_SOS",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "notes": "Testing multi-channel Appwrite Push and Bird SMS dispatch",
    }
    response = client.post("/api/v1/alerts", json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["severity"] == "CRITICAL"
    assert len(data["notifications"]) >= 2

    # Check channels recorded in response
    channels = {n["channel"] for n in data["notifications"]}
    assert "BIRD_SMS" in channels
    assert "APPWRITE_PUSH" in channels

    # Verify logs in database
    db_logs = (
        db_session.query(EmergencyNotificationLog)
        .filter(EmergencyNotificationLog.alert_id == data["alert_id"])
        .all()
    )
    assert len(db_logs) >= 2
    db_channels = {log.channel for log in db_logs}
    assert "BIRD_SMS" in db_channels
    assert "APPWRITE_PUSH" in db_channels


def test_health_check_reports_osm_and_appwrite(client):
    """Health check endpoint reports OpenStreetMap provider and Appwrite status."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["map_provider"] == "OpenStreetMap"
    assert "appwrite_configured" in data
    assert "bird_sms_configured" in data
    assert "bird_email_configured" in data

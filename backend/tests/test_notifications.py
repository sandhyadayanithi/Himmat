"""Tests for Appwrite Push Notifications and notification service abstraction."""

from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_email import BirdEmailProvider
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
    assert result.status in ("MOCK_SENT", "SENT", "QUEUED")
    assert result.provider_message_id is not None
    assert result.provider_message_id.startswith("appwrite_push_")


def test_optional_email_provider():
    """Optional Email provider handles unconfigured state without error."""
    provider = BirdEmailProvider()
    result = provider.send_notification(
        target="emergency_contact@example.com",
        title="HERShield Alert",
        body="Emergency alert notification.",
    )
    assert result.channel == "BIRD_EMAIL"
    assert result.success is True

    empty_result = provider.send_notification(
        target="",
        title="HERShield Alert",
        body="Emergency alert notification.",
    )
    assert empty_result.status == "SKIPPED"


def test_push_emergency_alert_dispatch(client, db_session):
    """Triggering an alert dispatches Appwrite Push to contacts and persists logs."""
    payload = {
        "session_id": "session_push_channel_test",
        "severity": "CRITICAL",
        "trigger_source": "MANUAL_SOS",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "notes": "Testing Appwrite Push dispatch",
    }
    response = client.post("/api/v1/alerts", json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["severity"] == "CRITICAL"
    assert len(data["notifications"]) >= 1

    channels = {n["channel"] for n in data["notifications"]}
    assert channels == {"APPWRITE_PUSH"}

    db_logs = (
        db_session.query(EmergencyNotificationLog)
        .filter(EmergencyNotificationLog.alert_id == data["alert_id"])
        .all()
    )
    assert len(db_logs) >= 1
    assert {log.channel for log in db_logs} == {"APPWRITE_PUSH"}


def test_health_check_reports_osm_and_appwrite(client):
    """Health check endpoint reports OpenStreetMap provider and Appwrite Push status."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["map_provider"] == "OpenStreetMap"
    assert "appwrite_configured" in data
    assert "appwrite_push_configured" in data
    assert "bird_sms_configured" not in data

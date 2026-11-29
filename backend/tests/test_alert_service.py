"""Tests for emergency alert creation, FCM dispatch, idempotency, and deduplication."""

import pytest


def test_create_alert_and_notifications(client):
    payload = {
        "session_id": "session_alert_1",
        "severity": "HIGH",
        "trigger_source": "MANUAL_SOS",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "notes": "Test manual SOS trigger",
    }
    response = client.post("/api/v1/alerts", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "alert_id" in data
    assert data["session_id"] == "session_alert_1"
    assert data["severity"] == "HIGH"
    assert data["status"] == "DISPATCHED"
    assert data["idempotent_replay"] is False
    assert len(data["notifications"]) >= 1


def test_alert_idempotency(client):
    """Submitting the same idempotency key must return the existing alert without creating duplicate."""
    key = "idem_key_unique_test_123"
    payload = {
        "session_id": "session_alert_2",
        "severity": "HIGH",
        "trigger_source": "AUTOMATIC_VOICE_RISK",
        "idempotency_key": key,
    }

    # First request
    resp1 = client.post("/api/v1/alerts", json=payload)
    assert resp1.status_code == 200
    data1 = resp1.json()
    alert_id = data1["alert_id"]

    # Replay request with same key
    resp2 = client.post("/api/v1/alerts", json=payload)
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["alert_id"] == alert_id
    assert data2["idempotent_replay"] is True


def test_cooldown_duplicate_alert_prevention(client):
    """Submitting a second alert within cooldown window returns existing active alert."""
    payload1 = {
        "session_id": "session_cooldown_test",
        "severity": "CRITICAL",
        "trigger_source": "MANUAL_SOS",
    }
    resp1 = client.post("/api/v1/alerts", json=payload1)
    assert resp1.status_code == 200
    id1 = resp1.json()["alert_id"]

    # Immediate second alert for same session and severity
    payload2 = {
        "session_id": "session_cooldown_test",
        "severity": "CRITICAL",
        "trigger_source": "MANUAL_SOS",
    }
    resp2 = client.post("/api/v1/alerts", json=payload2)
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["alert_id"] == id1
    assert data2["idempotent_replay"] is True


def test_resolve_alert(client):
    # Create alert
    create_resp = client.post(
        "/api/v1/alerts",
        json={"session_id": "session_resolve", "severity": "HIGH", "trigger_source": "MANUAL_SOS"},
    )
    alert_id = create_resp.json()["alert_id"]

    # Resolve
    resolve_resp = client.post(
        "/api/v1/alerts/resolve",
        json={"alert_id": alert_id, "notes": "False alarm, I am fine"},
    )
    assert resolve_resp.status_code == 200
    data = resolve_resp.json()
    assert data["status"] == "RESOLVED"
    assert data["resolved_at"] is not None


def test_safety_check_duress_escalates(client):
    """Duress response to safety check secretly dispatches emergency alert."""
    resp = client.post(
        "/api/v1/risk/safety-check/respond",
        json={"session_id": "session_duress_test", "response": "DURESS", "pin": "9999"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ESCALATED"
    assert data["action_taken"] == "EMERGENCY_DISPATCHED"
    assert data["escalated_to_alert"] is True
    assert data["alert_id"] is not None


def test_safety_check_safe_response(client):
    """User confirming safe resolves safety check without dispatching emergency."""
    resp = client.post(
        "/api/v1/risk/safety-check/respond",
        json={"session_id": "session_safe_test", "response": "SAFE", "pin": "1234"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "RESOLVED"
    assert data["action_taken"] == "SAFETY_CONFIRMED"
    assert data["escalated_to_alert"] is False


def test_safety_check_timeout_non_response_policy(client):
    """Non-response alone records missed check and does not trigger direct emergency dispatch."""
    resp = client.post(
        "/api/v1/risk/safety-check/respond",
        json={"session_id": "session_timeout_test", "response": "TIMEOUT"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "CHECK_MISSED_LEVEL_1"
    assert data["action_taken"] == "ELEVATE_SAMPLING_RATE"
    assert data["escalated_to_alert"] is False


def test_get_alerts_filtering(client):
    """Filter alerts by status and severity."""
    # Create two distinct alerts
    client.post(
        "/api/v1/alerts",
        json={"session_id": "session_filter_1", "severity": "HIGH", "trigger_source": "MANUAL_SOS"},
    )
    client.post(
        "/api/v1/alerts",
        json={"session_id": "session_filter_2", "severity": "CRITICAL", "trigger_source": "MANUAL_SOS"},
    )

    # Filter by severity
    resp_crit = client.get("/api/v1/alerts?severity=CRITICAL")
    assert resp_crit.status_code == 200
    data_crit = resp_crit.json()
    assert all(a["severity"] == "CRITICAL" for a in data_crit["alerts"])

    # Filter by session_id
    resp_sess = client.get("/api/v1/alerts?session_id=session_filter_1")
    assert resp_sess.status_code == 200
    data_sess = resp_sess.json()
    assert len(data_sess["alerts"]) >= 1
    assert data_sess["alerts"][0]["session_id"] == "session_filter_1"


def test_repeated_sos_no_duplicate_trusted_contacts(client, db_session):
    """Triggering SOS multiple times for multiple users must never insert duplicate mock contacts."""
    from app.models.contact import TrustedContact

    # Seed mock_contact_1 owned by mock_user_123 beforehand (simulating existing DB row)
    if not db_session.query(TrustedContact).filter(TrustedContact.id == "mock_contact_1").first():
        db_session.add(
            TrustedContact(
                id="mock_contact_1",
                user_id="mock_user_123",
                name="Priya Sharma",
                phone="+91 98765 43210",
                relationship="Sister",
                is_primary=True,
            )
        )
        db_session.commit()

    # Create an existing trusted contact for a second user
    db_session.add(
        TrustedContact(
            id="real_contact_abc",
            user_id="user_abc",
            name="Mom",
            phone="+919999900000",
            relationship="Mother",
            is_primary=True,
        )
    )
    db_session.commit()
    initial_count = db_session.query(TrustedContact).count()

    # Trigger SOS for user_abc twice
    for idx in range(2):
        resp = client.post(
            "/api/v1/alerts",
            json={
                "session_id": f"session_user_abc_{idx}",
                "user_id": "user_abc",
                "severity": "HIGH",
                "trigger_source": "MANUAL_SOS",
                "latitude": 12.9716,
                "longitude": 77.5946,
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "DISPATCHED"
        sms_logs = [n for n in data["notifications"] if n["channel"] == "BIRD_SMS"]
        assert len(sms_logs) == 1
        assert sms_logs[0]["contact_target"] == "+919999900000"

    # Trigger SOS for a brand new user with no contacts (must NOT fail on duplicate mock_contact_1 PK)
    resp_new = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "session_user_no_contacts",
            "user_id": "user_without_contacts",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
        },
    )
    assert resp_new.status_code == 200
    assert db_session.query(TrustedContact).count() == initial_count



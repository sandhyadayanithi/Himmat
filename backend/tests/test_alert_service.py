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
    assert resp_new.json()["status"] == "NO_CONTACTS"
    assert db_session.query(TrustedContact).count() == initial_count


def test_sos_delivery_outcomes_and_location_failure(client, db_session, monkeypatch):
    """Verify alert.status and notification logs for zero contacts, SMS failure, partial delivery, and no location."""
    from app.models.contact import TrustedContact
    from app.services.alert_service import notification_service
    from app.services.notifications.base import NotificationDeliveryResult

    # 1. Zero trusted contacts + location failure
    resp_zero = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_zero_contacts",
            "user_id": "user_zero_contacts",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
        },
    )
    assert resp_zero.status_code == 200
    d_zero = resp_zero.json()
    assert d_zero["status"] == "NO_CONTACTS"
    assert d_zero["maps_link"] is None
    assert d_zero["notifications"] == []

    # Add 2 contacts for user_partial
    db_session.add_all([
        TrustedContact(
            id="c_fail_1",
            user_id="user_partial",
            name="Contact A",
            phone="+911111111111",
            relationship="Sister",
            is_primary=True,
        ),
        TrustedContact(
            id="c_ok_2",
            user_id="user_partial",
            name="Contact B",
            phone="+912222222222",
            relationship="Friend",
            is_primary=False,
        ),
    ])
    db_session.commit()

    # 2. All SMS fail -> status must be FAILED, never DISPATCHED
    def mock_send_sms_all_fail(phone_number, message, data=None):
        return NotificationDeliveryResult(
            channel="BIRD_SMS",
            target=phone_number,
            status="FAILED",
            success=False,
            provider_message_id=None,
            error="Bird API 503",
        )

    monkeypatch.setattr(notification_service, "send_sms", mock_send_sms_all_fail)
    resp_fail = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_all_fail",
            "user_id": "user_partial",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    )
    assert resp_fail.status_code == 200
    d_fail = resp_fail.json()
    assert d_fail["status"] == "FAILED"
    sms_fail_logs = [n for n in d_fail["notifications"] if n["channel"] == "BIRD_SMS"]
    assert len(sms_fail_logs) == 2
    assert all(n["status"] == "FAILED" for n in sms_fail_logs)

    # 3. Partial delivery (1 succeeds, 1 fails) -> status PARTIAL with 1 SENT and 1 FAILED
    def mock_send_sms_partial(phone_number, message, data=None):
        if phone_number == "+911111111111":
            return NotificationDeliveryResult(
                channel="BIRD_SMS",
                target=phone_number,
                status="FAILED",
                success=False,
                error="Invalid number",
            )
        return NotificationDeliveryResult(
            channel="BIRD_SMS",
            target=phone_number,
            status="SENT",
            success=True,
            provider_message_id="bird_ok_123",
        )

    monkeypatch.setattr(notification_service, "send_sms", mock_send_sms_partial)
    resp_partial = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_partial",
            "user_id": "user_partial",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    )
    assert resp_partial.status_code == 200
    d_partial = resp_partial.json()
    assert d_partial["status"] == "PARTIAL"
    sms_p_logs = [n for n in d_partial["notifications"] if n["channel"] == "BIRD_SMS"]
    assert len([n for n in sms_p_logs if n["status"] == "SENT"]) == 1
    assert len([n for n in sms_p_logs if n["status"] == "FAILED"]) == 1


def test_sos_retrieves_persisted_emergency_contacts_for_real_user(client, db_session, monkeypatch):
    """Real authenticated user with 2 EmergencyContact rows must have both notified even in standby session."""
    from app.modules.safety_session.models import EmergencyContact, User
    from app.services.alert_service import notification_service
    from app.services.notifications.base import NotificationDeliveryResult

    user = User(
        id="real_user_uuid_1",
        firebase_uid="fb_uid_real_1",
        email="sandhya@example.com",
        full_name="Sandhya Dayanithi",
    )
    db_session.add(user)
    db_session.flush()
    db_session.add_all([
        EmergencyContact(
            id="ec_1",
            user_id=user.id,
            name="Bhuvana",
            relationship_type="Sister",
            phone="+919876544266",
            is_primary=True,
        ),
        EmergencyContact(
            id="ec_2",
            user_id=user.id,
            name="San",
            relationship_type="Friend",
            phone="+919876549063",
            is_primary=False,
        ),
    ])
    db_session.commit()

    sent_targets = []

    def mock_send_sms(phone_number, message, data=None):
        sent_targets.append(phone_number)
        return NotificationDeliveryResult(
            channel="BIRD_SMS",
            target=phone_number,
            status="SENT",
            success=True,
            provider_message_id=f"bird_{len(sent_targets)}",
        )

    monkeypatch.setattr(notification_service, "send_sms", mock_send_sms)

    resp = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "session_hershield_demo",
            "user_id": user.id,
            "user_name": user.full_name,
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "DISPATCHED"
    assert set(sent_targets) == {"+919876544266", "+919876549063"}
    sms_logs = [n for n in data["notifications"] if n["channel"] == "BIRD_SMS"]
    assert len(sms_logs) == 2
    assert {n["contact_name"] for n in sms_logs} == {"Bhuvana", "San"}





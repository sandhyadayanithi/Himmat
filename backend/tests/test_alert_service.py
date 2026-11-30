"""Tests for emergency alert creation, Appwrite Push dispatch, idempotency, and recipient lifecycle."""

from app.models.contact import TrustedContact
from app.modules.safety_session.models import EmergencyContact, User, UserDevice
from app.services.alert_service import notification_service
from app.services.notifications.base import NotificationDeliveryResult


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
    assert data["status"] == "UNACKNOWLEDGED"
    assert data["idempotent_replay"] is False
    assert data["created_at"] is not None
    assert data["created_at"].endswith("Z")
    assert len(data["notifications"]) >= 1
    assert all(n["channel"] == "APPWRITE_PUSH" for n in data["notifications"])


def test_alert_idempotency(client):
    """Submitting the same idempotency key must return the existing alert without creating duplicate."""
    key = "idem_key_unique_test_123"
    payload = {
        "session_id": "session_alert_2",
        "severity": "HIGH",
        "trigger_source": "AUTOMATIC_VOICE_RISK",
        "idempotency_key": key,
    }

    resp1 = client.post("/api/v1/alerts", json=payload)
    assert resp1.status_code == 200
    data1 = resp1.json()
    alert_id = data1["alert_id"]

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

    resp2 = client.post("/api/v1/alerts", json=payload1)
    assert resp2.status_code == 200
    assert resp2.json()["alert_id"] == id1
    assert resp2.json()["idempotent_replay"] is True


def test_user_to_user_push_lifecycle_offline_and_acknowledge(client, db_session, monkeypatch):
    """Verify User A -> User B & User C push dispatch, offline persistence, OPENED, and ACKNOWLEDGED."""
    user_a = User(id="user_a_id", firebase_uid="fb_a", email="a@himmat.app", full_name="Alice")
    user_b = User(id="user_b_id", firebase_uid="fb_b", email="b@himmat.app", full_name="Bob")
    user_c = User(id="user_c_id", firebase_uid="fb_c", email="c@himmat.app", full_name="Carol")
    db_session.add_all([user_a, user_b, user_c])
    db_session.flush()

    # Alice adds Bob (who has a device) and Carol (who has 0 devices / offline)
    db_session.add_all([
        EmergencyContact(
            id="ec_ab",
            user_id=user_a.id,
            contact_user_id=user_b.id,
            name=user_b.full_name,
            email=user_b.email,
            relationship_type="Sister",
            is_primary=True,
        ),
        EmergencyContact(
            id="ec_ac",
            user_id=user_a.id,
            contact_user_id=user_c.id,
            name=user_c.full_name,
            email=user_c.email,
            relationship_type="Friend",
            is_primary=False,
        ),
        UserDevice(
            id="dev_b_1",
            user_id=user_b.id,
            platform="android",
            device_token="fcm_token_b_12345",
            appwrite_user_id="hs_usr_b",
            appwrite_target_id="pt_b_target_1",
            is_active=True,
        ),
    ])
    db_session.commit()

    pushed_targets = []

    def mock_send_push(target_ids, title, body, data=None):
        pushed_targets.extend(target_ids)
        return NotificationDeliveryResult(
            channel="APPWRITE_PUSH",
            target=target_ids[0],
            status="QUEUED",
            success=True,
            provider_message_id="appwrite_msg_queued_1",
        )

    monkeypatch.setattr(notification_service, "send_push_to_targets", mock_send_push)

    # 1. Alice triggers SOS
    resp = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_alice_1",
            "user_id": user_a.id,
            "user_name": user_a.full_name,
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert pushed_targets == ["pt_b_target_1"]
    assert data["status"] == "UNACKNOWLEDGED"  # Bob & Carol notified, but awaiting acknowledgement

    by_recipient = {n["recipient_user_id"]: n for n in data["notifications"]}
    assert by_recipient[user_b.id]["status"] == "QUEUED"
    assert by_recipient[user_c.id]["status"] == "CREATED"

    # 2. Webhook updates Bob's push to SENT
    wh = client.post(
        "/api/v1/alerts/webhooks/push-status",
        json={"provider_message_id": "appwrite_msg_queued_1", "status": "sent"},
    )
    assert wh.status_code == 200

    # 3. Carol opens & acknowledges via service directly (simulating authenticated Carol)
    from app.services.alert_service import alert_service

    incoming_c = alert_service.get_incoming_alerts(user_c.id, db_session)
    assert incoming_c.total == 1
    assert incoming_c.alerts[0].sender_name == "Alice"
    assert incoming_c.alerts[0].alert_id == data["alert_id"]

    opened = alert_service.mark_notification_opened(data["alert_id"], user_c.id, db_session)
    assert opened is not None
    assert opened.status == "UNACKNOWLEDGED"
    carol_notif = next(n for n in opened.notifications if n.recipient_user_id == user_c.id)
    assert carol_notif.status == "OPENED"

    acked = alert_service.acknowledge_alert(data["alert_id"], user_c.id, db_session)
    assert acked is not None
    assert acked.status == "ACKNOWLEDGED"

    # 4. Unrelated user cannot view Alice's alert
    assert alert_service.get_alert_for_user(data["alert_id"], "unrelated_user", None, db_session) is None


def test_zero_contacts_returns_no_contacts(client):
    resp = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_no_contacts",
            "user_id": "user_without_any_contacts",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
        },
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "NO_CONTACTS"
    assert resp.json()["notifications"] == []


def test_sos_3state_lifecycle_transitions(client, db_session):
    """Test full 3-state SOS lifecycle transitions and security enforcement:
    1. UNACKNOWLEDGED upon trigger
    2. ACKNOWLEDGED upon first contact acknowledgement
    3. Multiple acknowledgements preserve ACKNOWLEDGED state
    4. Receiver cannot resolve sender's SOS (403 Forbidden)
    5. Only sender can resolve -> RESOLVED
    6. Reverting from RESOLVED to ACKNOWLEDGED is prohibited
    """
    from app.services.alert_service import alert_service
    from fastapi import HTTPException
    import pytest

    user_sender = User(id="sender_u1", firebase_uid="fb_sender", email="sender@himmat.app", full_name="Sender Sarah")
    user_c1 = User(id="contact_u1", firebase_uid="fb_c1", email="c1@himmat.app", full_name="Bhuvana")
    user_c2 = User(id="contact_u2", firebase_uid="fb_c2", email="c2@himmat.app", full_name="San")
    db_session.add_all([user_sender, user_c1, user_c2])
    db_session.flush()

    db_session.add_all([
        EmergencyContact(
            id="ec_s_c1",
            user_id=user_sender.id,
            contact_user_id=user_c1.id,
            name=user_c1.full_name,
            email=user_c1.email,
            relationship_type="Sister",
            is_primary=True,
        ),
        EmergencyContact(
            id="ec_s_c2",
            user_id=user_sender.id,
            contact_user_id=user_c2.id,
            name=user_c2.full_name,
            email=user_c2.email,
            relationship_type="Friend",
            is_primary=False,
        ),
    ])
    db_session.commit()

    # Step 1: Trigger SOS -> UNACKNOWLEDGED
    resp = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_3state_1",
            "user_id": user_sender.id,
            "user_name": user_sender.full_name,
            "severity": "CRITICAL",
            "trigger_source": "MANUAL_SOS",
        },
    )
    assert resp.status_code == 200
    alert_data = resp.json()
    alert_id = alert_data["alert_id"]
    assert alert_data["status"] == "UNACKNOWLEDGED"

    # Step 2: Bhuvana acknowledges -> transitions to ACKNOWLEDGED
    ack1 = alert_service.acknowledge_alert(alert_id, user_c1.id, db_session)
    assert ack1 is not None
    assert ack1.status == "ACKNOWLEDGED"

    # Step 3: San acknowledges -> stays ACKNOWLEDGED with both acknowledgements recorded
    ack2 = alert_service.acknowledge_alert(alert_id, user_c2.id, db_session)
    assert ack2 is not None
    assert ack2.status == "ACKNOWLEDGED"

    by_uid = {n.recipient_user_id: n for n in ack2.notifications}
    assert by_uid[user_c1.id].status == "ACKNOWLEDGED"
    assert by_uid[user_c1.id].acknowledged_at is not None
    assert by_uid[user_c2.id].status == "ACKNOWLEDGED"
    assert by_uid[user_c2.id].acknowledged_at is not None

    # Step 4: Bhuvana (receiver) attempts to resolve Sarah's SOS -> 403 Forbidden!
    with pytest.raises(HTTPException) as exc_info:
        alert_service.resolve_alert(
            alert_id=alert_id,
            notes="Bhuvana trying to resolve",
            db=db_session,
            resolving_user_id=user_c1.id,
        )
    assert exc_info.value.status_code == 403

    # Step 5: Sarah (sender) resolves SOS -> transitions to RESOLVED
    res = alert_service.resolve_alert(
        alert_id=alert_id,
        notes="Sarah confirmed safe",
        db=db_session,
        resolving_user_id=user_sender.id,
    )
    assert res is not None
    assert res.status == "RESOLVED"
    assert res.resolved_at is not None
    assert res.resolved_by_user_id == user_sender.id

    # Step 6: Subsequent acknowledgement cannot revert RESOLVED back to ACKNOWLEDGED
    ack3 = alert_service.acknowledge_alert(alert_id, user_c1.id, db_session)
    assert ack3 is not None
    assert ack3.status == "RESOLVED"


def test_sos_timestamp_utc_serialization(client, db_session):
    """Verify alert timestamps are strictly serialized as UTC ISO 8601 strings ending in 'Z'."""
    from app.services.alert_service import alert_service

    resp = client.post(
        "/api/v1/alerts",
        json={
            "session_id": "sess_time_test",
            "severity": "HIGH",
            "trigger_source": "MANUAL_SOS",
            "notes": "Timestamp UTC test",
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    # Alert level timestamps
    assert data["created_at"].endswith("Z")
    assert "T" in data["created_at"]

    # Notification level timestamps
    assert len(data["notifications"]) > 0
    notif = data["notifications"][0]
    assert notif["sent_at"].endswith("Z")

    # Acknowledge and resolve
    alert_id = data["alert_id"]
    acked = alert_service.acknowledge_alert(alert_id, notif["contact_id"], db_session)
    if acked:
        acked_notif = next((n for n in acked.notifications if n.id == notif["id"]), None)
        if acked_notif and acked_notif.acknowledged_at:
            assert acked_notif.acknowledged_at.endswith("Z")

    resolved = alert_service.resolve_alert(alert_id, notes="Safe", db=db_session)
    assert resolved is not None
    assert resolved.resolved_at.endswith("Z")



"""Unit and integration tests for D1 Safety Session & User Management APIs."""

import asyncio
from collections.abc import Generator
import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.shared.auth import FirebaseClaims, get_current_firebase_claims


TEST_ENGINE = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)

_active_claims = FirebaseClaims(
    uid="firebase-uid-maya",
    email="maya@hershield.app",
    name="Maya Lin",
)


def _override_get_db() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def _override_claims() -> FirebaseClaims:
    return _active_claims


@pytest.fixture(autouse=True)
def setup_database() -> Generator[None, None, None]:
    Base.metadata.create_all(bind=TEST_ENGINE)
    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_current_firebase_claims] = _override_claims
    yield
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=TEST_ENGINE)


async def _request(method: str, path: str, json: dict | None = None) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        return await client.request(method, path, json=json)


def req(method: str, path: str, json: dict | None = None) -> httpx.Response:
    return asyncio.run(_request(method, path, json=json))


def test_unauthenticated_request_rejected() -> None:
    app.dependency_overrides.pop(get_current_firebase_claims, None)
    resp = req("GET", "/api/v1/users/me")
    assert resp.status_code == 401


def test_register_and_profile_flow() -> None:
    reg_resp = req(
        "POST",
        "/api/v1/auth/register",
        json={"full_name": "Maya Lin", "phone": "+1 (555) 111-2222"},
    )
    assert reg_resp.status_code == 201
    data = reg_resp.json()
    assert data["email"] == "maya@hershield.app"
    assert data["full_name"] == "Maya Lin"

    me_resp = req("GET", "/api/v1/users/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["firebase_uid"] == "firebase-uid-maya"

    patch_resp = req("PATCH", "/api/v1/users/me", json={"full_name": "Maya L."})
    assert patch_resp.status_code == 200
    assert patch_resp.json()["full_name"] == "Maya L."


def test_contacts_crud_and_ownership_isolation() -> None:
    global _active_claims

    # Register second user (Bob/Other) so Maya can add them by email
    _active_claims = FirebaseClaims(uid="firebase-uid-other", email="other@hershield.app")
    req("POST", "/api/v1/auth/register", json={"full_name": "Other User"})

    # Register Maya and add Other User by registered email
    _active_claims = FirebaseClaims(uid="firebase-uid-maya", email="maya@hershield.app")
    req("POST", "/api/v1/auth/register", json={"full_name": "Maya Lin"})

    # Nonexistent email must return 404
    missing_resp = req(
        "POST",
        "/api/v1/contacts",
        json={"email": "nobody@hershield.app", "relationship_type": "Friend"},
    )
    assert missing_resp.status_code == 404

    create_resp = req(
        "POST",
        "/api/v1/contacts",
        json={
            "email": "other@hershield.app",
            "relationship_type": "Sister",
            "is_primary": True,
        },
    )
    assert create_resp.status_code == 201
    contact_id = create_resp.json()["id"]
    assert create_resp.json()["email"] == "other@hershield.app"
    assert create_resp.json()["contact_user_id"] is not None

    # Duplicate contact must be rejected with 409
    dup_resp = req(
        "POST",
        "/api/v1/contacts",
        json={"email": "other@hershield.app", "relationship_type": "Sister"},
    )
    assert dup_resp.status_code == 409

    list_resp = req("GET", "/api/v1/contacts")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["name"] == "Other User"

    update_resp = req(
        "PATCH",
        f"/api/v1/contacts/{contact_id}",
        json={"relationship_type": "Best Friend"},
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["relationship_type"] == "Best Friend"

    # Switch to a second user and ensure they cannot access or delete Maya's contact
    _active_claims = FirebaseClaims(uid="firebase-uid-other", email="other@hershield.app")
    assert req("GET", "/api/v1/contacts").json() == []
    assert req("DELETE", f"/api/v1/contacts/{contact_id}").status_code == 404

    # Switch back and delete
    _active_claims = FirebaseClaims(uid="firebase-uid-maya", email="maya@hershield.app")
    assert req("DELETE", f"/api/v1/contacts/{contact_id}").status_code == 204
    assert req("GET", "/api/v1/contacts").json() == []


def test_safety_session_lifecycle() -> None:
    req("POST", "/api/v1/auth/register", json={"full_name": "Maya Lin"})

    # Create session (initial status: created)
    create_resp = req("POST", "/api/v1/sessions", json={"activate_immediately": False})
    assert create_resp.status_code == 201
    session = create_resp.json()
    session_id = session["session_id"]
    assert session["status"] == "created"
    assert session["voice_monitoring_state"] == "mock_standby"

    # Activate session
    activate_resp = req(
        "PATCH",
        f"/api/v1/sessions/{session_id}",
        json={"status": "active"},
    )
    assert activate_resp.status_code == 200
    activated = activate_resp.json()
    assert activated["status"] == "active"
    assert activated["started_at"] is not None
    assert activated["started_at"].endswith("+05:30")
    assert activated["voice_monitoring_state"] == "mock_active"
    assert activated["location_monitoring_state"] == "mock_active"

    # Stop session
    stop_resp = req(
        "PATCH",
        f"/api/v1/sessions/{session_id}",
        json={"status": "stopped"},
    )
    assert stop_resp.status_code == 200
    stopped = stop_resp.json()
    assert stopped["status"] == "stopped"
    assert stopped["ended_at"] is not None
    assert stopped["ended_at"].endswith("+05:30")
    assert stopped["voice_monitoring_state"] == "mock_stopped"

    # Cannot reactivate a stopped session
    reactivate_resp = req(
        "PATCH",
        f"/api/v1/sessions/{session_id}",
        json={"status": "active"},
    )
    assert reactivate_resp.status_code == 409

"""FastAPI router for D1 Safety Session and User Management."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.modules.safety_session.models import EmergencyContact, SafetySession, User, UserDevice
from app.modules.safety_session.schemas import (
    ContactCreateRequest,
    ContactResponse,
    ContactUpdateRequest,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceUnregisterRequest,
    RegisterRequest,
    SessionCreateRequest,
    SessionResponse,
    SessionUpdateRequest,
    UserResponse,
    UserUpdateRequest,
)
from app.shared.auth import FirebaseClaims, get_current_firebase_claims, get_current_user

router = APIRouter(prefix="/api/v1", tags=["Safety Session & User Management"])

IST = timezone(timedelta(hours=5, minutes=30))


def _now_ist() -> datetime:
    return datetime.now(IST)


def _to_ist(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).astimezone(IST)
    return dt.astimezone(IST)


def _to_user_response(user: User, db: Session) -> UserResponse:
    total_sessions = (
        db.query(func.count(SafetySession.id))
        .filter(SafetySession.user_id == user.id)
        .scalar()
        or 0
    )
    contacts_count = (
        db.query(func.count(EmergencyContact.id))
        .filter(EmergencyContact.user_id == user.id)
        .scalar()
        or 0
    )
    active_session = (
        db.query(SafetySession)
        .filter(SafetySession.user_id == user.id, SafetySession.status == "active")
        .order_by(SafetySession.created_at.desc())
        .first()
    )
    latest_session = (
        db.query(SafetySession)
        .filter(SafetySession.user_id == user.id)
        .order_by(SafetySession.created_at.desc())
        .first()
    )
    last_session_at = None
    if latest_session:
        raw_last = latest_session.ended_at or latest_session.started_at or latest_session.created_at
        last_session_at = _to_ist(raw_last)

    return UserResponse(
        id=user.id,
        firebase_uid=user.firebase_uid,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        created_at=_to_ist(user.created_at) or _now_ist(),
        updated_at=_to_ist(user.updated_at) or _now_ist(),
        total_sessions=int(total_sessions),
        contacts_count=int(contacts_count),
        active_session_id=active_session.id if active_session else None,
        active_session_started_at=_to_ist(active_session.started_at) if (active_session and active_session.started_at) else None,
        last_session_at=last_session_at,
    )


def _to_session_response(session: SafetySession) -> SessionResponse:
    return SessionResponse(
        session_id=session.id,
        user_id=session.user_id,
        status=session.status,  # type: ignore[arg-type]
        started_at=_to_ist(session.started_at),
        ended_at=_to_ist(session.ended_at),
        duration_seconds=session.duration_seconds,
        voice_monitoring_state=session.voice_monitoring_state,
        location_monitoring_state=session.location_monitoring_state,
        created_at=_to_ist(session.created_at) or _now_ist(),
        updated_at=_to_ist(session.updated_at) or _now_ist(),
    )


@router.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(
    payload: RegisterRequest,
    claims: FirebaseClaims = Depends(get_current_firebase_claims),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Register or sync a Firebase-authenticated user into PostgreSQL."""
    email = claims.email or payload.email
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email address is required.",
        )

    existing = db.query(User).filter(User.firebase_uid == claims.uid).first()
    if existing is not None:
        existing.full_name = payload.full_name.strip() or existing.full_name
        if payload.phone is not None:
            existing.phone = payload.phone
        db.commit()
        db.refresh(existing)
        return _to_user_response(existing, db)

    user = User(
        firebase_uid=claims.uid,
        email=email.strip().lower(),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _to_user_response(user, db)


@router.get("/users/me", response_model=UserResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Get the authenticated user's profile and summary counts."""
    return _to_user_response(current_user, db)


@router.patch("/users/me", response_model=UserResponse)
def update_me(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Update the authenticated user's profile fields."""
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None

    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user, db)


@router.post("/contacts", response_model=ContactResponse, status_code=status.HTTP_201_CREATED)
def create_contact(
    payload: ContactCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EmergencyContact:
    """Link a registered Himmat user by email as a trusted emergency contact."""
    normalized_email = str(payload.email).strip().lower()

    target_user = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email)
        .first()
    )
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No registered Himmat account found with this email address.",
        )

    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot add yourself as a trusted contact.",
        )

    duplicate = (
        db.query(EmergencyContact)
        .filter(
            EmergencyContact.user_id == current_user.id,
            EmergencyContact.contact_user_id == target_user.id,
        )
        .first()
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is already in your trusted contacts.",
        )

    if payload.is_primary:
        db.query(EmergencyContact).filter(
            EmergencyContact.user_id == current_user.id,
            EmergencyContact.is_primary.is_(True),
        ).update({"is_primary": False})

    contact = EmergencyContact(
        user_id=current_user.id,
        contact_user_id=target_user.id,
        name=target_user.full_name or target_user.email.split("@")[0],
        email=target_user.email,
        relationship_type=payload.relationship_type.strip(),
        phone=None,
        is_primary=payload.is_primary,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@router.get("/contacts", response_model=list[ContactResponse])
def list_contacts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EmergencyContact]:
    """List all emergency contacts belonging to the authenticated user."""
    return (
        db.query(EmergencyContact)
        .filter(EmergencyContact.user_id == current_user.id)
        .order_by(EmergencyContact.is_primary.desc(), EmergencyContact.created_at.asc())
        .all()
    )


@router.patch("/contacts/{contact_id}", response_model=ContactResponse)
def update_contact(
    contact_id: str,
    payload: ContactUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EmergencyContact:
    """Update an emergency contact owned by the authenticated user."""
    contact = (
        db.query(EmergencyContact)
        .filter(
            EmergencyContact.id == contact_id,
            EmergencyContact.user_id == current_user.id,
        )
        .first()
    )
    if contact is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency contact not found.",
        )

    if payload.is_primary:
        db.query(EmergencyContact).filter(
            EmergencyContact.user_id == current_user.id,
            EmergencyContact.id != contact_id,
            EmergencyContact.is_primary.is_(True),
        ).update({"is_primary": False})

    if payload.relationship_type is not None:
        contact.relationship_type = payload.relationship_type.strip()
    if payload.is_primary is not None:
        contact.is_primary = payload.is_primary

    db.commit()
    db.refresh(contact)
    return contact


@router.delete("/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(
    contact_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete an emergency contact owned by the authenticated user."""
    contact = (
        db.query(EmergencyContact)
        .filter(
            EmergencyContact.id == contact_id,
            EmergencyContact.user_id == current_user.id,
        )
        .first()
    )
    if contact is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency contact not found.",
        )
    db.delete(contact)
    db.commit()


@router.post("/contacts/{contact_id}/test-push")
def send_contact_test_push(
    contact_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Send a controlled test push notification via Appwrite Push to a trusted contact's devices."""
    from app.services.notification_service import notification_service

    contact = (
        db.query(EmergencyContact)
        .filter(
            EmergencyContact.id == contact_id,
            EmergencyContact.user_id == current_user.id,
        )
        .first()
    )
    if contact is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency contact not found.",
        )

    if not contact.contact_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This contact is not linked to a registered Himmat user account.",
        )

    devices = (
        db.query(UserDevice)
        .filter(
            UserDevice.user_id == contact.contact_user_id,
            UserDevice.is_active.is_(True),
        )
        .all()
    )
    if not devices:
        return {
            "contact_id": contact.id,
            "contact_name": contact.name,
            "status": "NO_DEVICES",
            "success": False,
            "provider_message_id": None,
            "error_message": "Recipient has no registered push devices yet. Ask them to open Himmat and enable notifications.",
        }

    target_ids = [d.appwrite_target_id for d in devices if d.appwrite_target_id]
    sender_name = current_user.full_name or "Himmat User"
    res = notification_service.send_push_to_targets(
        target_ids=target_ids,
        title="Himmat Test Push",
        body=f"{sender_name} verified you as a trusted emergency contact on Himmat.",
        data={"type": "TEST_PUSH", "contact_id": contact.id, "route": "/dashboard"},
    )
    return {
        "contact_id": contact.id,
        "contact_name": contact.name,
        "status": res.status,
        "success": res.success,
        "provider_message_id": res.provider_message_id,
        "error_message": res.error,
        "devices_targeted": len(target_ids),
    }


@router.post("/devices/register", response_model=DeviceResponse)
def register_device(
    payload: DeviceRegisterRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserDevice:
    """Register or refresh the authenticated user's mobile/web push device token."""
    import hashlib
    import logging
    from app.services.notification_service import notification_service
    from app.services.fcm_push_service import mask_token

    dev_logger = logging.getLogger("hershield.devices")
    token = payload.device_token.strip()
    masked = mask_token(token)

    dev_logger.info(
        "[DEVICE REGISTER] uid=%s platform=%s token=%s label=%s",
        current_user.id,
        payload.platform,
        masked,
        payload.device_label,
    )

    appwrite_uid, target_id, reg_err = notification_service.register_push_target(
        user_id=current_user.id,
        device_token=token,
        platform=payload.platform,
    )

    # Safe fallback if Appwrite is unconfigured, unreachable, or throws error
    # Device token registration MUST NEVER be blocked by external third-party outages
    if not target_id or not appwrite_uid:
        dev_logger.warning(
            "[DEVICE REGISTER APPWRITE FALLBACK] uid=%s error=%s (using local fallback target)",
            current_user.id,
            reg_err,
        )
        appwrite_uid = appwrite_uid or f"hs_usr_{current_user.id[:18]}"
        target_id = target_id or f"pt_{hashlib.sha256(f'{current_user.id}:{token}'.encode('utf-8')).hexdigest()[:18]}"

    now = _now_ist()

    # Disassociate and deactivate any stale registrations of this token under another user
    stale_devices = (
        db.query(UserDevice)
        .filter(
            UserDevice.device_token == token,
            UserDevice.user_id != current_user.id,
        )
        .all()
    )
    for sd in stale_devices:
        sd.is_active = False

    device = (
        db.query(UserDevice)
        .filter(
            UserDevice.user_id == current_user.id,
            UserDevice.device_token == token,
        )
        .first()
    )
    if device is None:
        device = UserDevice(
            user_id=current_user.id,
            platform=payload.platform,
            device_token=token,
            appwrite_user_id=appwrite_uid,
            appwrite_target_id=target_id,
            device_label=payload.device_label,
            is_active=True,
            last_seen_at=now,
        )
        db.add(device)
    else:
        device.platform = payload.platform
        device.appwrite_user_id = appwrite_uid
        device.appwrite_target_id = target_id
        if payload.device_label is not None:
            device.device_label = payload.device_label
        device.is_active = True
        device.last_seen_at = now

    db.commit()
    db.refresh(device)
    dev_logger.info("[DEVICE REGISTER SUCCESS] device_id=%s uid=%s active=%s", device.id, current_user.id, device.is_active)
    return device


@router.post("/devices/test-push")
def send_test_push(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Dispatch a safe test push notification directly to the current user's registered Android devices."""
    import uuid
    from app.services.fcm_push_service import fcm_push_service, mask_token

    devices = (
        db.query(UserDevice)
        .filter(
            UserDevice.user_id == current_user.id,
            UserDevice.is_active.is_(True),
        )
        .all()
    )

    if not devices:
        return {
            "success": False,
            "message": "No active registered devices found for your account. Please log in on the Android app to register your device.",
            "devices_count": 0,
            "devices": [],
        }

    mobile_devices = [d for d in devices if d.platform.lower() in ("android", "ios")]
    target_devices = mobile_devices or devices
    tokens = [d.device_token for d in target_devices if d.device_token]

    correlation_id = f"test_{uuid.uuid4().hex[:8]}"
    fcm_res = fcm_push_service.send_push_to_devices(
        device_tokens=tokens,
        title="🚨 Himmat Push Notification Test",
        body="Your Android device is registered and receiving high-priority emergency alerts.",
        data={
            "route": "/dashboard",
            "type": "TEST_PUSH",
            "correlation_id": correlation_id,
        },
        correlation_id=correlation_id,
    )

    # Deactivate any invalid tokens reported by FCM
    if fcm_res.invalid_tokens:
        for it in fcm_res.invalid_tokens:
            for d in devices:
                if d.device_token == it:
                    d.is_active = False
        db.commit()

    return {
        "success": fcm_res.success,
        "message": (
            "Test push notification dispatched successfully."
            if fcm_res.success
            else f"Push delivery failed: {fcm_res.error_message}"
        ),
        "correlation_id": correlation_id,
        "devices_count": len(target_devices),
        "fcm_status": fcm_res.status,
        "fcm_message_ids": fcm_res.message_ids,
        "devices": [
            {
                "id": d.id,
                "platform": d.platform,
                "label": d.device_label,
                "token_masked": mask_token(d.device_token),
                "is_active": d.is_active,
            }
            for d in target_devices
        ],
    }


@router.delete("/devices/unregister", status_code=status.HTTP_204_NO_CONTENT)
def unregister_device(
    payload: DeviceUnregisterRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Deactivate a device token and remove its Appwrite target on logout."""
    from app.services.notification_service import notification_service

    token = payload.device_token.strip()
    devices = (
        db.query(UserDevice)
        .filter(
            UserDevice.user_id == current_user.id,
            UserDevice.device_token == token,
        )
        .all()
    )
    for d in devices:
        d.is_active = False
        notification_service.unregister_push_target(d.appwrite_user_id, d.appwrite_target_id)
    db.commit()


@router.get("/devices", response_model=list[DeviceResponse])
def list_my_devices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserDevice]:
    """List active push devices registered for the authenticated user."""
    return (
        db.query(UserDevice)
        .filter(UserDevice.user_id == current_user.id, UserDevice.is_active.is_(True))
        .all()
    )


@router.post("/sessions", response_model=SessionResponse, status_code=status.HTTP_201_CREATED)
def create_session(
    payload: SessionCreateRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    """Create a new safety session (optionally activating immediately)."""
    activate_now = payload.activate_immediately if payload else False
    now = _now_ist()

    # Stop any stale active sessions for this user to keep one active session at a time.
    active_sessions = (
        db.query(SafetySession)
        .filter(SafetySession.user_id == current_user.id, SafetySession.status == "active")
        .all()
    )
    for active in active_sessions:
        active.status = "stopped"
        active.ended_at = now
        if active.started_at is not None:
            started = _to_ist(active.started_at)
            assert started is not None
            active.duration_seconds = max(0, int((now - started).total_seconds()))
        active.voice_monitoring_state = "stopped"
        active.location_monitoring_state = "stopped"

    session = SafetySession(
        user_id=current_user.id,
        status="active" if activate_now else "created",
        started_at=now if activate_now else None,
        voice_monitoring_state="active" if activate_now else "standby",
        location_monitoring_state="active" if activate_now else "standby",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return _to_session_response(session)


@router.get("/sessions", response_model=list[SessionResponse])
def list_sessions(
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SessionResponse]:
    """List safety sessions for the authenticated user, newest first."""
    sessions = (
        db.query(SafetySession)
        .filter(SafetySession.user_id == current_user.id)
        .order_by(SafetySession.created_at.desc())
        .limit(limit)
        .all()
    )
    return [_to_session_response(s) for s in sessions]


@router.post("/sessions/stop-active", response_model=SessionResponse | None)
def stop_active_session(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse | None:
    """Safely stop and finalize any currently active safety sessions for the user."""
    now = _now_ist()
    active_sessions = (
        db.query(SafetySession)
        .filter(SafetySession.user_id == current_user.id, SafetySession.status == "active")
        .all()
    )
    if not active_sessions:
        return None

    last_finalized = None
    for active in active_sessions:
        active.status = "stopped"
        active.ended_at = now
        if active.started_at is not None:
            started = _to_ist(active.started_at)
            if started:
                active.duration_seconds = max(0, int((now - started).total_seconds()))
        active.voice_monitoring_state = "stopped"
        active.location_monitoring_state = "stopped"
        last_finalized = active

    db.commit()
    if last_finalized:
        db.refresh(last_finalized)
        return _to_session_response(last_finalized)
    return None


@router.patch("/sessions/{session_id}", response_model=SessionResponse)
def update_session_status(
    session_id: str,
    payload: SessionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    """Activate or stop an existing safety session owned by the user."""
    now = _now_ist()

    # Special handling for "active" alias
    if session_id == "active" and payload.status == "stopped":
        stopped = stop_active_session(current_user=current_user, db=db)
        if stopped:
            return stopped
        # If no active session existed, return the newest session
        latest = (
            db.query(SafetySession)
            .filter(SafetySession.user_id == current_user.id)
            .order_by(SafetySession.created_at.desc())
            .first()
        )
        if latest:
            return _to_session_response(latest)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active safety session found to stop.",
        )

    session = (
        db.query(SafetySession)
        .filter(
            SafetySession.id == session_id,
            SafetySession.user_id == current_user.id,
        )
        .first()
    )
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Safety session not found.",
        )

    if payload.status == "active":
        if session.status == "stopped":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Stopped safety sessions cannot be reactivated. Create a new session.",
            )
        if session.status == "created":
            session.status = "active"
            session.started_at = now
            session.voice_monitoring_state = "active"
            session.location_monitoring_state = "active"

    elif payload.status == "stopped":
        # Finalize this session
        session.status = "stopped"
        session.ended_at = now
        if session.started_at is not None:
            started = _to_ist(session.started_at)
            if started:
                session.duration_seconds = max(0, int((now - started).total_seconds()))
        session.voice_monitoring_state = "stopped"
        session.location_monitoring_state = "stopped"

        # Also finalize any other active sessions for this user to guarantee clean state
        stale_active = (
            db.query(SafetySession)
            .filter(
                SafetySession.user_id == current_user.id,
                SafetySession.id != session.id,
                SafetySession.status == "active",
            )
            .all()
        )
        for st in stale_active:
            st.status = "stopped"
            st.ended_at = now
            if st.started_at is not None:
                started = _to_ist(st.started_at)
                if started:
                    st.duration_seconds = max(0, int((now - started).total_seconds()))
            st.voice_monitoring_state = "stopped"
            st.location_monitoring_state = "stopped"

    db.commit()
    db.refresh(session)
    return _to_session_response(session)

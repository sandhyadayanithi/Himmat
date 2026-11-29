"""Emergency alert management and notification history endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session

from app.database import get_db
from app.modules.safety_session.models import SafetySession, User
from app.schemas.alert import (
    AlertCreateRequest,
    AlertResponse,
    AlertListResponse,
    AlertResolveRequest,
)
from app.services.alert_service import alert_service
from app.shared.auth import get_current_user, get_optional_current_user


router = APIRouter(prefix="/alerts", tags=["Emergency Alerts"])


@router.post(
    "",
    response_model=AlertResponse,
    summary="Trigger emergency alert and dispatch Appwrite Push & Bird SMS notifications",
)
def create_alert(
    request: AlertCreateRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    authenticated_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Dispatches emergency notifications to trusted contacts and persists the alert.

    Guarantees idempotency via `Idempotency-Key` header or request body key,
    and applies cooldown deduplication to prevent flooding contacts.
    """
    if idempotency_key and not request.idempotency_key:
        request.idempotency_key = idempotency_key

    try:
        return alert_service.create_emergency_alert(
            request,
            db=db,
            authenticated_user=authenticated_user,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to create alert: {str(exc)}")


@router.get(
    "",
    response_model=AlertListResponse,
    summary="Retrieve alert events log",
)
def get_alerts(
    session_id: Optional[str] = Query(None, description="Filter by session ID"),
    status: Optional[str] = Query(None, description="Filter by status (TRIGGERED, DISPATCHED, DELIVERED, RESOLVED)"),
    severity: Optional[str] = Query(None, description="Filter by severity (LOW, MEDIUM, HIGH, CRITICAL)"),
    trigger_source: Optional[str] = Query(None, description="Filter by trigger source (MANUAL_SOS, AUTOMATIC_VOICE_RISK, etc.)"),
    start_date: Optional[str] = Query(None, description="Filter from ISO start datetime"),
    end_date: Optional[str] = Query(None, description="Filter until ISO end datetime"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> AlertListResponse:
    """Fetch history of emergency alerts and delivery logs with optional filtering."""
    parsed_start = None
    parsed_end = None
    if start_date:
        try:
            from datetime import datetime
            parsed_start = datetime.fromisoformat(start_date)
        except Exception:
            pass
    if end_date:
        try:
            from datetime import datetime
            parsed_end = datetime.fromisoformat(end_date)
        except Exception:
            pass

    return alert_service.get_alerts(
        db=db,
        session_id=session_id,
        status=status,
        severity=severity,
        trigger_source=trigger_source,
        start_date=parsed_start,
        end_date=parsed_end,
        limit=limit,
    )


@router.get(
    "/my",
    response_model=AlertListResponse,
    summary="Retrieve authenticated user's emergency alert history",
)
def get_my_alerts(
    limit: int = Query(100, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertListResponse:
    """Fetch persisted SOS/distress alerts and delivery logs belonging to the authenticated user."""
    user_session_ids = [
        row[0]
        for row in db.query(SafetySession.id)
        .filter(SafetySession.user_id == current_user.id)
        .all()
    ]
    user_ids = [uid for uid in [current_user.id, current_user.firebase_uid] if uid]
    return alert_service.get_alerts(
        db=db,
        user_ids=user_ids,
        session_ids=user_session_ids,
        limit=limit,
    )


@router.post(
    "/resolve",
    response_model=AlertResponse,
    summary="Resolve an active emergency alert",
)
def resolve_alert(
    request: AlertResolveRequest,
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Mark an alert safe and notify contacts."""
    resolved = alert_service.resolve_alert(
        alert_id=request.alert_id, notes=request.notes or "User confirmed safe", db=db
    )
    if not resolved:
        raise HTTPException(status_code=404, detail="Alert not found")
    return resolved

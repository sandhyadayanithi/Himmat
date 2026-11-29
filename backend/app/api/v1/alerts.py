"""Emergency alert management, Appwrite push notifications, and acknowledgement endpoints."""

from typing import Optional, Dict, Any
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session

from app.database import get_db
from app.modules.safety_session.models import SafetySession, User
from app.schemas.alert import (
    AlertCreateRequest,
    AlertResponse,
    AlertListResponse,
    AlertResolveRequest,
    IncomingAlertListResponse,
)
from app.services.alert_service import alert_service
from app.shared.auth import get_current_user, get_optional_current_user


router = APIRouter(prefix="/alerts", tags=["Emergency Alerts"])


@router.post(
    "",
    response_model=AlertResponse,
    summary="Trigger emergency alert and dispatch Appwrite Push notifications",
)
def create_alert(
    request: AlertCreateRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    authenticated_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Dispatches emergency push notifications to trusted contacts and persists in-app alerts."""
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
    status: Optional[str] = Query(None, description="Filter by status"),
    severity: Optional[str] = Query(None, description="Filter by severity"),
    trigger_source: Optional[str] = Query(None, description="Filter by trigger source"),
    start_date: Optional[str] = Query(None, description="Filter from ISO start datetime"),
    end_date: Optional[str] = Query(None, description="Filter until ISO end datetime"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> AlertListResponse:
    """Fetch history of emergency alerts and notification logs with optional filtering."""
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
    summary="Retrieve authenticated user's triggered emergency alert history",
)
def get_my_alerts(
    limit: int = Query(100, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertListResponse:
    """Fetch persisted SOS/distress alerts triggered by the authenticated user."""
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


@router.get(
    "/incoming",
    response_model=IncomingAlertListResponse,
    summary="Retrieve persistent emergency alerts sent to the authenticated trusted contact",
)
def get_incoming_alerts(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IncomingAlertListResponse:
    """Fetch persistent in-app emergency notifications intended for the logged-in user."""
    return alert_service.get_incoming_alerts(
        recipient_user_id=current_user.id,
        db=db,
        limit=limit,
    )


@router.get(
    "/{alert_id}",
    response_model=AlertResponse,
    summary="Retrieve SOS alert details (sender or intended recipient only)",
)
def get_alert_detail(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Fetch full SOS alert details if the authenticated user is the sender or a recipient."""
    detail = alert_service.get_alert_for_user(
        alert_id=alert_id,
        user_id=current_user.id,
        firebase_uid=current_user.firebase_uid,
        db=db,
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Emergency alert not found or access denied")
    return detail


@router.post(
    "/{alert_id}/open",
    response_model=AlertResponse,
    summary="Mark SOS notification as opened by recipient",
)
def mark_alert_opened(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Record that the trusted contact opened the SOS notification."""
    updated = alert_service.mark_notification_opened(
        alert_id=alert_id,
        recipient_user_id=current_user.id,
        db=db,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Notification record not found for user")
    return updated


@router.post(
    "/{alert_id}/acknowledge",
    response_model=AlertResponse,
    summary="Acknowledge SOS alert ('I'm responding')",
)
def acknowledge_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Record that the trusted contact is responding to the emergency."""
    updated = alert_service.acknowledge_alert(
        alert_id=alert_id,
        recipient_user_id=current_user.id,
        db=db,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Notification record not found for user")
    return updated


@router.post(
    "/resolve",
    response_model=AlertResponse,
    summary="Resolve an active emergency alert (sender only)",
)
def resolve_alert(
    request: AlertResolveRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Mark an alert safe and notify contacts. Only the SOS sender may resolve."""
    resolved = alert_service.resolve_alert(
        alert_id=request.alert_id,
        notes=request.notes or "User confirmed safe",
        db=db,
        resolving_user_id=current_user.id if current_user else None,
    )
    if not resolved:
        raise HTTPException(status_code=404, detail="Alert not found")
    return resolved


@router.post(
    "/webhooks/push-status",
    summary="Receive Appwrite Push delivery status callback",
)
def push_delivery_webhook(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Update per-recipient push delivery status from Appwrite Messaging callbacks."""
    msg_id = (
        payload.get("provider_message_id")
        or payload.get("id")
        or payload.get("$id")
        or payload.get("messageId")
    )
    raw_status = str(payload.get("status", "QUEUED")).lower()
    status_map = {
        "sent": "SENT",
        "processing": "QUEUED",
        "scheduled": "QUEUED",
        "queued": "QUEUED",
        "failed": "FAILED",
        "delivery_failed": "FAILED",
    }
    mapped_status = status_map.get(raw_status, raw_status.upper())
    errors = payload.get("deliveryErrors")
    err_msg = payload.get("error") or ("; ".join(str(e) for e in errors) if errors else None)

    if not msg_id:
        raise HTTPException(status_code=400, detail="Missing provider_message_id in webhook payload")

    updated = alert_service.apply_push_delivery_webhook(
        provider_message_id=str(msg_id),
        status=mapped_status,
        error_message=err_msg,
        db=db,
    )
    if not updated:
        return {"status": "ignored", "reason": "provider_message_id not found"}
    return {"status": "updated", "alert_id": updated.alert_id, "alert_status": updated.status}

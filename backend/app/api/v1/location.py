"""Location update and breadcrumb APIs."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.location import (
    LocationCreateRequest,
    LocationResponse,
    LocationTrailResponse,
)
from app.services.location_service import location_service

router = APIRouter(prefix="/location", tags=["Location Tracking"])


@router.post(
    "",
    response_model=LocationResponse,
    summary="Record live user geolocation telemetry",
)
def record_location(
    request: LocationCreateRequest,
    db: Session = Depends(get_db),
) -> LocationResponse:
    """Receives Browser Geolocation coordinates and persists them to PostgreSQL/database."""
    try:
        return location_service.record_location(request, db=db)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to record location log: {str(exc)}"
        )


@router.get(
    "/latest/{session_id}",
    response_model=LocationResponse,
    summary="Get most recent position for a safety session",
)
def get_latest_location(
    session_id: str,
    db: Session = Depends(get_db),
) -> LocationResponse:
    """Fetch user's current known GPS fix."""
    latest = location_service.get_latest_location(session_id, db=db)
    if not latest:
        raise HTTPException(
            status_code=404, detail=f"No location records found for session {session_id}"
        )
    return latest


@router.get(
    "/trail/{session_id}",
    response_model=LocationTrailResponse,
    summary="Get GPS breadcrumbs for live map rendering",
)
def get_location_trail(
    session_id: str,
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
) -> LocationTrailResponse:
    """Fetch chronological path points for route map visualization."""
    return location_service.get_location_trail(session_id, db=db, limit=limit)

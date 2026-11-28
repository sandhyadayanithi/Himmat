"""Location tracking and breadcrumb trail service."""

import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.config import get_settings
from app.models.location import LocationLog
from app.schemas.location import (
    LocationCreateRequest,
    LocationResponse,
    LocationTrailResponse,
)

logger = logging.getLogger("hershield.location")
settings = get_settings()


class LocationService:
    """Manages GPS telemetry, route breadcrumbs, and live position queries."""

    def record_location(
        self, request: LocationCreateRequest, db: Session
    ) -> LocationResponse:
        """Store GPS location log in PostgreSQL/database."""
        log_entry = LocationLog(
            session_id=request.session_id,
            user_id=request.user_id or "mock_user_123",
            latitude=request.latitude,
            longitude=request.longitude,
            accuracy=request.accuracy,
            altitude=request.altitude,
            speed=request.speed,
            heading=request.heading,
            battery_level=request.battery_level,
            recorded_at=datetime.now(timezone.utc),
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)

        return LocationResponse(
            status="success",
            log_id=log_entry.id,
            session_id=log_entry.session_id,
            latitude=log_entry.latitude,
            longitude=log_entry.longitude,
            accuracy=log_entry.accuracy,
            speed=log_entry.speed,
            heading=log_entry.heading,
            logged_at=log_entry.recorded_at.isoformat(),
        )

    def get_latest_location(
        self, session_id: str, db: Session
    ) -> Optional[LocationResponse]:
        """Fetch most recent location for a given safety session."""
        latest = (
            db.query(LocationLog)
            .filter(LocationLog.session_id == session_id)
            .order_by(desc(LocationLog.recorded_at))
            .first()
        )
        if not latest:
            return None

        return LocationResponse(
            status="success",
            log_id=latest.id,
            session_id=latest.session_id,
            latitude=latest.latitude,
            longitude=latest.longitude,
            accuracy=latest.accuracy,
            speed=latest.speed,
            heading=latest.heading,
            logged_at=latest.recorded_at.isoformat(),
        )

    def get_location_trail(
        self, session_id: str, db: Session, limit: int = 50
    ) -> LocationTrailResponse:
        """Fetch location path/trail for map visualization."""
        points = (
            db.query(LocationLog)
            .filter(LocationLog.session_id == session_id)
            .order_by(desc(LocationLog.recorded_at))
            .limit(limit)
            .all()
        )

        trail_responses: List[LocationResponse] = [
            LocationResponse(
                status="success",
                log_id=p.id,
                session_id=p.session_id,
                latitude=p.latitude,
                longitude=p.longitude,
                accuracy=p.accuracy,
                speed=p.speed,
                heading=p.heading,
                logged_at=p.recorded_at.isoformat(),
            )
            for p in reversed(points)
        ]

        latest = trail_responses[-1] if trail_responses else None

        return LocationTrailResponse(
            session_id=session_id,
            total_points=len(trail_responses),
            latest=latest,
            trail=trail_responses,
        )

    def cleanup_expired_logs(
        self, db: Session, retention_days: Optional[int] = None
    ) -> int:
        """Remove location breadcrumbs older than the configured retention policy."""
        days = retention_days if retention_days is not None else settings.LOCATION_RETENTION_DAYS
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        deleted = (
            db.query(LocationLog)
            .filter(LocationLog.recorded_at < cutoff)
            .delete(synchronize_session=False)
        )
        db.commit()
        logger.info("Purged %d expired location logs older than %d days.", deleted, days)
        return deleted


location_service = LocationService()

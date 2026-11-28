"""Pydantic schemas for location update and tracking."""

from typing import Optional, List
from pydantic import BaseModel, Field


class LocationCreateRequest(BaseModel):
    """Client location report from Geolocation API."""

    session_id: str
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    accuracy: float = Field(..., ge=0.0, description="Accuracy in meters")
    altitude: Optional[float] = None
    speed: Optional[float] = None
    heading: Optional[float] = None
    battery_level: Optional[float] = Field(None, ge=0.0, le=1.0)
    user_id: Optional[str] = "mock_user_123"
    timestamp: Optional[str] = None


class LocationResponse(BaseModel):
    status: str = "success"
    log_id: str
    session_id: str
    latitude: float
    longitude: float
    accuracy: float
    speed: Optional[float] = None
    heading: Optional[float] = None
    logged_at: str


class LocationTrailResponse(BaseModel):
    session_id: str
    total_points: int
    latest: Optional[LocationResponse] = None
    trail: List[LocationResponse] = Field(default_factory=list)

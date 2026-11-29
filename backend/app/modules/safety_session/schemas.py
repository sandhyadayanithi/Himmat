"""Pydantic request and response schemas for D1 Safety Session & User Management."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class RegisterRequest(BaseModel):
    """Payload for registering or syncing a Firebase-authenticated user."""

    full_name: str = Field(..., min_length=1, max_length=120)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=32)


class UserUpdateRequest(BaseModel):
    """Payload for updating the current user's profile."""

    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=32)


class UserResponse(BaseModel):
    """User profile response."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    firebase_uid: str
    email: str
    full_name: str
    phone: str | None = None
    created_at: datetime
    updated_at: datetime
    total_sessions: int = 0
    contacts_count: int = 0
    active_session_id: str | None = None
    active_session_started_at: datetime | None = None
    last_session_at: datetime | None = None


class ContactCreateRequest(BaseModel):
    """Payload to create an emergency contact."""

    name: str = Field(..., min_length=1, max_length=120)
    relationship_type: str = Field(..., min_length=1, max_length=80)
    phone: str = Field(..., min_length=4, max_length=32)
    is_primary: bool = False


class ContactUpdateRequest(BaseModel):
    """Payload to update an emergency contact."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    relationship_type: str | None = Field(default=None, min_length=1, max_length=80)
    phone: str | None = Field(default=None, min_length=4, max_length=32)
    is_primary: bool | None = None


class ContactResponse(BaseModel):
    """Emergency contact response."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    relationship_type: str
    phone: str
    is_primary: bool
    created_at: datetime
    updated_at: datetime


class SessionCreateRequest(BaseModel):
    """Payload to create a new safety session."""

    activate_immediately: bool = False


class SessionUpdateRequest(BaseModel):
    """Payload to activate or stop a safety session."""

    status: Literal["active", "stopped"]


class SessionResponse(BaseModel):
    """Safety session response aligned with contracts/session.schema.json."""

    model_config = ConfigDict(from_attributes=True)

    session_id: str
    user_id: str
    status: Literal["created", "active", "stopped"]
    started_at: datetime | None = None
    ended_at: datetime | None = None
    duration_seconds: int
    voice_monitoring_state: str
    location_monitoring_state: str
    created_at: datetime
    updated_at: datetime

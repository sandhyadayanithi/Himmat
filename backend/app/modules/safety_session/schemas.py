"""Pydantic request and response schemas for D1 Safety Session & User Management."""

import re
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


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
    """Payload to link a registered Himmat user as a trusted emergency contact."""

    email: str = Field(..., min_length=3, max_length=255)
    relationship_type: str = Field(..., min_length=1, max_length=80)
    is_primary: bool = False

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class ContactUpdateRequest(BaseModel):
    """Payload to update an emergency contact relationship or primary flag."""

    relationship_type: str | None = Field(default=None, min_length=1, max_length=80)
    is_primary: bool | None = None


class ContactResponse(BaseModel):
    """Emergency contact response."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    contact_user_id: str | None = None
    name: str
    email: str | None = None
    relationship_type: str
    phone: str | None = None
    is_primary: bool
    created_at: datetime
    updated_at: datetime


class DeviceRegisterRequest(BaseModel):
    """Payload to register a mobile/web push notification device token."""

    device_token: str = Field(..., min_length=4, max_length=512)
    platform: Literal["android", "ios", "web"] = "android"
    device_label: str | None = Field(default=None, max_length=120)


class DeviceUnregisterRequest(BaseModel):
    """Payload to unregister a push device token on logout."""

    device_token: str = Field(..., min_length=4, max_length=512)


class DeviceResponse(BaseModel):
    """Registered push device response."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    platform: str
    appwrite_target_id: str
    device_label: str | None = None
    is_active: bool
    last_seen_at: datetime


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

"""Trusted contacts model for emergency dispatch."""

from datetime import datetime, timezone
import uuid
from sqlalchemy import Column, String, Boolean, DateTime
from app.database import Base


class TrustedContact(Base):
    """User-configured emergency contacts."""

    __tablename__ = "trusted_contacts"

    id = Column(String(36), primary_key=True, default=lambda: f"contact_{uuid.uuid4().hex[:8]}")
    user_id = Column(String(64), index=True, default="mock_user_123")
    name = Column(String(128), nullable=False)
    phone = Column(String(32), nullable=False)
    relationship = Column(String(64), nullable=False)
    email = Column(String(255), nullable=True)
    push_target_id = Column(String(255), nullable=True)
    fcm_token = Column(String(255), nullable=True)
    is_primary = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "phone": self.phone,
            "relationship": self.relationship,
            "email": self.email,
            "push_target_id": self.push_target_id,
            "fcm_token": self.push_target_id or self.fcm_token,
            "is_primary": self.is_primary,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

"""Base notification provider interface and delivery result dataclass."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, Any, Optional


@dataclass
class NotificationDeliveryResult:
    """Standardized result returned by all notification providers."""

    channel: str  # APPWRITE_PUSH, BIRD_SMS, BIRD_EMAIL
    target: str  # Phone number, Push target ID, or Email address
    status: str  # SENT, DELIVERED, FAILED, MOCK_SENT
    success: bool
    provider_message_id: Optional[str] = None
    error: Optional[str] = None
    payload: Dict[str, Any] = field(default_factory=dict)
    dispatched_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class BaseNotificationProvider(ABC):
    """Abstract base class for all HERShield notification providers."""

    @property
    @abstractmethod
    def channel_name(self) -> str:
        """Name of the channel, e.g. APPWRITE_PUSH, BIRD_SMS, BIRD_EMAIL."""
        pass

    @property
    @abstractmethod
    def is_configured(self) -> bool:
        """Whether the provider has valid live credentials configured."""
        pass

    @abstractmethod
    def send_notification(
        self,
        target: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send notification to target destination."""
        pass

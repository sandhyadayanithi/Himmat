"""Multi-channel Notification Dispatcher for HERShield (Appwrite Push)."""

import logging
from typing import Dict, Any, List, Optional

from app.services.notifications.base import NotificationDeliveryResult
from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_email import BirdEmailProvider

logger = logging.getLogger("hershield.notifications.dispatcher")

NOTIFICATION_DISCLAIMER = (
    "Himmat dispatches push alerts over best-effort network protocols (Appwrite Push Notifications) "
    "and persists every emergency alert in-app so trusted contacts can always view and respond."
)


class NotificationDispatcher:
    """Orchestrates emergency push dispatches and target registration via Appwrite."""

    def __init__(self):
        self.push_provider = AppwritePushProvider()
        self.email_provider = BirdEmailProvider()

    def send_push(
        self,
        target_token: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification to a single Appwrite target."""
        return self.push_provider.send_notification(target_token, title, body, data)

    def send_push_to_targets(
        self,
        target_ids: List[str],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification to multiple Appwrite push targets in one request."""
        return self.push_provider.send_to_targets(target_ids, title, body, data)

    def register_push_target(
        self,
        user_id: str,
        device_token: str,
        platform: str = "android",
    ) -> tuple[Optional[str], Optional[str], Optional[str]]:
        """Register or refresh a user's push device target in Appwrite Messaging."""
        return self.push_provider.register_push_target(user_id, device_token, platform)

    def unregister_push_target(self, appwrite_user_id: str, target_id: str) -> bool:
        """Remove a user's push target from Appwrite Messaging on logout."""
        return self.push_provider.unregister_push_target(appwrite_user_id, target_id)

    def send_email(
        self,
        email_address: str,
        subject: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send optional emergency email if configured."""
        return self.email_provider.send_notification(
            target=email_address,
            title=subject,
            body=body,
            data=data,
        )

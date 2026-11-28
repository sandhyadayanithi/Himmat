"""Unified Notification Service for HERShield.

Orchestrates:
1. Appwrite Push Notifications (Web Push)
2. Bird SMS through Appwrite Messaging
3. Optional Bird Email through Appwrite Messaging
"""

from typing import Dict, Any, Optional, List
from app.services.notifications.dispatcher import (
    NotificationDispatcher,
    NOTIFICATION_DISCLAIMER,
)
from app.services.notifications.base import NotificationDeliveryResult

# Global singleton dispatcher
notification_service = NotificationDispatcher()


# Backward-compatible wrapper for fcm_service calls
class NotificationServiceCompat:
    """Compatibility adapter mapping old fcm_service method calls to notification_service."""

    def __init__(self, dispatcher: NotificationDispatcher):
        self.dispatcher = dispatcher

    def send_emergency_notification(
        self,
        target_token: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
        priority: str = "high",
    ) -> Dict[str, Any]:
        """Maps legacy call to active push/SMS dispatcher."""
        result = self.dispatcher.send_push(
            target_token=target_token,
            title=title,
            body=body,
            data=data,
        )
        return {
            "success": result.success,
            "fcm_message_id": result.provider_message_id,
            "provider_message_id": result.provider_message_id,
            "status": "DELIVERED" if result.success else "FAILED",
            "channel": result.channel,
            "delivered_at": result.dispatched_at,
        }


fcm_service = NotificationServiceCompat(notification_service)

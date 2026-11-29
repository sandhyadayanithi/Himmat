"""Notification provider implementations (Appwrite Push & optional Email)."""

from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult
from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_email import BirdEmailProvider

__all__ = [
    "BaseNotificationProvider",
    "NotificationDeliveryResult",
    "AppwritePushProvider",
    "BirdEmailProvider",
]

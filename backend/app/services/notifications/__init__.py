"""Notifications package for HERShield."""

from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult
from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_sms import BirdSMSProvider
from app.services.notifications.bird_email import BirdEmailProvider
from app.services.notifications.dispatcher import (
    NotificationDispatcher,
    NOTIFICATION_DISCLAIMER,
)

__all__ = [
    "BaseNotificationProvider",
    "NotificationDeliveryResult",
    "AppwritePushProvider",
    "BirdSMSProvider",
    "BirdEmailProvider",
    "NotificationDispatcher",
    "NOTIFICATION_DISCLAIMER",
]

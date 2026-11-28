"""Deprecated FCM service module - redirected to Appwrite & Bird notification_service."""

from app.services.notification_service import notification_service, fcm_service

__all__ = ["notification_service", "fcm_service"]

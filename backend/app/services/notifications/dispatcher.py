"""Multi-channel Notification Dispatcher for HERShield."""

import logging
from typing import Dict, Any, List, Optional

from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult
from app.services.notifications.appwrite_push import AppwritePushProvider
from app.services.notifications.bird_sms import BirdSMSProvider
from app.services.notifications.bird_email import BirdEmailProvider

logger = logging.getLogger("hershield.notifications.dispatcher")

NOTIFICATION_DISCLAIMER = (
    "HERShield dispatches alerts over best-effort network protocols (Appwrite Web Push, cellular SMS); "
    "notifications are dispatched promptly but delivery is contingent on network coverage, carrier routing, "
    "and device connectivity, and is not guaranteed under all conditions."
)


class NotificationDispatcher:
    """Orchestrates multi-channel emergency alert dispatches across Push, SMS, and Email."""

    def __init__(self):
        self.push_provider: BaseNotificationProvider = AppwritePushProvider()
        self.sms_provider: BaseNotificationProvider = BirdSMSProvider()
        self.email_provider: BaseNotificationProvider = BirdEmailProvider()

    def send_push(
        self,
        target_token: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification via active push provider (Appwrite)."""
        return self.push_provider.send_notification(target_token, title, body, data)

    def send_sms(
        self,
        phone_number: str,
        message: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send SMS alert via active SMS provider (Bird through Appwrite)."""
        return self.sms_provider.send_notification(
            target=phone_number,
            title="[HERShield Alert]",
            body=message,
            data=data,
        )

    def send_email(
        self,
        email_address: str,
        subject: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send optional emergency email via Bird Email through Appwrite."""
        return self.email_provider.send_notification(
            target=email_address,
            title=subject,
            body=body,
            data=data,
        )

    def dispatch_emergency_contacts(
        self,
        contacts: List[Any],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> List[NotificationDeliveryResult]:
        """Dispatch multi-channel emergency notifications to all configured contacts.

        Sends Bird SMS to each contact's phone, Appwrite Push if push target is available,
        and optional Bird Email if email address is configured.
        """
        results: List[NotificationDeliveryResult] = []

        for contact in contacts:
            # 1. Primary emergency channel: Bird SMS
            phone = getattr(contact, "phone", None) or (contact.get("phone") if isinstance(contact, dict) else None)
            if phone:
                sms_res = self.sms_provider.send_notification(
                    target=phone,
                    title=title,
                    body=body,
                    data=data,
                )
                results.append(sms_res)

            # 2. Appwrite Push target (if registered for contact)
            push_target = (
                getattr(contact, "push_target_id", None)
                or getattr(contact, "fcm_token", None)
                or (contact.get("push_target_id") if isinstance(contact, dict) else None)
                or (contact.get("fcm_token") if isinstance(contact, dict) else None)
            )
            if push_target:
                push_res = self.push_provider.send_notification(
                    target=push_target,
                    title=title,
                    body=body,
                    data=data,
                )
                results.append(push_res)

            # 3. Optional Bird Email (if contact has email)
            email = getattr(contact, "email", None) or (contact.get("email") if isinstance(contact, dict) else None)
            if email and self.email_provider.is_configured:
                email_res = self.email_provider.send_notification(
                    target=email,
                    title=title,
                    body=body,
                    data=data,
                )
                results.append(email_res)

        return results

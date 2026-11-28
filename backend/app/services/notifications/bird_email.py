"""Optional Bird Email Notification Provider through Appwrite Messaging for HERShield."""

import logging
import uuid
from typing import Dict, Any, Optional
from datetime import datetime, timezone
import httpx

from app.config import get_settings
from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult

logger = logging.getLogger("hershield.notifications.bird_email")
settings = get_settings()


class BirdEmailProvider(BaseNotificationProvider):
    """Dispatches optional emergency alert emails via Bird Email through Appwrite Messaging."""

    @property
    def channel_name(self) -> str:
        return "BIRD_EMAIL"

    @property
    def is_configured(self) -> bool:
        return settings.is_bird_email_configured

    def send_notification(
        self,
        target: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send optional emergency alert email.

        If email is unconfigured or target is missing, safely skips without breaking the safety session.
        """
        now_iso = datetime.now(timezone.utc).isoformat()
        email_address = target.strip() if target else ""

        if not email_address:
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target="none",
                status="SKIPPED",
                success=True,
                payload={"reason": "No email address provided for contact"},
                dispatched_at=now_iso,
            )

        # 1. Unconfigured Optional Notice
        if not self.is_configured:
            logger.debug(
                "Bird Email is optional and not configured. Skipping email dispatch to %s.",
                email_address,
            )
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=email_address,
                status="MOCK_SENT",
                success=True,
                provider_message_id=f"email_mock_{uuid.uuid4().hex[:12]}",
                payload={"reason": "Email provider unconfigured (optional mode)", "recipient": email_address},
                dispatched_at=now_iso,
            )

        # 2. Live Dispatch via Appwrite Messaging Bird Email Provider
        try:
            url = f"{settings.APPWRITE_ENDPOINT.rstrip('/')}/messaging/messages/email"
            headers = {
                "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
                "X-Appwrite-Key": settings.APPWRITE_API_KEY,
                "Content-Type": "application/json",
            }
            body_payload = {
                "messageId": f"email_{uuid.uuid4().hex[:16]}",
                "subject": title,
                "content": f"<p>{body}</p>",
                "targets": [email_address],
                "providerId": settings.appwrite_bird_email_provider_id,
            }

            with httpx.Client(timeout=10.0) as client:
                resp = client.post(url, headers=headers, json=body_payload)
                if resp.status_code in (200, 201, 202):
                    res_json = resp.json()
                    msg_id = res_json.get("$id", body_payload["messageId"])
                    logger.info("Bird Email dispatched via Appwrite: %s", msg_id)
                    return NotificationDeliveryResult(
                        channel=self.channel_name,
                        target=email_address,
                        status="SENT",
                        success=True,
                        provider_message_id=msg_id,
                        payload=res_json,
                        dispatched_at=now_iso,
                    )
                else:
                    err_msg = f"Appwrite Bird Email HTTP {resp.status_code}: {resp.text}"
                    logger.warning(err_msg)
                    return NotificationDeliveryResult(
                        channel=self.channel_name,
                        target=email_address,
                        status="FAILED",
                        success=False,
                        error=err_msg,
                        dispatched_at=now_iso,
                    )
        except Exception as exc:
            # Handle email provider errors without breaking the safety session
            logger.warning("Optional Bird Email delivery encountered error: %s", exc)
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=email_address,
                status="FAILED",
                success=False,
                error=str(exc),
                dispatched_at=now_iso,
            )

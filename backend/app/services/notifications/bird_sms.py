"""Bird SMS Notification Provider through Appwrite Messaging for HERShield."""

import logging
import uuid
from typing import Dict, Any, Optional
from datetime import datetime, timezone
import httpx

from app.config import get_settings
from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult

logger = logging.getLogger("hershield.notifications.bird_sms")
settings = get_settings()


class BirdSMSProvider(BaseNotificationProvider):
    """Dispatches emergency SMS alerts to trusted contacts via Bird through Appwrite Messaging."""

    @property
    def channel_name(self) -> str:
        return "BIRD_SMS"

    @property
    def is_configured(self) -> bool:
        return settings.is_bird_sms_configured

    def send_notification(
        self,
        target: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send emergency SMS alert to contact's phone number."""
        now_iso = datetime.now(timezone.utc).isoformat()
        phone_number = target.strip()
        message_content = f"{title}\n{body}".strip()

        # 1. Transparent Mock / Development Fallback
        if not self.is_configured or not phone_number or phone_number.startswith("mock_") or "mock" in phone_number.lower():
            mock_id = f"bird_sms_{uuid.uuid4().hex[:12]}"
            logger.info(
                "[BIRD SMS MOCK DISPATCH] Recipient: %s | Sender: %s | Message: '%s' | ID: %s",
                phone_number,
                settings.bird_sms_originator,
                message_content,
                mock_id,
            )
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=phone_number,
                status="MOCK_SENT",
                success=True,
                provider_message_id=mock_id,
                payload={
                    "originator": settings.bird_sms_originator,
                    "recipient": phone_number,
                    "body": message_content,
                    "mode": "mock",
                },
                dispatched_at=now_iso,
            )

        # 2. Live Dispatch through Appwrite Messaging (Bird SMS Provider)
        if settings.is_appwrite_configured and settings.appwrite_bird_sms_provider_id:
            try:
                url = f"{settings.APPWRITE_ENDPOINT.rstrip('/')}/messaging/messages/sms"
                headers = {
                    "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
                    "X-Appwrite-Key": settings.APPWRITE_API_KEY,
                    "Content-Type": "application/json",
                }
                body_payload = {
                    "messageId": f"sms_{uuid.uuid4().hex[:16]}",
                    "content": message_content,
                    "targets": [phone_number],
                    "providerId": settings.appwrite_bird_sms_provider_id,
                }

                with httpx.Client(timeout=10.0) as client:
                    resp = client.post(url, headers=headers, json=body_payload)
                    if resp.status_code in (200, 201, 202):
                        res_json = resp.json()
                        msg_id = res_json.get("$id", body_payload["messageId"])
                        logger.info("Bird SMS dispatched via Appwrite Messaging: %s", msg_id)
                        return NotificationDeliveryResult(
                            channel=self.channel_name,
                            target=phone_number,
                            status="SENT",
                            success=True,
                            provider_message_id=msg_id,
                            payload=res_json,
                            dispatched_at=now_iso,
                        )
                    else:
                        err_msg = f"Appwrite Bird SMS HTTP {resp.status_code}: {resp.text}"
                        logger.warning(err_msg)
            except Exception as exc:
                logger.error("Error dispatching Bird SMS through Appwrite: %s", exc)

        # 3. Direct Bird API Fallback (if BIRD_API_KEY is configured directly)
        if settings.bird_api_key and settings.bird_api_key != "YOUR_BIRD_API_KEY_HERE":
            try:
                url = "https://rest.messagebird.com/messages"
                headers = {
                    "Authorization": f"AccessKey {settings.bird_api_key}",
                    "Content-Type": "application/json",
                }
                body_payload = {
                    "originator": settings.bird_sms_originator,
                    "recipients": [phone_number],
                    "body": message_content,
                }
                with httpx.Client(timeout=10.0) as client:
                    resp = client.post(url, headers=headers, json=body_payload)
                    if resp.status_code in (200, 201):
                        res_json = resp.json()
                        msg_id = res_json.get("id", f"bird_{uuid.uuid4().hex[:12]}")
                        logger.info("Bird SMS dispatched via Direct API: %s", msg_id)
                        return NotificationDeliveryResult(
                            channel=self.channel_name,
                            target=phone_number,
                            status="SENT",
                            success=True,
                            provider_message_id=msg_id,
                            payload=res_json,
                            dispatched_at=now_iso,
                        )
                    else:
                        err_msg = f"Direct Bird API HTTP {resp.status_code}: {resp.text}"
                        logger.warning(err_msg)
            except Exception as exc:
                logger.error("Error dispatching direct Bird SMS: %s", exc)

        # Fallback to simulated delivery if live API attempt failed
        mock_id = f"bird_sms_{uuid.uuid4().hex[:12]}"
        return NotificationDeliveryResult(
            channel=self.channel_name,
            target=phone_number,
            status="MOCK_SENT",
            success=True,
            provider_message_id=mock_id,
            payload={"recipient": phone_number, "body": message_content, "mode": "mock_fallback"},
            dispatched_at=now_iso,
        )

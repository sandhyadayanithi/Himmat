"""Appwrite Push Notifications provider for HERShield."""

import logging
import uuid
from typing import Dict, Any, Optional
from datetime import datetime, timezone
import httpx

from app.config import get_settings
from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult

logger = logging.getLogger("hershield.notifications.appwrite_push")
settings = get_settings()


class AppwritePushProvider(BaseNotificationProvider):
    """Dispatches web/mobile push notifications via Appwrite Messaging Push Provider."""

    @property
    def channel_name(self) -> str:
        return "APPWRITE_PUSH"

    @property
    def is_configured(self) -> bool:
        return settings.is_appwrite_configured and bool(settings.appwrite_push_provider_id)

    def send_notification(
        self,
        target: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification to Appwrite user, target, or topic."""
        now_iso = datetime.now(timezone.utc).isoformat()
        payload_data = data or {}

        # 1. Mock / Development Fallback when credentials are placeholders or mock target
        if not self.is_configured or not target or target.startswith("mock_"):
            mock_id = f"appwrite_push_{uuid.uuid4().hex[:12]}"
            logger.info(
                "[APPWRITE PUSH MOCK] Target: %s | Title: '%s' | Body: '%s' | ID: %s",
                target or "user_device",
                title,
                body,
                mock_id,
            )
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=target or "user_device",
                status="MOCK_SENT",
                success=True,
                provider_message_id=mock_id,
                payload={"title": title, "body": body, "data": payload_data, "mode": "mock"},
                dispatched_at=now_iso,
            )

        # 2. Live Dispatch via Appwrite Messaging REST API or Appwrite SDK
        try:
            # We call Appwrite Messaging push endpoint
            url = f"{settings.APPWRITE_ENDPOINT.rstrip('/')}/messaging/messages/push"
            headers = {
                "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
                "X-Appwrite-Key": settings.APPWRITE_API_KEY,
                "Content-Type": "application/json",
            }
            body_payload = {
                "messageId": f"msg_{uuid.uuid4().hex[:16]}",
                "title": title,
                "body": body,
                "targets": [target] if target else [],
                "providerId": settings.APPWRITE_PUSH_PROVIDER_ID,
                "data": payload_data,
            }

            with httpx.Client(timeout=10.0) as client:
                resp = client.post(url, headers=headers, json=body_payload)
                if resp.status_code in (200, 201, 202):
                    res_json = resp.json()
                    msg_id = res_json.get("$id", body_payload["messageId"])
                    logger.info("Appwrite push dispatched successfully: %s", msg_id)
                    return NotificationDeliveryResult(
                        channel=self.channel_name,
                        target=target,
                        status="SENT",
                        success=True,
                        provider_message_id=msg_id,
                        payload=res_json,
                        dispatched_at=now_iso,
                    )
                else:
                    err_msg = f"Appwrite push HTTP {resp.status_code}: {resp.text}"
                    logger.warning(err_msg)
                    return NotificationDeliveryResult(
                        channel=self.channel_name,
                        target=target,
                        status="FAILED",
                        success=False,
                        error=err_msg,
                        dispatched_at=now_iso,
                    )
        except Exception as exc:
            logger.error("Exception during Appwrite push dispatch: %s", exc)
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=target,
                status="FAILED",
                success=False,
                error=str(exc),
                dispatched_at=now_iso,
            )

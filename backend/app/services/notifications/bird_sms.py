"""Bird SMS Notification Provider through Appwrite Messaging for HERShield."""

import hashlib
import logging
import uuid
from typing import Dict, Any, Optional
from datetime import datetime, timezone
import httpx

from app.config import get_settings
from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult

logger = logging.getLogger("hershield.notifications.bird_sms")
settings = get_settings()


def _mask_phone(phone: str) -> str:
    cleaned = phone.strip()
    if len(cleaned) <= 4:
        return "***"
    return f"***{cleaned[-4:]}"


def _normalize_phone(phone: str) -> str:
    raw = phone.strip()
    if not raw:
        return ""
    has_plus = raw.startswith("+")
    digits = "".join(ch for ch in raw if ch.isdigit())
    if not digits:
        return raw
    if has_plus:
        return f"+{digits}"
    if len(digits) == 10:
        return f"+91{digits}"
    return f"+{digits}"


def _ensure_appwrite_sms_target(
    client: httpx.Client,
    base_url: str,
    headers: Dict[str, str],
    phone_number: str,
    provider_id: str,
) -> tuple[Optional[str], Optional[str]]:
    """Ensure an Appwrite User and SMS Target exist for the given E.164 phone number."""
    phone_hash = hashlib.sha256(phone_number.encode("utf-8")).hexdigest()[:16]
    appwrite_user_id = f"hs_sms_{phone_hash}"
    target_id = f"tgt_{phone_hash}"

    # Ensure Appwrite user exists (ignore 409 Conflict if already created)
    user_resp = client.post(
        f"{base_url}/users",
        headers=headers,
        json={"userId": appwrite_user_id, "name": "HERShield Contact"},
    )
    if user_resp.status_code not in (200, 201, 409):
        err = f"Appwrite user registration HTTP {user_resp.status_code}"
        logger.warning(
            "Appwrite user ensure failed for target=%s http=%s detail=%s",
            _mask_phone(phone_number),
            user_resp.status_code,
            user_resp.text[:200],
        )
        return None, err

    # Ensure Appwrite SMS target exists for this user (ignore 409 Conflict)
    target_resp = client.post(
        f"{base_url}/users/{appwrite_user_id}/targets",
        headers=headers,
        json={
            "targetId": target_id,
            "providerType": "sms",
            "identifier": phone_number,
            "providerId": provider_id,
        },
    )
    if target_resp.status_code in (200, 201, 409):
        return target_id, None

    err = f"Appwrite SMS target registration HTTP {target_resp.status_code}"
    logger.warning(
        "Appwrite SMS target ensure failed for target=%s http=%s detail=%s",
        _mask_phone(phone_number),
        target_resp.status_code,
        target_resp.text[:200],
    )
    return None, err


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
        raw_phone = target.strip()
        phone_number = _normalize_phone(raw_phone)
        masked = _mask_phone(phone_number)
        message_content = f"{title}\n{body}".strip()

        # 1. Transparent Mock / Development Fallback (ONLY when unconfigured or explicit mock target)
        if not self.is_configured or not phone_number or phone_number.startswith("mock_") or "mock" in raw_phone.lower():
            mock_id = f"bird_sms_{uuid.uuid4().hex[:12]}"
            logger.info(
                "[BIRD SMS MOCK DISPATCH] recipient=%s sender=%s id=%s",
                masked,
                settings.bird_sms_originator,
                mock_id,
            )
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=raw_phone,
                status="MOCK_SENT",
                success=True,
                provider_message_id=mock_id,
                payload={
                    "originator": settings.bird_sms_originator,
                    "recipient": raw_phone,
                    "mode": "mock",
                },
                dispatched_at=now_iso,
            )

        last_error: Optional[str] = None

        # 2. Live Dispatch through Appwrite Messaging (Bird SMS Provider)
        if settings.is_appwrite_configured and settings.appwrite_bird_sms_provider_id:
            try:
                base_url = settings.APPWRITE_ENDPOINT.rstrip("/")
                url = f"{base_url}/messaging/messages/sms"
                headers = {
                    "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
                    "X-Appwrite-Key": settings.APPWRITE_API_KEY,
                    "Content-Type": "application/json",
                }

                with httpx.Client(timeout=10.0) as client:
                    target_id, target_err = _ensure_appwrite_sms_target(
                        client=client,
                        base_url=base_url,
                        headers=headers,
                        phone_number=phone_number,
                        provider_id=settings.appwrite_bird_sms_provider_id,
                    )
                    if not target_id:
                        last_error = target_err or "Failed to register Appwrite SMS target for phone number"
                    else:
                        body_payload = {
                            "messageId": f"sms_{uuid.uuid4().hex[:16]}",
                            "content": message_content,
                            "targets": [target_id],
                            "providerId": settings.appwrite_bird_sms_provider_id,
                        }
                        resp = client.post(url, headers=headers, json=body_payload)
                        if resp.status_code in (200, 201, 202):
                            res_json = resp.json()
                            msg_id = res_json.get("$id", body_payload["messageId"])
                            raw_status = str(res_json.get("status", "")).lower()
                            if raw_status == "sent":
                                mapped_status = "SENT"
                                is_success = True
                            elif raw_status == "failed":
                                mapped_status = "FAILED"
                                is_success = False
                            elif raw_status in ("processing", "scheduled", "draft") or resp.status_code == 202:
                                mapped_status = "ACCEPTED"
                                is_success = True
                            else:
                                mapped_status = "SENT"
                                is_success = True

                            logger.info(
                                "Bird SMS via Appwrite recipient=%s http=%s status=%s id=%s",
                                masked,
                                resp.status_code,
                                mapped_status,
                                msg_id,
                            )
                            return NotificationDeliveryResult(
                                channel=self.channel_name,
                                target=raw_phone,
                                status=mapped_status,
                                success=is_success,
                                provider_message_id=msg_id,
                                error=None if is_success else str(res_json.get("errors", "Provider reported failure")),
                                payload=res_json,
                                dispatched_at=now_iso,
                            )
                        else:
                            last_error = f"Appwrite Bird SMS HTTP {resp.status_code}"
                            logger.warning(
                                "Bird SMS via Appwrite failed recipient=%s http=%s detail=%s",
                                masked,
                                resp.status_code,
                                resp.text[:200],
                            )
            except Exception as exc:
                last_error = f"Appwrite Bird SMS error: {str(exc)}"
                logger.error("Error dispatching Bird SMS via Appwrite recipient=%s: %s", masked, exc)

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
                        logger.info("Bird SMS dispatched via Direct API recipient=%s id=%s", masked, msg_id)
                        return NotificationDeliveryResult(
                            channel=self.channel_name,
                            target=raw_phone,
                            status="ACCEPTED",
                            success=True,
                            provider_message_id=msg_id,
                            payload=res_json,
                            dispatched_at=now_iso,
                        )
                    else:
                        last_error = f"Direct Bird API HTTP {resp.status_code}"
                        logger.warning("Direct Bird API failed recipient=%s http=%s", masked, resp.status_code)
            except Exception as exc:
                last_error = f"Direct Bird API error: {str(exc)}"
                logger.error("Error dispatching direct Bird SMS recipient=%s: %s", masked, exc)

        # Live dispatch was configured and failed — NEVER fake MOCK_SENT
        logger.error("Bird SMS delivery FAILED recipient=%s reason=%s", masked, last_error or "Unknown provider error")
        return NotificationDeliveryResult(
            channel=self.channel_name,
            target=raw_phone,
            status="FAILED",
            success=False,
            provider_message_id=None,
            error=last_error or "SMS provider delivery failed",
            payload={"mode": "live_failed", "error": last_error or "SMS provider delivery failed"},
            dispatched_at=now_iso,
        )

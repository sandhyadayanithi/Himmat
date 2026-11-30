"""Appwrite Push Notifications provider for HERShield."""

import hashlib
import logging
import uuid
from typing import Dict, Any, Optional, List
from datetime import datetime, timezone
import httpx

from app.config import get_settings
from app.services.notifications.base import BaseNotificationProvider, NotificationDeliveryResult

logger = logging.getLogger("hershield.notifications.appwrite_push")
settings = get_settings()


def _map_appwrite_push_status(
    raw_status: str, delivered_total: int, errors: list, http_code: int
) -> tuple[str, bool, Optional[str]]:
    """Map Appwrite Messaging push response fields into truthful status semantics."""
    status_lower = str(raw_status or "").lower()
    err_msg = "; ".join(str(e) for e in errors) if errors else None

    if status_lower == "failed" or (err_msg and delivered_total == 0):
        return "FAILED", False, err_msg or "Provider reported push delivery failure"
    if status_lower == "sent":
        if delivered_total > 0:
            return "SENT", True, None
        return ("FAILED", False, err_msg) if err_msg else ("SENT", True, None)
    if status_lower in ("processing", "scheduled", "draft", "queued") or http_code == 202:
        return "QUEUED", True, None
    return "QUEUED", True, None


class AppwritePushProvider(BaseNotificationProvider):
    """Dispatches mobile/web push notifications via Appwrite Messaging Push Provider."""

    @property
    def channel_name(self) -> str:
        return "APPWRITE_PUSH"

    @property
    def is_configured(self) -> bool:
        return settings.is_appwrite_push_configured

    def register_push_target(
        self,
        user_id: str,
        device_token: str,
        platform: str = "android",
    ) -> tuple[Optional[str], Optional[str], Optional[str]]:
        """Register or reuse an Appwrite User + Push Target for a device token."""
        token = (device_token or "").strip()
        if not token:
            return None, None, "Device token is required"

        appwrite_user_id = f"hs_usr_{hashlib.sha256(user_id.encode('utf-8')).hexdigest()[:18]}"
        target_id = f"pt_{hashlib.sha256(f'{user_id}:{token}'.encode('utf-8')).hexdigest()[:18]}"

        if not self.is_configured or token.startswith("mock_"):
            return appwrite_user_id, f"mock_target_{target_id}", None

        base_url = settings.APPWRITE_ENDPOINT.rstrip("/")
        headers = {
            "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
            "X-Appwrite-Key": settings.APPWRITE_API_KEY,
            "Content-Type": "application/json",
        }
        provider_id = settings.APPWRITE_PUSH_PROVIDER_ID

        try:
            with httpx.Client(timeout=12.0) as client:
                # 1. Ensure Appwrite user exists
                u_resp = client.post(
                    f"{base_url}/users",
                    headers=headers,
                    json={"userId": appwrite_user_id, "name": f"Himmat User ({platform})"},
                )
                if u_resp.status_code not in (200, 201, 409):
                    return None, None, f"Appwrite user registration HTTP {u_resp.status_code}"

                # 2. Check existing push targets on this Appwrite user to avoid duplicates
                list_resp = client.get(f"{base_url}/users/{appwrite_user_id}/targets", headers=headers)
                if list_resp.status_code == 200:
                    for existing in list_resp.json().get("targets", []):
                        if existing.get("providerType") == "push" and existing.get("identifier") == token:
                            existing_id = existing.get("$id")
                            if existing.get("providerId") != provider_id and existing_id:
                                client.patch(
                                    f"{base_url}/users/{appwrite_user_id}/targets/{existing_id}",
                                    headers=headers,
                                    json={"providerId": provider_id, "identifier": token},
                                )
                            return appwrite_user_id, existing_id, None

                # 3. Create new push target
                t_resp = client.post(
                    f"{base_url}/users/{appwrite_user_id}/targets",
                    headers=headers,
                    json={
                        "targetId": target_id,
                        "providerType": "push",
                        "identifier": token,
                        "providerId": provider_id,
                        "name": f"{platform}-device",
                    },
                )
                if t_resp.status_code in (200, 201):
                    return appwrite_user_id, t_resp.json().get("$id", target_id), None

                if t_resp.status_code == 409:
                    retry_resp = client.post(
                        f"{base_url}/users/{appwrite_user_id}/targets",
                        headers=headers,
                        json={
                            "targetId": "unique()",
                            "providerType": "push",
                            "identifier": token,
                            "providerId": provider_id,
                            "name": f"{platform}-device",
                        },
                    )
                    if retry_resp.status_code in (200, 201):
                        return appwrite_user_id, retry_resp.json().get("$id"), None
                    return None, None, f"Appwrite push target retry HTTP {retry_resp.status_code}"

                return None, None, f"Appwrite push target HTTP {t_resp.status_code}"
        except Exception as exc:
            logger.warning("Appwrite push target registration failed for user=%s: %s", user_id, exc)
            return None, None, str(exc)

    def unregister_push_target(self, appwrite_user_id: str, target_id: str) -> bool:
        """Delete an Appwrite push target on logout."""
        if not self.is_configured or not target_id or target_id.startswith("mock_"):
            return True

        base_url = settings.APPWRITE_ENDPOINT.rstrip("/")
        headers = {
            "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
            "X-Appwrite-Key": settings.APPWRITE_API_KEY,
        }
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.delete(
                    f"{base_url}/users/{appwrite_user_id}/targets/{target_id}",
                    headers=headers,
                )
                return resp.status_code in (200, 204, 404)
        except Exception as exc:
            logger.warning("Failed to delete Appwrite push target %s: %s", target_id, exc)
            return False

    def send_notification(
        self,
        target: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification to a single Appwrite push target."""
        return self.send_to_targets([target] if target else [], title, body, data)

    def send_to_targets(
        self,
        target_ids: List[str],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> NotificationDeliveryResult:
        """Send push notification to one or more Appwrite push target IDs."""
        now_iso = datetime.now(timezone.utc).isoformat()
        payload_data = {str(k): str(v) for k, v in (data or {}).items() if v is not None}
        clean_targets = [t.strip() for t in target_ids if t and t.strip()]

        if not clean_targets:
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target="",
                status="CREATED",
                success=False,
                error="No registered push targets for recipient",
                dispatched_at=now_iso,
            )

        # Mock fallback ONLY when unconfigured or explicit mock target
        if not self.is_configured or all(t.startswith("mock_") for t in clean_targets):
            mock_id = f"appwrite_push_{uuid.uuid4().hex[:12]}"
            logger.info("[APPWRITE PUSH MOCK] targets=%d id=%s", len(clean_targets), mock_id)
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=clean_targets[0],
                status="SENT",
                success=True,
                provider_message_id=mock_id,
                payload={"title": title, "body": body, "data": payload_data, "mode": "mock"},
                dispatched_at=now_iso,
            )

        live_targets = [t for t in clean_targets if not t.startswith("mock_")]
        try:
            url = f"{settings.APPWRITE_ENDPOINT.rstrip('/')}/messaging/messages/push"
            headers = {
                "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
                "X-Appwrite-Key": settings.APPWRITE_API_KEY,
                "Content-Type": "application/json",
            }
            body_payload = {
                "messageId": f"push_{uuid.uuid4().hex[:16]}",
                "title": title,
                "body": body,
                "targets": live_targets,
                "data": payload_data,
            }

            with httpx.Client(timeout=12.0) as client:
                resp = client.post(url, headers=headers, json=body_payload)
                if resp.status_code in (200, 201, 202):
                    res_json = resp.json()
                    msg_id = res_json.get("$id", body_payload["messageId"])
                    mapped_status, is_success, err_msg = _map_appwrite_push_status(
                        res_json.get("status", ""),
                        int(res_json.get("deliveredTotal") or 0),
                        res_json.get("deliveryErrors") or [],
                        resp.status_code,
                    )
                    logger.info(
                        "Appwrite push targets=%d http=%s status=%s id=%s",
                        len(live_targets),
                        resp.status_code,
                        mapped_status,
                        msg_id,
                    )
                    return NotificationDeliveryResult(
                        channel=self.channel_name,
                        target=live_targets[0],
                        status=mapped_status,
                        success=is_success,
                        provider_message_id=msg_id,
                        error=err_msg,
                        payload=res_json,
                        dispatched_at=now_iso,
                    )

                err_msg = f"Appwrite push HTTP {resp.status_code}: {resp.text[:200]}"
                logger.warning(err_msg)
                return NotificationDeliveryResult(
                    channel=self.channel_name,
                    target=live_targets[0],
                    status="FAILED",
                    success=False,
                    error=f"Appwrite push HTTP {resp.status_code}",
                    payload={"mode": "live_failed", "error": err_msg},
                    dispatched_at=now_iso,
                )
        except Exception as exc:
            logger.error("Error dispatching Appwrite push: %s", exc)
            return NotificationDeliveryResult(
                channel=self.channel_name,
                target=live_targets[0],
                status="FAILED",
                success=False,
                error=str(exc),
                dispatched_at=now_iso,
            )

    def fetch_message_status(self, provider_message_id: str) -> Optional[Dict[str, Any]]:
        """Query Appwrite Messaging for downstream push delivery status and errors."""
        if (
            not provider_message_id
            or provider_message_id.startswith("appwrite_push_")
            or not self.is_configured
        ):
            return None

        base_url = settings.APPWRITE_ENDPOINT.rstrip("/")
        headers = {
            "X-Appwrite-Project": settings.APPWRITE_PROJECT_ID,
            "X-Appwrite-Key": settings.APPWRITE_API_KEY,
        }
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(f"{base_url}/messaging/messages/{provider_message_id}", headers=headers)
                if resp.status_code != 200:
                    return None
                data = resp.json()
                mapped, _, err_msg = _map_appwrite_push_status(
                    data.get("status", ""),
                    int(data.get("deliveredTotal") or 0),
                    data.get("deliveryErrors") or [],
                    resp.status_code,
                )
                return {
                    "status": mapped,
                    "raw_status": str(data.get("status", "")).lower(),
                    "delivered_total": int(data.get("deliveredTotal") or 0),
                    "error": err_msg,
                }
        except Exception as exc:
            logger.warning("Failed to fetch Appwrite push status for %s: %s", provider_message_id, exc)
            return None

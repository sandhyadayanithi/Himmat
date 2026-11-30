"""Firebase Admin SDK initialization and token verification helpers."""

from functools import lru_cache
from typing import Any
import json
import os
import firebase_admin
from firebase_admin import auth, credentials
from app.config import get_settings


@lru_cache
def init_firebase_app() -> firebase_admin.App | None:
    """Initialize Firebase Admin SDK once when credentials or project ID are present."""
    if firebase_admin._apps:
        return firebase_admin.get_app()

    settings = get_settings()

    # 1. Check raw JSON in environment variable (common in Render / cloud deployments)
    raw_json = getattr(settings, "FIREBASE_SERVICE_ACCOUNT_JSON", None) or os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON")
    if raw_json and raw_json.strip():
        try:
            cert_data = json.loads(raw_json)
            cred = credentials.Certificate(cert_data)
            return firebase_admin.initialize_app(cred)
        except Exception as exc:
            pass

    # 2. Check resolved certificate file path
    cred_path = settings.resolved_firebase_credentials_path
    if cred_path.exists():
        cred = credentials.Certificate(str(cred_path))
        return firebase_admin.initialize_app(cred)

    # 3. Check fallback with hyphens or underscores
    for alt_name in ("firebase-service-account.json", "firebase_service_account.json"):
        alt_path = cred_path.parent / alt_name
        if alt_path.exists():
            cred = credentials.Certificate(str(alt_path))
            return firebase_admin.initialize_app(cred)

    if settings.firebase_project_id:
        return firebase_admin.initialize_app(
            options={"projectId": settings.firebase_project_id}
        )

    return None


def verify_firebase_token(id_token: str) -> dict[str, Any]:
    """Verify a Firebase ID token from the Authorization header."""
    app = init_firebase_app()
    if app is None:
        raise RuntimeError(
            "Firebase Admin is not configured. Add backend/firebase-service-account.json."
        )
    return auth.verify_id_token(id_token, app=app)

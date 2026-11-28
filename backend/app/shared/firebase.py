"""Firebase Admin SDK initialization and token verification helpers."""

from functools import lru_cache
from typing import Any
import firebase_admin
from firebase_admin import auth, credentials
from app.config import get_settings


@lru_cache
def init_firebase_app() -> firebase_admin.App | None:
    """Initialize Firebase Admin SDK once when credentials or project ID are present."""
    if firebase_admin._apps:
        return firebase_admin.get_app()

    settings = get_settings()
    cred_path = settings.resolved_firebase_credentials_path

    if cred_path.exists():
        cred = credentials.Certificate(str(cred_path))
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

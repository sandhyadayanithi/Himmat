"""Firebase Bearer token authentication dependencies for FastAPI routes."""

from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.database import get_db
from app.shared.firebase import verify_firebase_token

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class FirebaseClaims:
    """Verified identity claims extracted from a Firebase ID token."""

    uid: str
    email: str | None = None
    name: str | None = None


def get_current_firebase_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> FirebaseClaims:
    """Validate the Authorization Bearer token using Firebase Admin SDK."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        decoded = verify_firebase_token(credentials.credentials)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    uid = decoded.get("uid") or decoded.get("user_id")
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject identifier.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return FirebaseClaims(
        uid=str(uid),
        email=decoded.get("email"),
        name=decoded.get("name"),
    )


def get_current_user(
    claims: FirebaseClaims = Depends(get_current_firebase_claims),
    db: Session = Depends(get_db),
):
    """Resolve the authenticated Firebase user to a persisted PostgreSQL User."""
    from app.modules.safety_session.models import User

    user = db.query(User).filter(User.firebase_uid == claims.uid).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found. Call POST /api/v1/auth/register first.",
        )
    return user


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """Resolve authenticated User if Bearer token is provided, else return None."""
    if credentials is None or not credentials.credentials:
        return None
    claims = get_current_firebase_claims(credentials=credentials)
    return get_current_user(claims=claims, db=db)

"""HerShield FastAPI application entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import get_settings
from app.modules.safety_session.router import router as safety_session_router
from app.shared.firebase import init_firebase_app
from app.modules.voice.router import router as voice_router

settings = get_settings()

app = FastAPI(
    title="HerShield API",
    version="0.1.0",
    description="D1 Safety Session & User Management API for HERShield.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(voice_router)
app.include_router(safety_session_router)


@app.get("/health")
async def health_check() -> dict[str, object]:
    """Health check endpoint reporting service and config readiness."""
    firebase_app = init_firebase_app()
    return {
        "status": "ok",
        "environment": settings.app_env,
        "database_configured": bool(settings.active_database_url),
        "firebase_project_id": settings.firebase_project_id or None,
        "firebase_admin_initialized": firebase_app is not None,
        "firebase_service_account_present": settings.resolved_firebase_credentials_path.exists(),
    }

"""HerShield FastAPI application entry point.

Combines:
- D1: Safety Session & User Management API
- D3: Risk Evaluation Engine, Location Telemetry, and Emergency Alert Module
"""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.api.v1.risk import router as risk_router
from app.api.v1.location import router as location_router
from app.api.v1.alerts import router as alerts_router
from app.modules.safety_session.router import router as safety_session_router
from app.shared.firebase import init_firebase_app
from app.modules.voice.router import router as voice_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("hershield.main")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle."""
    logger.info("Initializing HerShield database schema...")
    init_db()
    init_firebase_app()
    logger.info("HerShield Safety Session, Risk & Alert Services ready.")
    yield
    logger.info("HerShield API shutdown complete.")


app = FastAPI(
    title="HerShield Safety & Alert API",
    description="AI-powered women's safety PWA API: Safety Session, Multi-signal Risk Engine, Location Tracking, and Emergency Alert Dispatch.",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for Next.js PWA
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 Routers
app.include_router(voice_router)
app.include_router(safety_session_router)
app.include_router(risk_router, prefix="/api/v1")
app.include_router(location_router, prefix="/api/v1")
app.include_router(alerts_router, prefix="/api/v1")


@app.get("/health", summary="Health check reporting service and config readiness")
async def health_check() -> dict[str, object]:
    """Health check endpoint reporting service, database, Appwrite, and Bird SMS status."""
    firebase_app = init_firebase_app()
    return {
        "status": "ok",
        "service": "HerShield Safety & Alert API",
        "version": "1.0.0",
        "environment": settings.app_env,
        "database_configured": bool(settings.active_database_url),
        "appwrite_configured": settings.is_appwrite_configured,
        "bird_sms_configured": settings.is_bird_sms_configured,
        "bird_email_configured": settings.is_bird_email_configured,
        "map_provider": "OpenStreetMap",
        "firebase_project_id": settings.firebase_project_id or None,
        "firebase_admin_initialized": firebase_app is not None,
    }

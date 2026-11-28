"""HerShield FastAPI application entry point.

D3: Risk Evaluation Engine, Location Telemetry, and Emergency Alert Module.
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
    logger.info("HerShield Risk & Alert Services ready.")
    yield
    logger.info("HerShield API shutdown complete.")


app = FastAPI(
    title="HerShield Safety & Alert API",
    description="Multi-signal risk evaluation engine, location tracking, and emergency alert dispatch system.",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for Next.js PWA
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 Routers
app.include_router(risk_router, prefix="/api/v1")
app.include_router(location_router, prefix="/api/v1")
app.include_router(alerts_router, prefix="/api/v1")


@app.get("/health", summary="Health check")
async def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {
        "status": "ok",
        "service": "HerShield Risk & Alert Engine",
        "version": "1.0.0",
    }

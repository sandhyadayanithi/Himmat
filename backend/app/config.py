"""Application configuration for HerShield.

Combines D1 safety session & auth settings with D3 risk engine, geolocation telemetry,
and emergency alert settings.
"""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """HerShield unified backend configuration."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application & Environment
    app_env: str = "development"
    app_port: int = 8000
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001"
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
    ]

    # Database
    database_url: str = Field(
        default="postgresql://postgres:postgres@localhost:5432/hershield",
        alias="DATABASE_URL",
    )
    database_url_pooled: str = Field(
        default="",
        alias="DATABASE_URL_POOLED",
    )
    SQLITE_FALLBACK_URL: str = "sqlite:///./hershield_local.db"

    # D3: Risk Engine Thresholds (Configurable)
    # LOW: < 0.40 -> MONITOR
    # MEDIUM: 0.40 - 0.75 -> SAFETY_CHECK
    # HIGH: >= 0.75 -> EMERGENCY_ALERT (subject to temporal confirmation)
    RISK_THRESHOLD_LOW: float = 0.40
    RISK_THRESHOLD_HIGH: float = 0.75
    TEMPORAL_WINDOW_SECONDS: int = 30
    REQUIRED_CONFIRMATION_CHUNKS: int = 2
    SAFETY_CHECK_TIMEOUT_SECONDS: int = 45

    # Graduated Escalation Cooldown
    ALERT_COOLDOWN_SECONDS: int = 120

    # Weights for Risk Engine Components
    WEIGHT_ACOUSTIC: float = 0.45
    WEIGHT_TEXT: float = 0.45
    WEIGHT_TEMPORAL_HISTORY: float = 0.10

    # Firebase Admin SDK & Cloud Messaging (FCM)
    firebase_project_id: str = "hershield-safety-app"
    firebase_credentials_path: str = "firebase-service-account.json"
    FIREBASE_CREDENTIALS_JSON_PATH: str = "./firebase_service_account.json"
    FCM_SERVER_KEY_PLACEHOLDER: str = "YOUR_FCM_SERVER_KEY_HERE"
    FCM_MOCK_MODE: bool = True

    # Firebase Web App Config (for client / PWA)
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_storage_bucket: str = ""
    firebase_messaging_sender_id: str = ""
    firebase_app_id: str = ""
    firebase_measurement_id: str = ""

    # Google Maps API
    GOOGLE_MAPS_API_KEY: str = "YOUR_GOOGLE_MAPS_API_KEY_HERE"

    @property
    def DATABASE_URL(self) -> str:
        return self.database_url

    @property
    def FIREBASE_PROJECT_ID(self) -> str:
        return self.firebase_project_id

    @property
    def active_database_url(self) -> str:
        """Prefer pooled URL in runtime if provided, otherwise direct URL."""
        url = self.database_url_pooled or self.database_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def cors_origins_list(self) -> list[str]:
        origins: list[str] = []
        if isinstance(self.CORS_ORIGINS, list):
            origins.extend(self.CORS_ORIGINS)
        if isinstance(self.cors_origins, list):
            origins.extend(self.cors_origins)
        elif isinstance(self.cors_origins, str):
            origins.extend(o.strip() for o in self.cors_origins.split(",") if o.strip())
        return list(dict.fromkeys(origins))

    @property
    def resolved_firebase_credentials_path(self) -> Path:
        path = Path(self.firebase_credentials_path)
        return path if path.is_absolute() else BACKEND_DIR / path


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

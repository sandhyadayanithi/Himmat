"""Application configuration for HerShield.

Combines D1 safety session & auth settings with D3 risk engine, geolocation telemetry,
and emergency alert settings.
"""

from functools import lru_cache
from pathlib import Path
from typing import List, Optional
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
    RISK_LOW_THRESHOLD: float = 0.40
    RISK_MEDIUM_THRESHOLD: float = 0.40
    RISK_HIGH_THRESHOLD: float = 0.75
    TEMPORAL_WINDOW_SECONDS: int = 30
    REQUIRED_CONFIRMATION_CHUNKS: int = 2
    SAFETY_CHECK_TIMEOUT_SECONDS: int = 45

    # Graduated Escalation Cooldown & Retention Policy
    ALERT_COOLDOWN_SECONDS: int = 120
    LOCATION_RETENTION_DAYS: int = 7

    # Weights for Risk Engine Components
    WEIGHT_ACOUSTIC: float = 0.45
    WEIGHT_TEXT: float = 0.45
    WEIGHT_TEMPORAL_HISTORY: float = 0.10

    # Firebase Admin SDK (for D1 User Auth token verification)
    firebase_project_id: str = "hershield-safety-app"
    firebase_credentials_path: str = "firebase-service-account.json"
    FIREBASE_CREDENTIALS_JSON_PATH: str = "./firebase_service_account.json"

    # Firebase Web App Config (for client / PWA)
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_storage_bucket: str = ""
    firebase_messaging_sender_id: str = ""
    firebase_app_id: str = ""
    firebase_measurement_id: str = ""

    # Appwrite Integration (Push Notifications & Messaging)
    appwrite_endpoint: str = "https://cloud.appwrite.io/v1"
    appwrite_project_id: str = "YOUR_APPWRITE_PROJECT_ID_HERE"
    appwrite_api_key: str = "YOUR_APPWRITE_API_KEY_HERE"
    appwrite_database_id: str = "hershield_db"
    appwrite_push_provider_id: str = "YOUR_APPWRITE_PUSH_PROVIDER_ID_HERE"
    appwrite_messaging_id: str = "YOUR_APPWRITE_MESSAGING_ID_HERE"

    # Bird SMS through Appwrite Messaging
    appwrite_bird_sms_provider_id: str = "YOUR_APPWRITE_BIRD_SMS_PROVIDER_ID_HERE"
    bird_api_key: Optional[str] = None
    bird_sms_originator: str = "HERShield"

    # Optional Bird Email through Appwrite Messaging
    appwrite_bird_email_provider_id: Optional[str] = None

    # OpenStreetMap (OSM) & Tile Configuration
    map_tile_url: str = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    map_attribution: str = "&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors"
    nominatim_base_url: str = "https://nominatim.openstreetmap.org"

    @property
    def APPWRITE_ENDPOINT(self) -> str:
        return self.appwrite_endpoint

    @property
    def APPWRITE_PROJECT_ID(self) -> str:
        return self.appwrite_project_id

    @property
    def APPWRITE_API_KEY(self) -> str:
        return self.appwrite_api_key

    @property
    def APPWRITE_PUSH_PROVIDER_ID(self) -> str:
        return self.appwrite_push_provider_id

    @property
    def APPWRITE_BIRD_SMS_PROVIDER_ID(self) -> str:
        return self.appwrite_bird_sms_provider_id

    @property
    def APPWRITE_BIRD_EMAIL_PROVIDER_ID(self) -> Optional[str]:
        return self.appwrite_bird_email_provider_id

    @property
    def is_appwrite_configured(self) -> bool:
        """Check if Appwrite has valid credentials configured."""
        return (
            bool(self.appwrite_project_id)
            and self.appwrite_project_id != "YOUR_APPWRITE_PROJECT_ID_HERE"
            and "PLACEHOLDER" not in self.appwrite_project_id
            and bool(self.appwrite_api_key)
            and self.appwrite_api_key != "YOUR_APPWRITE_API_KEY_HERE"
        )

    @property
    def is_bird_sms_configured(self) -> bool:
        """Check if Bird SMS provider has valid credentials."""
        return (
            self.is_appwrite_configured
            and bool(self.appwrite_bird_sms_provider_id)
            and self.appwrite_bird_sms_provider_id != "YOUR_APPWRITE_BIRD_SMS_PROVIDER_ID_HERE"
        ) or (bool(self.bird_api_key) and self.bird_api_key != "YOUR_BIRD_API_KEY_HERE")

    @property
    def is_bird_email_configured(self) -> bool:
        """Check if optional Bird Email provider has valid credentials."""
        return (
            self.is_appwrite_configured
            and bool(self.appwrite_bird_email_provider_id)
            and self.appwrite_bird_email_provider_id != "YOUR_APPWRITE_BIRD_EMAIL_PROVIDER_ID_HERE"
        )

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
        for candidate in [
            self.FIREBASE_CREDENTIALS_JSON_PATH,
            self.firebase_credentials_path,
            "firebase_service_account.json",
            "firebase-service-account.json",
        ]:
            if candidate:
                p = Path(candidate)
                resolved = p if p.is_absolute() else BACKEND_DIR / p
                if resolved.exists():
                    return resolved
        return BACKEND_DIR / "firebase_service_account.json"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

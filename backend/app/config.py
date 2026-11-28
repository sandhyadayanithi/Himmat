"""Application settings loaded from backend/.env."""

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """HerShield backend configuration."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_port: int = 8000
    cors_origins: str = "http://localhost:3000"

    database_url: str = ""
    database_url_pooled: str = ""

    firebase_project_id: str = ""
    firebase_credentials_path: str = "firebase-service-account.json"
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_storage_bucket: str = ""
    firebase_messaging_sender_id: str = ""
    firebase_app_id: str = ""
    firebase_measurement_id: str = ""

    @property
    def active_database_url(self) -> str:
        """Prefer pooled URL in runtime if provided, otherwise direct URL."""
        url = self.database_url_pooled or self.database_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_firebase_credentials_path(self) -> Path:
        path = Path(self.firebase_credentials_path)
        return path if path.is_absolute() else BACKEND_DIR / path


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

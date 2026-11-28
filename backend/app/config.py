"""Configuration settings for HerShield Risk, Location, and Emergency Alert module."""

import os
from functools import lru_cache
from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration with sensible safety defaults."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Database
    DATABASE_URL: str = Field(
        default="postgresql://postgres:postgres@localhost:5432/hershield",
        description="Primary PostgreSQL connection string",
    )
    SQLITE_FALLBACK_URL: str = Field(
        default="sqlite:///./hershield_local.db",
        description="Fallback SQLite database for automated tests and standalone mode",
    )

    # Server & Security
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
    ]

    # Risk Engine Thresholds (Configurable)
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

    # Firebase Cloud Messaging
    FIREBASE_PROJECT_ID: str = "hershield-safety-app"
    FIREBASE_CREDENTIALS_JSON_PATH: str = "./firebase_service_account.json"
    FCM_SERVER_KEY_PLACEHOLDER: str = "YOUR_FCM_SERVER_KEY_HERE"
    FCM_MOCK_MODE: bool = True

    # Google Maps API
    GOOGLE_MAPS_API_KEY: str = "YOUR_GOOGLE_MAPS_API_KEY_HERE"


@lru_cache()
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

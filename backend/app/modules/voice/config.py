"""Voice intelligence module configuration."""

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel, Field

# Ensure backend/.env is loaded into os.environ before reading voice settings
_BACKEND_DIR = Path(__file__).resolve().parents[3]
_ENV_FILE = _BACKEND_DIR / ".env"
if _ENV_FILE.exists():
    load_dotenv(_ENV_FILE, override=False)


class VoiceConfig(BaseModel):
    """Voice module configuration settings."""

    stt_provider: str = Field(
        default_factory=lambda: os.getenv("STT_PROVIDER", "mock").lower()
    )
    whisper_model: str = Field(
        default_factory=lambda: os.getenv("WHISPER_MODEL", "base").lower()
    )
    indicbert_model: str = Field(
        default_factory=lambda: os.getenv("INDICBERT_MODEL", "ai4bharat/indic-bert")
    )
    max_audio_size_bytes: int = Field(
        default=10 * 1024 * 1024  # 10 MB limit per chunk
    )
    allowed_mime_types: list[str] = Field(
        default=[
            "audio/webm",
            "audio/wav",
            "audio/x-wav",
            "audio/ogg",
            "audio/mp4",
            "audio/m4a",
            "audio/x-m4a",
            "audio/mpeg",
        ]
    )
    chunk_duration_seconds: int = 5
    supported_languages: dict[str, str] = Field(
        default={
            "en": "English",
            "hi": "Hindi",
            "ta": "Tamil",
            "te": "Telugu",
            "ml": "Malayalam",
            "kn": "Kannada",
        }
    )


voice_config = VoiceConfig()

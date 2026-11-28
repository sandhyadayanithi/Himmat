"""Voice intelligence module configuration."""

import os
from pydantic import BaseModel, Field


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


voice_config = VoiceConfig()

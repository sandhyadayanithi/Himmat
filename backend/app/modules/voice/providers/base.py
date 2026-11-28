"""Base provider interfaces for Speech-To-Text."""

from abc import ABC, abstractmethod
from typing import Optional
from pydantic import BaseModel


class STTResult(BaseModel):
    """Normalized output from Speech-To-Text providers."""

    transcript: str
    detected_language: str = "en"
    duration_seconds: Optional[float] = None
    provider_name: str


class BaseSTTProvider(ABC):
    """Abstract STT provider interface."""

    @abstractmethod
    async def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None
    ) -> STTResult:
        """
        Transcribe audio at audio_path into normalized text.
        """
        pass

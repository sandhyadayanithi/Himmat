"""Mock STT Provider for controlled testing and development."""

from typing import Optional
from app.modules.voice.providers.base import BaseSTTProvider, STTResult


class MockSTTProvider(BaseSTTProvider):
    """
    Mock speech-to-text provider returning controlled transcriptions.
    Used for Phase 1 validation and CI testing without requiring heavy model downloads.
    """

    def __init__(self, default_transcript: str = "Please leave me alone"):
        self.default_transcript = default_transcript

    async def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None
    ) -> STTResult:
        lang = language if language else "en"
        return STTResult(
            transcript=self.default_transcript,
            detected_language=lang,
            duration_seconds=5.0,
            provider_name="mock"
        )

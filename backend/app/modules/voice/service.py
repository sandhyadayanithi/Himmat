"""Voice intelligence service orchestrating STT, validation, and feature analysis."""

from datetime import datetime, timezone
import logging
from typing import Optional
from fastapi import UploadFile

from app.modules.voice.config import voice_config
from app.modules.voice.providers.base import BaseSTTProvider
from app.modules.voice.providers.mock_provider import MockSTTProvider
from app.modules.voice.providers.whisper_provider import WhisperSTTProvider
from app.modules.voice.schemas import (
    VoiceAnalyzeResponse,
    TextAnalysisSchema,
    AcousticAnalysisSchema,
    AcousticFeaturesSchema,
)
from app.modules.voice.utils.audio_validation import (
    validate_session_id,
    validate_and_save_temporary_audio,
    cleanup_temporary_file,
)

logger = logging.getLogger(__name__)


class VoiceService:
    """Service handling audio processing, speech recognition, and analysis."""

    def __init__(self, provider: Optional[BaseSTTProvider] = None):
        self._provider = provider

    def get_provider(self) -> BaseSTTProvider:
        """Resolve configured STT provider dynamically."""
        if self._provider is not None:
            return self._provider

        provider_type = voice_config.stt_provider.lower()
        if provider_type == "whisper":
            return WhisperSTTProvider(voice_config.whisper_model)
        return MockSTTProvider()

    async def process_voice_chunk(
        self,
        audio_file: UploadFile,
        session_id: str,
        language: Optional[str] = None,
        chunk_sequence: Optional[int] = 0,
    ) -> VoiceAnalyzeResponse:
        """
        Validate audio chunk, run STT transcription, and return standardized response.
        Guarantees cleanup of temporary files.
        """
        valid_session_id = validate_session_id(session_id)
        temp_path = None

        try:
            temp_path, _ = await validate_and_save_temporary_audio(audio_file)
            provider = self.get_provider()
            stt_result = await provider.transcribe(temp_path, language=language)

            now_iso = datetime.now(timezone.utc).isoformat()

            # Return Phase 1 response contract
            return VoiceAnalyzeResponse(
                session_id=valid_session_id,
                transcript=stt_result.transcript,
                detected_language=stt_result.detected_language,
                text_distress_score=None,
                acoustic_distress_score=None,
                context_category="unclassified",
                analysis_confidence=None,
                processing_status="transcribed",
                timestamp=now_iso,
                # Default empty schemas for contract extensibility
                text_analysis=TextAnalysisSchema(
                    category="unclassified",
                    distress_score=None,
                    confidence=None,
                    model_status="mock"
                ),
                acoustic_analysis=AcousticAnalysisSchema(
                    features=AcousticFeaturesSchema(),
                    distress_score=None,
                    model_status="features_only"
                ),
            )
        finally:
            cleanup_temporary_file(temp_path)


voice_service = VoiceService()

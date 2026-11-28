"""Whisper STT Provider with lazy loading and multilingual support."""

import logging
from typing import Optional
from app.modules.voice.config import voice_config
from app.modules.voice.providers.base import BaseSTTProvider, STTResult

logger = logging.getLogger(__name__)

# Global cached model instance to prevent re-loading on each request
_whisper_model_instance = None


def get_whisper_model(model_name: Optional[str] = None):
    """Lazy load and cache official Whisper model."""
    global _whisper_model_instance
    if _whisper_model_instance is None:
        import whisper
        target_model = model_name or voice_config.whisper_model
        logger.info(f"Loading OpenAI Whisper model: {target_model}...")
        _whisper_model_instance = whisper.load_model(target_model)
        logger.info("OpenAI Whisper model loaded successfully.")
    return _whisper_model_instance


class WhisperSTTProvider(BaseSTTProvider):
    """Speech recognition provider using official openai-whisper."""

    def __init__(self, model_name: Optional[str] = None):
        self.model_name = model_name or voice_config.whisper_model

    async def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None
    ) -> STTResult:
        try:
            model = get_whisper_model(self.model_name)
            options = {"fp16": False}
            if language:
                options["language"] = language

            result = model.transcribe(audio_path, **options)
            transcript = result.get("text", "").strip()
            detected_lang = result.get("language", language or "en")

            return STTResult(
                transcript=transcript,
                detected_language=detected_lang,
                provider_name=f"whisper-{self.model_name}"
            )
        except Exception as e:
            logger.error(f"Whisper transcription failed: {e}")
            raise RuntimeError(f"Speech-to-text transcription error: {str(e)}")

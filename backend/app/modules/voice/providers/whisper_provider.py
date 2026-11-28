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
            import whisper

            model = get_whisper_model(self.model_name)
            supported_codes = set(voice_config.supported_languages.keys())

            target_lang = language.lower() if language else None
            if not target_lang:
                # Restrict auto-detection strictly to supported languages (en, hi, ta, te, ml, kn)
                audio = whisper.load_audio(audio_path)
                audio = whisper.pad_or_trim(audio)
                mel = whisper.log_mel_spectrogram(audio, n_mels=model.dims.n_mels).to(model.device)
                _, probs = model.detect_language(mel)
                filtered_probs = {code: probs.get(code, 0.0) for code in supported_codes}
                target_lang = max(filtered_probs, key=lambda c: filtered_probs[c])

            result = model.transcribe(audio_path, language=target_lang, fp16=False)
            transcript = result.get("text", "").strip()
            detected_lang = result.get("language", target_lang)

            return STTResult(
                transcript=transcript,
                detected_language=detected_lang,
                provider_name=f"whisper-{self.model_name}"
            )
        except Exception as e:
            logger.error(f"Whisper transcription failed: {e}")
            raise RuntimeError(f"Speech-to-text transcription error: {str(e)}")

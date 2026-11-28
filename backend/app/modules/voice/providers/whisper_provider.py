"""Whisper STT Provider with fast CTranslate2 (faster-whisper) + Silero VAD and openai-whisper fallback."""

import logging
from typing import Optional
from app.modules.voice.config import voice_config
from app.modules.voice.providers.base import BaseSTTProvider, STTResult

logger = logging.getLogger(__name__)

# Global cached model instances to prevent re-loading on each request
_faster_whisper_instance = None
_openai_whisper_instance = None


def get_faster_whisper_model(model_name: Optional[str] = None):
    """Lazy load and cache faster-whisper model (int8 CPU quantized for low latency)."""
    global _faster_whisper_instance
    if _faster_whisper_instance is None:
        from faster_whisper import WhisperModel
        target_model = model_name or voice_config.whisper_model
        logger.info(f"Loading faster-whisper model ({target_model}, int8)...")
        _faster_whisper_instance = WhisperModel(
            target_model,
            device="cpu",
            compute_type="int8",
        )
        logger.info("faster-whisper model loaded successfully.")
    return _faster_whisper_instance


def get_whisper_model(model_name: Optional[str] = None):
    """Lazy load and cache official openai-whisper model (fallback)."""
    global _openai_whisper_instance
    if _openai_whisper_instance is None:
        import whisper
        target_model = model_name or voice_config.whisper_model
        logger.info(f"Loading OpenAI Whisper model: {target_model}...")
        _openai_whisper_instance = whisper.load_model(target_model)
        logger.info("OpenAI Whisper model loaded successfully.")
    return _openai_whisper_instance


class WhisperSTTProvider(BaseSTTProvider):
    """Speech recognition provider using faster-whisper (with openai-whisper fallback)."""

    def __init__(self, model_name: Optional[str] = None):
        self.model_name = model_name or voice_config.whisper_model

    async def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None
    ) -> STTResult:
        supported_codes = set(voice_config.supported_languages.keys())
        target_lang = language.lower() if language else None

        # Prefer faster-whisper + Silero VAD for 4-6x faster CPU inference and hallucination filtering
        try:
            model = get_faster_whisper_model(self.model_name)
            segments, info = model.transcribe(
                audio_path,
                language=target_lang,
                beam_size=2,
                best_of=2,
                temperature=0.0,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 300},
                condition_on_previous_text=False,
                no_speech_threshold=0.6,
            )

            detected_lang = info.language or target_lang or "en"

            # If auto-detected language is outside our 6 supported languages, pick best supported language
            if not target_lang and detected_lang not in supported_codes:
                all_probs = getattr(info, "all_language_probs", None) or []
                supported_probs = [p for p in all_probs if p[0] in supported_codes]
                if supported_probs:
                    best_supported = max(supported_probs, key=lambda x: x[1])[0]
                else:
                    best_supported = "en"

                segments, info = model.transcribe(
                    audio_path,
                    language=best_supported,
                    beam_size=2,
                    best_of=2,
                    temperature=0.0,
                    vad_filter=True,
                    vad_parameters={"min_silence_duration_ms": 300},
                    condition_on_previous_text=False,
                    no_speech_threshold=0.6,
                )
                detected_lang = best_supported

            transcript = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()

            return STTResult(
                transcript=transcript,
                detected_language=detected_lang,
                provider_name=f"faster-whisper-{self.model_name}",
            )
        except ImportError:
            logger.info("faster-whisper not installed; falling back to openai-whisper.")
        except Exception as e:
            logger.warning(f"faster-whisper failed ({e}); falling back to openai-whisper.")

        # Fallback: official openai-whisper
        try:
            import whisper
            model = get_whisper_model(self.model_name)
            if not target_lang:
                audio = whisper.load_audio(audio_path)
                audio = whisper.pad_or_trim(audio)
                mel = whisper.log_mel_spectrogram(audio, n_mels=model.dims.n_mels).to(model.device)
                _, probs = model.detect_language(mel)
                filtered_probs = {code: probs.get(code, 0.0) for code in supported_codes}
                target_lang = max(filtered_probs, key=lambda c: filtered_probs[c])

            result = model.transcribe(
                audio_path,
                language=target_lang,
                fp16=False,
                beam_size=2,
                temperature=0.0,
                condition_on_previous_text=False,
            )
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

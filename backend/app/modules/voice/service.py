"""Voice intelligence service orchestrating STT, NLP contextual classification, and acoustic feature analysis."""

from datetime import datetime, timezone
import logging
from typing import Optional
from fastapi import UploadFile

from app.modules.voice.config import voice_config
from app.modules.voice.providers.base import BaseSTTProvider
from app.modules.voice.providers.mock_provider import MockSTTProvider
from app.modules.voice.providers.whisper_provider import WhisperSTTProvider
from app.modules.voice.nlp.classifier import IndicBERTClassifier
from app.modules.voice.acoustic.feature_extractor import AcousticFeatureExtractor
from app.modules.voice.schemas import (
    VoiceAnalyzeResponse,
    TextAnalysisSchema,
    AcousticAnalysisSchema,
    AcousticFeaturesSchema,
)
from app.modules.voice.utils.audio_validation import (
    validate_language,
    validate_session_id,
    validate_and_save_temporary_audio,
    cleanup_temporary_file,
)

logger = logging.getLogger(__name__)


class VoiceService:
    """Service handling audio processing, speech recognition, and analysis."""

    def __init__(
        self,
        provider: Optional[BaseSTTProvider] = None,
        nlp_classifier: Optional[IndicBERTClassifier] = None,
        acoustic_extractor: Optional[AcousticFeatureExtractor] = None,
    ):
        self._provider = provider
        self.nlp_classifier = nlp_classifier or IndicBERTClassifier()
        self.acoustic_extractor = acoustic_extractor or AcousticFeatureExtractor()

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
        Validate audio chunk, run STT transcription, extract acoustic features,
        classify contextual text, and return standardized unified response.
        Guarantees cleanup of temporary files.
        """
        valid_session_id = validate_session_id(session_id)
        valid_language = validate_language(language)
        temp_path = None
        decoded_wav_path = None

        try:
            temp_path, _ = await validate_and_save_temporary_audio(audio_file)

            # Decode browser container (webm/ogg/m4a) to 16kHz mono WAV once for both Whisper & Librosa
            analysis_path = temp_path
            if temp_path.lower().endswith((".webm", ".ogg", ".m4a", ".mp4")):
                import subprocess
                import tempfile
                import os

                wav_tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".wav")
                decoded_wav_path = wav_tmp.name
                wav_tmp.close()

                res = subprocess.run(
                    [
                        "ffmpeg", "-y", "-i", temp_path,
                        "-vn", "-ar", "16000", "-ac", "1",
                        decoded_wav_path,
                    ],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                if res.returncode == 0 and os.path.exists(decoded_wav_path) and os.path.getsize(decoded_wav_path) > 44:
                    analysis_path = decoded_wav_path

            # 1. Speech-to-Text Transcription
            provider = self.get_provider()
            stt_result = await provider.transcribe(analysis_path, language=valid_language)
            transcript = stt_result.transcript
            detected_language = stt_result.detected_language

            # 2. Contextual NLP Classification (skip heavy model if silent/empty)
            if transcript and transcript.strip():
                text_analysis: TextAnalysisSchema = self.nlp_classifier.classify(transcript)
            else:
                text_analysis = TextAnalysisSchema(
                    category="UNKNOWN",
                    distress_score=None,
                    confidence=0.5,
                    model_status="indicbert_experimental",
                )

            # 3. Acoustic Feature Extraction (librosa)
            features: AcousticFeaturesSchema = self.acoustic_extractor.extract_features(analysis_path)
            acoustic_analysis = AcousticAnalysisSchema(
                features=features,
                distress_score=None,  # No fabricated score without trained acoustic distress weights
                model_status="features_only"
            )

            now_iso = datetime.now(timezone.utc).isoformat()

            # Unified D3 Evidence Response
            return VoiceAnalyzeResponse(
                session_id=valid_session_id,
                transcript=transcript,
                detected_language=detected_language,
                text_distress_score=text_analysis.distress_score,
                acoustic_distress_score=acoustic_analysis.distress_score,
                context_category=text_analysis.category,
                analysis_confidence=text_analysis.confidence,
                processing_status="completed",
                timestamp=now_iso,
                text_analysis=text_analysis,
                acoustic_analysis=acoustic_analysis,
            )
        finally:
            cleanup_temporary_file(temp_path)
            cleanup_temporary_file(decoded_wav_path)


voice_service = VoiceService()

"""Pydantic schemas for D2 Voice Intelligence structured evidence handoff."""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class TranscriptionData(BaseModel):
    status: str = Field(..., description="completed, failed, partial, or skipped")
    transcript: Optional[str] = None
    detected_language: Optional[str] = None
    language_confidence: Optional[float] = None
    stt_provider: Optional[str] = "wispr"
    transcription_confidence: Optional[float] = None


class TextAnalysisData(BaseModel):
    status: str = Field(..., description="completed, failed, partial, or skipped")
    text_distress_score: Optional[float] = Field(None, ge=0.0, le=1.0)
    context_category: Optional[str] = None
    classification_label: Optional[str] = None
    confidence: Optional[float] = Field(None, ge=0.0, le=1.0)
    supporting_phrases: List[str] = Field(default_factory=list)


class AcousticFeatures(BaseModel):
    pitch_mean_hz: Optional[float] = None
    pitch_variability: Optional[float] = None
    energy_mean: Optional[float] = None
    energy_variability: Optional[float] = None
    speech_rate_wpm: Optional[float] = None
    voice_instability: Optional[float] = None
    speech_detected: Optional[bool] = None
    speech_duration_seconds: Optional[float] = None
    pause_frequency: Optional[float] = None


class AcousticAnalysisData(BaseModel):
    status: str = Field(..., description="completed, failed, partial, or skipped")
    acoustic_distress_score: Optional[float] = Field(None, ge=0.0, le=1.0)
    classification_label: Optional[str] = None
    confidence: Optional[float] = Field(None, ge=0.0, le=1.0)
    features: Optional[AcousticFeatures] = None
    supporting_features: List[str] = Field(default_factory=list)


class ProcessingMetadata(BaseModel):
    stt_model: Optional[str] = "wispr"
    nlp_model: Optional[str] = "indicbert"
    acoustic_model: Optional[str] = "baseline_v1"
    processing_time_ms: Optional[int] = None


class EvidenceError(BaseModel):
    component: str
    error_code: str
    message: str


class VoiceEvidencePayload(BaseModel):
    """Voice intelligence evidence chunk contract from D2."""

    contract_version: str = "1.0"
    session_id: str
    chunk_id: Optional[str] = None
    chunk_index: Optional[int] = 0
    timestamp: Optional[str] = None
    audio_duration_seconds: Optional[float] = None

    processing_status: Optional[str] = "completed"

    transcription: Optional[TranscriptionData] = None
    text_analysis: Optional[TextAnalysisData] = None
    acoustic_analysis: Optional[AcousticAnalysisData] = None

    analysis_confidence: Optional[float] = None
    processing_metadata: Optional[ProcessingMetadata] = None
    errors: List[EvidenceError] = Field(default_factory=list)

    model_config = {
        "json_schema_extra": {
            "example": {
                "contract_version": "1.0",
                "session_id": "session_123",
                "chunk_id": "chunk_002",
                "chunk_index": 2,
                "timestamp": "2026-11-28T12:00:10Z",
                "audio_duration_seconds": 9.5,
                "processing_status": "partial",
                "transcription": {
                    "status": "failed",
                    "transcript": None,
                    "detected_language": None,
                    "language_confidence": None,
                    "stt_provider": "wispr",
                    "transcription_confidence": None,
                },
                "text_analysis": {
                    "status": "skipped",
                    "text_distress_score": None,
                    "context_category": "insufficient_text",
                    "classification_label": None,
                    "confidence": None,
                    "supporting_phrases": [],
                },
                "acoustic_analysis": {
                    "status": "completed",
                    "acoustic_distress_score": 0.76,
                    "classification_label": "possible_distress",
                    "confidence": 0.81,
                    "features": {
                        "pitch_mean_hz": 278.5,
                        "pitch_variability": 0.79,
                        "energy_mean": 0.84,
                        "energy_variability": 0.72,
                        "speech_rate_wpm": None,
                        "voice_instability": 0.75,
                        "speech_detected": True,
                        "speech_duration_seconds": 8.1,
                        "pause_frequency": None,
                    },
                    "supporting_features": [
                        "high_pitch_variability",
                        "irregular_energy_pattern",
                    ],
                },
                "analysis_confidence": None,
                "processing_metadata": {
                    "stt_model": "wispr",
                    "nlp_model": "indicbert",
                    "acoustic_model": "baseline_v1",
                    "processing_time_ms": 850,
                },
                "errors": [
                    {
                        "component": "stt",
                        "error_code": "PROVIDER_UNAVAILABLE",
                        "message": "Speech transcription unavailable",
                    },
                    {
                        "component": "nlp",
                        "error_code": "DEPENDENCY_UNAVAILABLE",
                        "message": "NLP skipped because transcription was unavailable",
                    },
                ],
            }
        }
    }

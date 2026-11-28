"""Pydantic schemas for the Voice Intelligence module."""

from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, Field


class AcousticFeaturesSchema(BaseModel):
    """Normalized acoustic feature measurements."""

    mean_pitch: Optional[float] = Field(None, description="Mean fundamental frequency (F0) in Hz")
    pitch_variation: Optional[float] = Field(None, description="Standard deviation of pitch in Hz")
    rms_energy: Optional[float] = Field(None, description="Root mean square energy over active speech")
    energy_variation: Optional[float] = Field(None, description="Standard deviation of RMS energy across frames")
    zero_crossing_rate: Optional[float] = Field(None, description="Mean zero crossing rate over active speech")
    speech_duration: Optional[float] = Field(None, description="Audio duration in seconds")
    speech_activity_ratio: Optional[float] = Field(None, description="Ratio of active speech frames (0.0 to 1.0)")
    spectral_centroid_mean: Optional[float] = Field(None, description="Mean spectral centroid in Hz")


class TextAnalysisSchema(BaseModel):
    """Contextual text classification results."""

    category: str = Field(
        default="unclassified",
        description="Predicted category: NORMAL_CONVERSATION, ASSERTIVE_BOUNDARY, VERBAL_CONFLICT, POSSIBLE_DISTRESS, POSSIBLE_THREAT, UNKNOWN"
    )
    distress_score: Optional[float] = Field(
        None,
        description="Score between 0.0 and 1.0 if trained model weights exist; null otherwise"
    )
    confidence: Optional[float] = Field(
        None,
        description="Confidence of category prediction"
    )
    model_status: str = Field(
        default="mock",
        description="Model status indicator (mock, indicbert_experimental, unavailable)"
    )


class AcousticAnalysisSchema(BaseModel):
    """Acoustic feature analysis results."""

    features: AcousticFeaturesSchema = Field(default_factory=AcousticFeaturesSchema)
    distress_score: Optional[float] = Field(
        None,
        description="Acoustic distress score if trained model exists; null otherwise"
    )
    model_status: str = Field(
        default="features_only",
        description="Acoustic model status (features_only, unavailable)"
    )


class VoiceAnalyzeResponse(BaseModel):
    """Initial and unified response schema for voice analysis."""

    session_id: str
    transcript: str
    detected_language: Optional[str] = "en"
    
    # Phase 1 direct fields for compatibility with Part 3 contract
    text_distress_score: Optional[float] = None
    acoustic_distress_score: Optional[float] = None
    context_category: Optional[str] = "unclassified"
    analysis_confidence: Optional[float] = None
    processing_status: str = "transcribed"
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    # Phase 2 structured evidence fields for D3 contract
    text_analysis: Optional[TextAnalysisSchema] = None
    acoustic_analysis: Optional[AcousticAnalysisSchema] = None

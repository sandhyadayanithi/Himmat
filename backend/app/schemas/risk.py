"""Pydantic schemas for risk evaluation and safety checks."""

from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field
from app.schemas.voice_evidence import VoiceEvidencePayload


class RiskEvaluationRequest(BaseModel):
    """Payload for risk evaluation - accepts full voice evidence or direct composite score."""

    session_id: str
    voice_evidence: Optional[VoiceEvidencePayload] = None
    # Support direct evaluation when mock payload is passed at root
    combined_distress_score: Optional[float] = None
    acoustic_stress_score: Optional[float] = None
    nlp_distress_score: Optional[float] = None


class RiskScoreBreakdown(BaseModel):
    acoustic_component: Optional[float] = None
    text_component: Optional[float] = None
    temporal_history_component: Optional[float] = None
    temporal_confirmation_met: bool = False
    consecutive_high_chunks: int = 0
    signals_detected: List[str] = Field(default_factory=list)


class RiskEvaluationResponse(BaseModel):
    """Agreed contract risk response."""

    session_id: str
    risk_level: str = Field(..., description="LOW, MEDIUM, or HIGH")
    risk_score: float = Field(..., ge=0.0, le=1.0, description="Composite score between 0.0 and 1.0")
    recommended_action: str = Field(..., description="MONITOR, SAFETY_CHECK, or EMERGENCY_ALERT")
    reason_codes: List[str] = Field(default_factory=list, description="Machine-readable evidence reason codes")
    evidence_quality: str = Field(default="FULL", description="FULL, PARTIAL, ACOUSTIC_ONLY, TEXT_ONLY, or LOW_CONFIDENCE")
    decision_timestamp: Optional[str] = Field(None, description="ISO-8601 timestamp of risk evaluation")

    # Optional metadata enrichments
    breakdown: Optional[RiskScoreBreakdown] = None
    escalation_state: Optional[str] = None
    evaluated_at: Optional[str] = None

    model_config = {
        "json_schema_extra": {
            "example": {
                "session_id": "session_123",
                "risk_level": "MEDIUM",
                "risk_score": 0.65,
                "recommended_action": "SAFETY_CHECK",
                "reason_codes": [
                    "ACOUSTIC_DISTRESS_ELEVATED",
                    "MULTIPLE_SIGNAL_SUPPORT"
                ],
                "evidence_quality": "PARTIAL",
                "decision_timestamp": "2026-11-28T12:00:10Z",
            }
        }
    }


class SafetyCheckRespondRequest(BaseModel):
    """Safety check confirmation response submitted by user."""

    session_id: str
    response: str = Field(..., description="SAFE, DURESS, or TIMEOUT")
    pin: Optional[str] = None
    notes: Optional[str] = None


class SafetyCheckRespondResponse(BaseModel):
    session_id: str
    status: str
    action_taken: str
    message: str
    escalated_to_alert: bool = False
    alert_id: Optional[str] = None

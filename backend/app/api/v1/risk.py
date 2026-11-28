"""Risk evaluation and safety check endpoints."""

from typing import Union, Dict, Any, List
from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models.risk import RiskEvaluationLog
from app.schemas.risk import (
    RiskEvaluationRequest,
    RiskEvaluationResponse,
    SafetyCheckRespondRequest,
    SafetyCheckRespondResponse,
)
from app.schemas.voice_evidence import VoiceEvidencePayload
from app.services.risk_engine import risk_engine
from app.services.alert_service import alert_service

router = APIRouter(prefix="/risk", tags=["Risk Engine"])


@router.post(
    "/evaluate",
    response_model=RiskEvaluationResponse,
    summary="Evaluate session risk from structured voice evidence (D2 handoff)",
)
def evaluate_risk(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
) -> RiskEvaluationResponse:
    """Consumes D2's acoustic stress, RMS energy, and IndicBERT distress triggers.

    Returns the contract risk decision:
    {
      "session_id": "session_123",
      "risk_level": "MEDIUM",
      "risk_score": 0.65,
      "recommended_action": "SAFETY_CHECK"
    }
    """
    try:
        # Check if the payload is directly a VoiceEvidencePayload (as sent by D2)
        if "contract_version" in payload or ("transcription" in payload and "acoustic_analysis" in payload):
            evidence = VoiceEvidencePayload(**payload)
            req = RiskEvaluationRequest(session_id=evidence.session_id, voice_evidence=evidence)
        elif "voice_evidence" in payload:
            req = RiskEvaluationRequest(**payload)
        else:
            # Fallback direct score payload (e.g. { "session_id": "...", "combined_distress_score": 0.7 })
            req = RiskEvaluationRequest(**payload)

        decision = risk_engine.evaluate(req, db=db)
        return decision
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to evaluate risk payload: {str(exc)}")


@router.post(
    "/safety-check/respond",
    response_model=SafetyCheckRespondResponse,
    summary="User discreet response to safety check prompt",
)
def respond_safety_check(
    request: SafetyCheckRespondRequest,
    db: Session = Depends(get_db),
) -> SafetyCheckRespondResponse:
    """Graduated response handling:

    - SAFE: User confirms they are safe -> resolves active checks
    - DURESS: Discreet trigger -> silent emergency dispatch
    - TIMEOUT: Non-response alone must not be treated as proof of danger
    """
    return alert_service.handle_safety_check_response(request, db=db)


@router.get(
    "/history/{session_id}",
    summary="Get recent risk evaluations for a session",
)
def get_risk_history(
    session_id: str,
    limit: int = 20,
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Retrieve persisted risk assessments for audit and live graphs."""
    logs = (
        db.query(RiskEvaluationLog)
        .filter(RiskEvaluationLog.session_id == session_id)
        .order_by(desc(RiskEvaluationLog.evaluated_at))
        .limit(limit)
        .all()
    )
    return [log.to_dict() for log in logs]

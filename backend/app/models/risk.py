"""Risk assessment log model."""

from datetime import datetime, timezone
import json
import uuid
from sqlalchemy import Column, String, Float, Integer, DateTime, Text
from app.database import Base


class RiskEvaluationLog(Base):
    """Persisted risk evaluation history from multi-signal engine."""

    __tablename__ = "risk_evaluations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    session_id = Column(String(64), index=True, nullable=False)
    chunk_id = Column(String(64), nullable=True)
    chunk_index = Column(Integer, nullable=True)
    risk_score = Column(Float, nullable=False)
    risk_level = Column(String(16), nullable=False)  # LOW, MEDIUM, HIGH
    recommended_action = Column(String(32), nullable=False)  # MONITOR, SAFETY_CHECK, EMERGENCY_ALERT
    acoustic_score = Column(Float, nullable=True)
    text_score = Column(Float, nullable=True)
    evidence_json = Column(Text, nullable=True)
    evaluated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        evidence = None
        if self.evidence_json:
            try:
                evidence = json.loads(self.evidence_json)
            except Exception:
                evidence = self.evidence_json

        return {
            "id": self.id,
            "session_id": self.session_id,
            "chunk_id": self.chunk_id,
            "chunk_index": self.chunk_index,
            "risk_score": round(self.risk_score, 4),
            "risk_level": self.risk_level,
            "recommended_action": self.recommended_action,
            "acoustic_score": round(self.acoustic_score, 4) if self.acoustic_score is not None else None,
            "text_score": round(self.text_score, 4) if self.text_score is not None else None,
            "evidence": evidence,
            "evaluated_at": self.evaluated_at.isoformat() if self.evaluated_at else None,
        }

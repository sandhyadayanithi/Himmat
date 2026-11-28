"""Multi-signal risk evaluation engine for HERShield.

Consumes structured voice evidence from D2 (IndicBERT NLP triggers, acoustic stress,
RMS energy, screaming/crying detection) and temporal session history to determine
composite risk level and graduated escalation action.
"""

from collections import defaultdict
from datetime import datetime, timezone, timedelta
import logging
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.risk import RiskEvaluationLog
from app.schemas.voice_evidence import VoiceEvidencePayload
from app.schemas.risk import (
    RiskEvaluationResponse,
    RiskScoreBreakdown,
    RiskEvaluationRequest,
)

logger = logging.getLogger("hershield.risk_engine")
settings = get_settings()


class ChunkRecord:
    """Historical representation of an evaluated chunk for temporal confirmation."""

    def __init__(self, chunk_id: Optional[str], score: float, timestamp: datetime):
        self.chunk_id = chunk_id
        self.score = score
        self.timestamp = timestamp


class RiskEngine:
    """Multi-signal evaluation engine with graduated escalation and temporal confirmation."""

    def __init__(self):
        self.threshold_low = settings.RISK_THRESHOLD_LOW  # 0.40
        self.threshold_high = settings.RISK_THRESHOLD_HIGH  # 0.75
        self.temporal_window = timedelta(seconds=settings.TEMPORAL_WINDOW_SECONDS)  # 30s
        self.required_confirmations = settings.REQUIRED_CONFIRMATION_CHUNKS  # 2
        # In-memory session chunk history buffer: session_id -> list of ChunkRecord
        self._session_history: Dict[str, List[ChunkRecord]] = defaultdict(list)
        # Missed safety check counters: session_id -> int
        self._missed_safety_checks: Dict[str, int] = defaultdict(int)

    def _cleanup_old_chunks(self, session_id: str, current_time: datetime):
        """Prune chunks older than temporal window."""
        cutoff = current_time - self.temporal_window
        self._session_history[session_id] = [
            chunk for chunk in self._session_history[session_id]
            if chunk.timestamp >= cutoff
        ]

    def _extract_acoustic_score(
        self, evidence: Optional[VoiceEvidencePayload]
    ) -> Tuple[Optional[float], List[str]]:
        """Extract and adjust acoustic distress score and detected acoustic distress features."""
        signals: List[str] = []
        if not evidence or not evidence.acoustic_analysis:
            return None, signals

        acoustic = evidence.acoustic_analysis
        if acoustic.status not in ("completed", "partial"):
            return None, signals

        raw_score = acoustic.acoustic_distress_score or 0.0

        # Inspect acoustic features for extreme distress indicators (screaming, crying, high pitch)
        features = acoustic.features
        if features:
            if features.pitch_variability and features.pitch_variability > 0.75:
                signals.append("high_pitch_variability")
            if features.energy_mean and features.energy_mean > 0.80:
                signals.append("high_rms_energy_screaming")
            if features.energy_variability and features.energy_variability > 0.70:
                signals.append("irregular_energy_bursts")
            if features.voice_instability and features.voice_instability > 0.70:
                signals.append("voice_tremor_crying")

        if acoustic.supporting_features:
            for feat in acoustic.supporting_features:
                if feat not in signals:
                    signals.append(feat)

        # Boost slightly if multiple acoustic distress indicators co-occur
        boost = min(len(signals) * 0.02, 0.08)
        adjusted_score = min(max(raw_score + boost, 0.0), 1.0)
        return adjusted_score, signals

    def _extract_text_score(
        self, evidence: Optional[VoiceEvidencePayload]
    ) -> Tuple[Optional[float], List[str]]:
        """Extract and calibrate NLP text distress score and detected triggers."""
        signals: List[str] = []
        if not evidence or not evidence.text_analysis:
            return None, signals

        text_analysis = evidence.text_analysis
        if text_analysis.status not in ("completed", "partial"):
            return None, signals

        raw_score = text_analysis.text_distress_score
        if raw_score is None:
            return None, signals

        if text_analysis.context_category and text_analysis.context_category not in (
            "neutral", "casual_conversation", "insufficient_text"
        ):
            signals.append(f"context_{text_analysis.context_category}")

        if text_analysis.supporting_phrases:
            for phrase in text_analysis.supporting_phrases:
                signals.append(f"phrase:'{phrase}'")

        return raw_score, signals

    def evaluate(
        self,
        request: RiskEvaluationRequest,
        db: Optional[Session] = None,
    ) -> RiskEvaluationResponse:
        """Evaluate multi-signal evidence, determine risk level and recommended action."""
        session_id = request.session_id
        now = datetime.now(timezone.utc)
        self._cleanup_old_chunks(session_id, now)

        evidence = request.voice_evidence
        acoustic_score, acoustic_signals = self._extract_acoustic_score(evidence)
        text_score, text_signals = self._extract_text_score(evidence)

        # Allow fallback to explicit root scores if passed directly (for testing/mocking)
        if acoustic_score is None and request.acoustic_stress_score is not None:
            acoustic_score = request.acoustic_stress_score
            acoustic_signals.append("direct_acoustic_input")

        if text_score is None and request.nlp_distress_score is not None:
            text_score = request.nlp_distress_score
            text_signals.append("direct_nlp_input")

        if acoustic_score is None and text_score is None and request.combined_distress_score is not None:
            acoustic_score = request.combined_distress_score
            text_score = request.combined_distress_score

        all_signals = acoustic_signals + text_signals

        # Compute historical prior from recent chunks in temporal window
        recent_chunks = self._session_history[session_id]
        has_history = len(recent_chunks) > 0
        historical_avg = (
            sum(c.score for c in recent_chunks) / len(recent_chunks)
            if has_history
            else 0.0
        )

        # Adaptive Multi-Signal Composite Calculation
        if acoustic_score is not None and text_score is not None:
            if has_history:
                composite_score = (
                    (acoustic_score * settings.WEIGHT_ACOUSTIC)
                    + (text_score * settings.WEIGHT_TEXT)
                    + (historical_avg * settings.WEIGHT_TEMPORAL_HISTORY)
                )
            else:
                # First chunk in window: normalize evenly across acoustic and text signals
                composite_score = (acoustic_score * 0.5) + (text_score * 0.5)
        elif acoustic_score is not None:
            # NLP missing or failed (e.g. Wispr STT unavailable) -> rely on acoustic features + temporal prior
            if has_history:
                composite_score = (acoustic_score * 0.85) + (historical_avg * 0.15)
            else:
                composite_score = acoustic_score
        elif text_score is not None:
            # Acoustic missing -> rely on NLP text triggers + temporal prior
            if has_history:
                composite_score = (text_score * 0.85) + (historical_avg * 0.15)
            else:
                composite_score = text_score
        else:
            # No valid signal provided -> baseline minimal risk
            composite_score = 0.05

        composite_score = round(min(max(composite_score, 0.0), 1.0), 4)

        # Duplicate chunk prevention: avoid re-accumulating duplicate chunks in temporal history
        chunk_id = evidence.chunk_id if evidence else None
        is_duplicate = False
        if chunk_id and any(c.chunk_id == chunk_id for c in self._session_history[session_id]):
            is_duplicate = True
            logger.info(
                "Duplicate chunk '%s' detected for session %s. Skipping re-accumulation.",
                chunk_id,
                session_id,
            )

        if not is_duplicate:
            self._session_history[session_id].append(
                ChunkRecord(chunk_id=chunk_id, score=composite_score, timestamp=now)
            )

        # Temporal Confirmation Logic
        consecutive_high_chunks = 0
        for chunk in reversed(self._session_history[session_id]):
            if chunk.score >= self.threshold_high:
                consecutive_high_chunks += 1
            else:
                break

        temporal_confirmation_met = consecutive_high_chunks >= self.required_confirmations

        # Check for immediate critical override (e.g. extremely high screaming/distress >= 0.92)
        critical_override = composite_score >= 0.92 and ("high_rms_energy_screaming" in all_signals or "voice_tremor_crying" in all_signals)

        # Determine Risk Level and Recommended Action
        if composite_score < self.threshold_low:
            risk_level = "LOW"
            recommended_action = "MONITOR"
            escalation_state = "NORMAL"
        elif composite_score < self.threshold_high:
            risk_level = "MEDIUM"
            recommended_action = "SAFETY_CHECK"
            escalation_state = "SAFETY_CONFIRMATION_REQUESTED"
        else:
            # Score is high (>= 0.75)
            risk_level = "HIGH"
            if temporal_confirmation_met or critical_override:
                recommended_action = "EMERGENCY_ALERT"
                escalation_state = "EMERGENCY_ESCALATION"
            else:
                # Graduated escalation: First high chunk requires temporal confirmation
                recommended_action = "SAFETY_CHECK"
                escalation_state = "TEMPORAL_CONFIRMATION_PENDING"

        # Derive machine-readable reason codes
        reason_codes: List[str] = []
        if composite_score < self.threshold_low:
            reason_codes.append("BASELINE_AMBIENT")
        if acoustic_score is not None and acoustic_score >= 0.65:
            reason_codes.append("ACOUSTIC_DISTRESS_ELEVATED")
        if text_score is not None and text_score >= 0.60:
            reason_codes.append("TEXT_DISTRESS_DETECTED")
        if acoustic_score is not None and text_score is not None and acoustic_score >= 0.50 and text_score >= 0.50:
            reason_codes.append("MULTIPLE_SIGNAL_SUPPORT")
        if "high_rms_energy_screaming" in all_signals:
            reason_codes.append("HIGH_RMS_SCREAMING")
        if "voice_tremor_crying" in all_signals:
            reason_codes.append("VOICE_TREMOR_CRYING")
        if "high_pitch_variability" in all_signals:
            reason_codes.append("HIGH_PITCH_VARIABILITY")
        if critical_override:
            reason_codes.append("CRITICAL_OVERRIDE")
        if temporal_confirmation_met:
            reason_codes.append("TEMPORAL_CONFIRMATION_MET")
        elif consecutive_high_chunks == 1 and composite_score >= self.threshold_high:
            reason_codes.append("TEMPORAL_CONFIRMATION_PENDING")
        if is_duplicate:
            reason_codes.append("DUPLICATE_CHUNK_SUPPRESSED")

        # Determine evidence quality indicator
        if evidence:
            stt_failed = bool(evidence.transcription and evidence.transcription.status == "failed")
            nlp_skipped = bool(evidence.text_analysis and evidence.text_analysis.status == "skipped")
            acoustic_ok = bool(evidence.acoustic_analysis and evidence.acoustic_analysis.status in ("completed", "partial"))
            if acoustic_ok and (stt_failed or nlp_skipped):
                evidence_quality = "ACOUSTIC_ONLY"
            elif evidence.processing_status == "partial" or (evidence.analysis_confidence and evidence.analysis_confidence < 0.70):
                evidence_quality = "PARTIAL"
            elif acoustic_ok and evidence.text_analysis and evidence.text_analysis.status == "completed":
                evidence_quality = "FULL"
            else:
                evidence_quality = "PARTIAL"
        elif acoustic_score is not None and text_score is not None:
            evidence_quality = "FULL"
        elif acoustic_score is not None:
            evidence_quality = "ACOUSTIC_ONLY"
        elif text_score is not None:
            evidence_quality = "TEXT_ONLY"
        else:
            evidence_quality = "UNKNOWN"

        breakdown = RiskScoreBreakdown(
            acoustic_component=acoustic_score,
            text_component=text_score,
            temporal_history_component=round(historical_avg, 4),
            temporal_confirmation_met=temporal_confirmation_met,
            consecutive_high_chunks=consecutive_high_chunks,
            signals_detected=all_signals,
        )

        # Persist evaluation log in database if DB session provided
        if db is not None:
            try:
                import json
                evidence_dict = evidence.model_dump() if evidence else None
                log_entry = RiskEvaluationLog(
                    session_id=session_id,
                    chunk_id=chunk_id,
                    chunk_index=evidence.chunk_index if evidence else None,
                    risk_score=composite_score,
                    risk_level=risk_level,
                    recommended_action=recommended_action,
                    acoustic_score=acoustic_score,
                    text_score=text_score,
                    evidence_json=json.dumps(evidence_dict) if evidence_dict else None,
                    evaluated_at=now,
                )
                db.add(log_entry)
                db.commit()
            except Exception as exc:
                logger.error("Failed to persist RiskEvaluationLog: %s", exc)
                db.rollback()

        return RiskEvaluationResponse(
            session_id=session_id,
            risk_level=risk_level,
            risk_score=composite_score,
            recommended_action=recommended_action,
            reason_codes=reason_codes,
            evidence_quality=evidence_quality,
            decision_timestamp=now.isoformat(),
            breakdown=breakdown,
            escalation_state=escalation_state,
            evaluated_at=now.isoformat(),
        )

    def register_missed_safety_check(self, session_id: str) -> Dict[str, Any]:
        """Policy: Non-response alone must not be treated as proof of danger.

        Graduated policy:
        - 1st missed check: Record missed check, increase monitoring frequency.
        - 2nd missed check: Notify primary contact with soft alert ('user missed check-in').
        - Only escalate to EMERGENCY_ALERT if accompanied by high acoustic/location anomalies.
        """
        self._missed_safety_checks[session_id] += 1
        count = self._missed_safety_checks[session_id]
        logger.info(
            "Session %s missed safety check count: %d. Applying non-response policy.",
            session_id,
            count,
        )

        if count == 1:
            return {
                "session_id": session_id,
                "status": "CHECK_MISSED_LEVEL_1",
                "action": "ELEVATE_SAMPLING_RATE",
                "dispatch_emergency": False,
                "message": "First safety check missed. Elevated monitoring active.",
            }
        elif count == 2:
            return {
                "session_id": session_id,
                "status": "CHECK_MISSED_LEVEL_2",
                "action": "NOTIFY_CONTACTS_INFORMATIONAL",
                "dispatch_emergency": False,
                "message": "Second safety check missed. Soft notification sent to primary contact.",
            }
        else:
            return {
                "session_id": session_id,
                "status": "CHECK_MISSED_LEVEL_3",
                "action": "ESCALATION_PENDING_CONFIRMATION",
                "dispatch_emergency": False,
                "message": "Multiple safety checks missed without direct danger proof.",
            }

    def clear_session(self, session_id: str):
        """Reset session history when session ends or user confirms safety."""
        if session_id in self._session_history:
            del self._session_history[session_id]
        if session_id in self._missed_safety_checks:
            del self._missed_safety_checks[session_id]


risk_engine = RiskEngine()

"""Unit tests for the multi-signal risk engine, temporal confirmation, and policies."""

import pytest
from app.services.risk_engine import RiskEngine
from app.schemas.risk import RiskEvaluationRequest
from app.schemas.voice_evidence import VoiceEvidencePayload


@pytest.fixture
def fresh_engine():
    """Return a fresh instance of RiskEngine."""
    return RiskEngine()


def test_d2_contract_evidence_evaluation(fresh_engine):
    """Test using the exact sample handoff provided by D2 in user specification."""
    d2_payload = {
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

    evidence = VoiceEvidencePayload(**d2_payload)
    req = RiskEvaluationRequest(session_id="session_123", voice_evidence=evidence)
    response = fresh_engine.evaluate(req)

    assert response.session_id == "session_123"
    assert response.risk_level in ("MEDIUM", "HIGH")
    assert 0.40 <= response.risk_score <= 1.0
    # First high chunk requires temporal confirmation or triggers safety check
    assert response.recommended_action in ("SAFETY_CHECK", "EMERGENCY_ALERT")


def test_low_risk_monitoring(fresh_engine):
    """Low distress evidence results in LOW risk and MONITOR recommended action."""
    req = RiskEvaluationRequest(
        session_id="session_low",
        acoustic_stress_score=0.15,
        nlp_distress_score=0.10,
    )
    resp = fresh_engine.evaluate(req)
    assert resp.risk_level == "LOW"
    assert resp.risk_score < 0.40
    assert resp.recommended_action == "MONITOR"


def test_temporal_confirmation_prevents_false_alarm(fresh_engine):
    """An isolated high spike does not trigger immediate EMERGENCY_ALERT without confirmation."""
    req1 = RiskEvaluationRequest(
        session_id="session_spike",
        acoustic_stress_score=0.78,
        nlp_distress_score=0.76,
    )
    resp1 = fresh_engine.evaluate(req1)
    # First chunk is high, but temporal confirmation requires 2 consecutive chunks
    assert resp1.risk_level == "HIGH"
    assert resp1.recommended_action == "SAFETY_CHECK"
    assert resp1.breakdown.temporal_confirmation_met is False

    # Second consecutive high chunk confirms distress
    req2 = RiskEvaluationRequest(
        session_id="session_spike",
        acoustic_stress_score=0.82,
        nlp_distress_score=0.80,
    )
    resp2 = fresh_engine.evaluate(req2)
    assert resp2.risk_level == "HIGH"
    assert resp2.recommended_action == "EMERGENCY_ALERT"
    assert resp2.breakdown.temporal_confirmation_met is True


def test_non_response_policy(fresh_engine):
    """Non-response alone must not be treated as proof of danger."""
    policy1 = fresh_engine.register_missed_safety_check("session_test")
    assert policy1["dispatch_emergency"] is False
    assert policy1["status"] == "CHECK_MISSED_LEVEL_1"

    policy2 = fresh_engine.register_missed_safety_check("session_test")
    assert policy2["dispatch_emergency"] is False
    assert policy2["action"] == "NOTIFY_CONTACTS_INFORMATIONAL"


def test_duplicate_chunk_prevention(fresh_engine):
    """Submitting the same chunk ID repeatedly does not escalate consecutive chunk counts."""
    d2_payload = {
        "contract_version": "1.0",
        "session_id": "session_dup_test",
        "chunk_id": "chunk_dup_001",
        "chunk_index": 1,
        "processing_status": "partial",
        "acoustic_analysis": {
            "status": "completed",
            "acoustic_distress_score": 0.80,
            "classification_label": "distress",
        },
    }
    evidence = VoiceEvidencePayload(**d2_payload)
    req = RiskEvaluationRequest(session_id="session_dup_test", voice_evidence=evidence)

    # First evaluation
    res1 = fresh_engine.evaluate(req)
    assert res1.risk_level == "HIGH"
    assert res1.breakdown.consecutive_high_chunks == 1
    assert "DUPLICATE_CHUNK_SUPPRESSED" not in res1.reason_codes

    # Duplicate evaluation of identical chunk
    res2 = fresh_engine.evaluate(req)
    assert res2.breakdown.consecutive_high_chunks == 1
    assert "DUPLICATE_CHUNK_SUPPRESSED" in res2.reason_codes


def test_acoustic_only_evidence_quality(fresh_engine):
    """When STT is failed and text is skipped, evidence_quality is marked ACOUSTIC_ONLY."""
    d2_payload = {
        "contract_version": "1.0",
        "session_id": "session_acoustic_only",
        "chunk_id": "chunk_ac_001",
        "processing_status": "partial",
        "transcription": {"status": "failed"},
        "text_analysis": {"status": "skipped"},
        "acoustic_analysis": {
            "status": "completed",
            "acoustic_distress_score": 0.70,
            "classification_label": "distress",
            "confidence": 0.85,
        },
    }
    evidence = VoiceEvidencePayload(**d2_payload)
    req = RiskEvaluationRequest(session_id="session_acoustic_only", voice_evidence=evidence)
    res = fresh_engine.evaluate(req)

    assert res.evidence_quality == "ACOUSTIC_ONLY"
    assert "ACOUSTIC_DISTRESS_ELEVATED" in res.reason_codes
    assert res.decision_timestamp is not None


def test_multiple_signal_support_reason_code(fresh_engine):
    """When both acoustic and text distress signals co-occur, MULTIPLE_SIGNAL_SUPPORT is returned."""
    req = RiskEvaluationRequest(
        session_id="session_multi_sig",
        acoustic_stress_score=0.72,
        nlp_distress_score=0.68,
    )
    res = fresh_engine.evaluate(req)
    assert "MULTIPLE_SIGNAL_SUPPORT" in res.reason_codes
    assert res.risk_level in ("MEDIUM", "HIGH")
    assert res.evidence_quality == "FULL"


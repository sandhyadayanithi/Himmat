"""Contract validation tests against shared schema specifications."""

import pytest


def test_risk_evaluate_contract_shape(client):
    """Verify POST /api/v1/risk/evaluate returns required contract keys."""
    payload = {
        "contract_version": "1.0",
        "session_id": "session_contract_test",
        "acoustic_analysis": {
            "status": "completed",
            "acoustic_distress_score": 0.65,
            "classification_label": "distress",
            "confidence": 0.85,
        },
    }
    response = client.post("/api/v1/risk/evaluate", json=payload)
    assert response.status_code == 200
    data = response.json()

    # Exact required keys from contract specification
    assert "session_id" in data
    assert "risk_level" in data
    assert "risk_score" in data
    assert "recommended_action" in data

    assert data["session_id"] == "session_contract_test"
    assert data["risk_level"] in ("LOW", "MEDIUM", "HIGH")
    assert 0.0 <= data["risk_score"] <= 1.0
    assert data["recommended_action"] in ("MONITOR", "SAFETY_CHECK", "EMERGENCY_ALERT")


def test_alert_contract_shape(client):
    """Verify POST /api/v1/alerts and GET /api/v1/alerts match alert.schema.json."""
    payload = {
        "session_id": "session_contract_alert",
        "severity": "HIGH",
        "trigger_source": "MANUAL_SOS",
    }
    response = client.post("/api/v1/alerts", json=payload)
    assert response.status_code == 200
    data = response.json()

    # Required keys from alert.schema.json: alert_id, session_id, severity
    assert "alert_id" in data
    assert "session_id" in data
    assert "severity" in data

    assert data["session_id"] == "session_contract_alert"
    assert data["severity"] == "HIGH"

    # GET /api/v1/alerts
    get_resp = client.get("/api/v1/alerts?session_id=session_contract_alert")
    assert get_resp.status_code == 200
    get_data = get_resp.json()
    assert "total" in get_data
    assert "alerts" in get_data
    assert len(get_data["alerts"]) >= 1
    assert "alert_id" in get_data["alerts"][0]
    assert "session_id" in get_data["alerts"][0]
    assert "severity" in get_data["alerts"][0]

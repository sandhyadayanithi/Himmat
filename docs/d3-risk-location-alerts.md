# HERShield D3: Risk, Location, and Emergency Alert Module

## Architecture & Integration Overview

The **D3 Module** implements the core decision, geospatial telemetry, and emergency notification system for **HERShield**, an AI-powered women's safety Progressive Web Application.

---

## 1. Technical Stack & Dependencies

- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** FastAPI, Python 3.13, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL (with transparent SQLite fallback for testing and offline development)
- **Notifications:** Firebase Cloud Messaging (FCM) HTTP v1 with mock fallback
- **Location:** Browser Geolocation API & Google Maps JavaScript API (with interactive vector radar fallback)

---

## 2. API Contracts & Schemas

### `POST /api/v1/risk/evaluate`
Consumes structured voice evidence from D2 (`contracts/risk.schema.json`) including IndicBERT NLP triggers and acoustic analysis.

**Sample Request Body (from D2):**
```json
{
  "contract_version": "1.0",
  "session_id": "session_123",
  "chunk_id": "chunk_002",
  "chunk_index": 2,
  "timestamp": "2026-11-28T12:00:10Z",
  "audio_duration_seconds": 9.5,
  "processing_status": "partial",
  "transcription": {
    "status": "failed",
    "transcript": null,
    "stt_provider": "wispr"
  },
  "text_analysis": {
    "status": "skipped",
    "context_category": "insufficient_text"
  },
  "acoustic_analysis": {
    "status": "completed",
    "acoustic_distress_score": 0.76,
    "classification_label": "possible_distress",
    "features": {
      "pitch_mean_hz": 278.5,
      "pitch_variability": 0.79,
      "energy_mean": 0.84,
      "energy_variability": 0.72,
      "voice_instability": 0.75,
      "speech_detected": true
    },
    "supporting_features": ["high_pitch_variability", "irregular_energy_pattern"]
  }
}
```

**Agreed Risk Response:**
```json
{
  "session_id": "session_123",
  "risk_level": "MEDIUM",
  "risk_score": 0.65,
  "recommended_action": "SAFETY_CHECK"
}
```

---

### `POST /api/v1/location`
Receives live telemetry from Browser Geolocation API.

**Request:**
```json
{
  "session_id": "session_123",
  "latitude": 28.6139,
  "longitude": 77.2090,
  "accuracy": 12.5,
  "altitude": 216.0,
  "speed": 1.2,
  "heading": 90.0,
  "battery_level": 0.85
}
```

---

### `POST /api/v1/alerts`
Dispatches emergency notifications to trusted contacts. Guarantees idempotency via `Idempotency-Key` header or request body.

**Response (`contracts/alert.schema.json` compliant):**
```json
{
  "alert_id": "alert_f81d4fae7dec",
  "session_id": "session_123",
  "severity": "HIGH",
  "status": "DISPATCHED",
  "trigger_source": "MANUAL_SOS",
  "latitude": 28.6139,
  "longitude": 77.2090,
  "notifications": [
    {
      "contact_id": "mock_contact_1",
      "contact_name": "Priya Sharma",
      "contact_target": "+91 98765 43210",
      "channel": "FCM",
      "status": "DELIVERED"
    }
  ]
}
```

---

## 3. Key Policies & Safety Safeguards

### Graduated Escalation & False Alarm Mitigation
- **Temporal Confirmation:** Isolated loud spikes (e.g. dropped phone, slamming door) do not trigger direct emergency dispatches. The engine requires consecutive distress chunks ($\ge 2$) or critical extreme screams ($\ge 0.92$) before escalating to `EMERGENCY_ALERT`.
- **Discreet Safety Check:** Medium threat triggers a quiet check-in with a 45-second countdown and subtle PIN/1-tap dismissal.
- **Non-Response Policy:** **Non-response alone is never treated as proof of danger.** When a check times out, the system registers a missed check-in, elevates monitoring frequency, and informs primary contacts without triggering police false alarms.
- **Silent Duress Protocol:** If a user enters duress code `9999` or taps the silent duress trigger, emergency dispatch is triggered immediately and secretly without alerting aggressors.
- **Deduplication & Cooldown:** Cooldown window (120s) and idempotency keys ensure emergency contacts are never spammed by duplicate notifications.

---

## 4. Running Backend & Tests

```bash
# Activate virtual environment
cd backend
.\venv\Scripts\Activate.ps1

# Run tests
$env:PYTHONPATH="."
pytest tests -v

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

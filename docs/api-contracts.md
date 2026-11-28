# HERShield API Contracts Reference

Shared JSON schemas live in [`contracts/`](../contracts/):
- `session.schema.json`
- `voice.schema.json`
- `risk.schema.json`
- `alert.schema.json`

---

## D1: Safety Session & User Management (`/api/v1`)

All endpoints (except `/health`) support a Firebase ID token in the `Authorization` header:
`Authorization: Bearer <firebase-id-token>`

### 1. Register / Sync User
- **`POST /api/v1/auth/register`**
  - **Request**: `{ "full_name": "Maya Lin", "email": "maya@hershield.app", "phone": "+1 555-111-2222" }`
  - **Response (`201 Created`)**: `UserResponse`

### 2. User Profile
- **`GET /api/v1/users/me`** — Authenticated user's `UserResponse`.
- **`PATCH /api/v1/users/me`** — Updates `full_name` and/or `phone`.

### 3. Emergency Contacts
- **`POST /api/v1/contacts`** — Creates emergency contact.
- **`GET /api/v1/contacts`** — Lists all contacts owned by user.
- **`PATCH /api/v1/contacts/{contact_id}`** — Updates a contact.
- **`DELETE /api/v1/contacts/{contact_id}`** — Deletes a contact.

### 4. Safety Sessions
- **`POST /api/v1/sessions`** — Creates safety session (`activate_immediately?: boolean`).
- **`GET /api/v1/sessions`** — Lists user's recent safety sessions.
- **`PATCH /api/v1/sessions/{session_id}`** — Transitions status (`active` | `stopped`).

---

## D3: Risk Evaluation Engine (`/api/v1/risk`)

### 1. Evaluate Session Risk
- **`POST /api/v1/risk/evaluate`**
  - Consumes structured voice evidence from D2 (`contracts/risk.schema.json`).
  - Supports full payloads or acoustic-only evidence when STT fails or NLP is skipped.
  - **Request Body (from D2):**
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
        "confidence": 0.81,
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
  - **Response (`contracts/risk.schema.json` compliant):**
    ```json
    {
      "session_id": "session_123",
      "risk_level": "MEDIUM",
      "risk_score": 0.65,
      "recommended_action": "SAFETY_CHECK",
      "reason_codes": [
        "ACOUSTIC_DISTRESS_ELEVATED",
        "TEMPORAL_CONFIRMATION_PENDING"
      ],
      "evidence_quality": "ACOUSTIC_ONLY",
      "decision_timestamp": "2026-11-28T12:00:10.850000Z"
    }
    ```

### 2. Respond to Discreet Safety Check
- **`POST /api/v1/risk/safety-check/respond`**
  - Handles user interaction with discreet check-in modal.
  - **Request Body:**
    ```json
    {
      "session_id": "session_123",
      "response": "SAFE",
      "pin": "1234",
      "notes": "User confirmed safe"
    }
    ```
  - `response`: `"SAFE"` (dismisses check), `"DURESS"` (triggers silent emergency dispatch with PIN 9999), or `"TIMEOUT"` (graduated non-response policy without assuming danger).
  - **Response:**
    ```json
    {
      "session_id": "session_123",
      "status": "RESOLVED",
      "action_taken": "SAFETY_CONFIRMED",
      "message": "User confirmed safe. Safety check resolved.",
      "escalated_to_alert": false,
      "alert_id": null
    }
    ```

### 3. Risk Evaluation History
- **`GET /api/v1/risk/history/{session_id}`**
  - **Query Params:** `limit: int = 20`
  - Returns list of persisted `RiskEvaluationLog` entries for temporal graphing and auditing.

---

## D3: Geolocation Telemetry (`/api/v1/location`)

### 1. Record Live GPS Coordinates
- **`POST /api/v1/location`**
  - Accepts Browser Geolocation API coordinates with explicit user consent.
  - **Request Body:**
    ```json
    {
      "session_id": "session_123",
      "latitude": 28.6139,
      "longitude": 77.2090,
      "accuracy": 12.5,
      "altitude": 216.0,
      "speed": 1.2,
      "heading": 90.0,
      "battery_level": 0.85,
      "user_id": "mock_user_123"
    }
    ```
  - **Response:** `LocationResponse`

### 2. Fetch Latest Position
- **`GET /api/v1/location/latest/{session_id}`**
  - Returns most recent GPS fix for map centering.

### 3. Fetch GPS Trail Breadcrumbs
- **`GET /api/v1/location/trail/{session_id}`**
  - **Query Params:** `limit: int = 50`
  - Returns array of chronological GPS points for OpenStreetMap Polyline breadcrumb trail rendering.

---

## D3: Emergency Alerts & Notifications (`/api/v1/alerts`)

### 1. Trigger Emergency Alert
- **`POST /api/v1/alerts`**
  - Dispatches emergency notifications over configured channels (Appwrite Push, Bird SMS, optional Bird Email).
  - Enforces idempotency via `Idempotency-Key` HTTP header and body parameter.
  - Enforces 120s cooldown window to prevent flooding contacts.
  - **Request Body:**
    ```json
    {
      "session_id": "session_123",
      "severity": "HIGH",
      "trigger_source": "MANUAL_SOS",
      "latitude": 28.6139,
      "longitude": 77.2090,
      "idempotency_key": "sos_sess_123_1732800000",
      "notes": "Manual distress trigger from safety dashboard"
    }
    ```
  - **Response (`contracts/alert.schema.json` compliant):**
    ```json
    {
      "alert_id": "alert_f81d4fae7dec",
      "session_id": "session_123",
      "severity": "HIGH",
      "status": "DISPATCHED",
      "trigger_source": "MANUAL_SOS",
      "user_id": "mock_user_123",
      "latitude": 28.6139,
      "longitude": 77.2090,
      "created_at": "2026-11-28T22:00:00Z",
      "notifications": [
        {
          "id": "notif_001",
          "contact_id": "mock_contact_1",
          "contact_name": "Priya Sharma",
          "contact_target": "+91 98765 43210",
          "channel": "BIRD_SMS",
          "status": "SENT",
          "provider_message_id": "bird_sms_abc123"
        },
        {
          "id": "notif_002",
          "contact_id": "mock_contact_1",
          "contact_name": "Priya Sharma",
          "contact_target": "mock_target_priya_123",
          "channel": "APPWRITE_PUSH",
          "status": "SENT",
          "provider_message_id": "appwrite_push_def456"
        }
      ],
      "idempotent_replay": false
    }
    ```

### 2. Retrieve Alert History
- **`GET /api/v1/alerts`**
  - **Query Params:**
    - `session_id: Optional[str]`
    - `status: Optional[str]` (e.g. `TRIGGERED`, `DISPATCHED`, `DELIVERED`, `RESOLVED`)
    - `severity: Optional[str]` (e.g. `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`)
    - `trigger_source: Optional[str]`
    - `start_date: Optional[str]` (ISO format)
    - `end_date: Optional[str]` (ISO format)
    - `limit: int = 50`

### 3. Resolve Active Alert
- **`POST /api/v1/alerts/resolve`**
  - Resolves active alert and notifies contacts of safety confirmation.
  - **Request Body:** `{ "alert_id": "alert_f81d4fae7dec", "notes": "False alarm confirmed safe" }`

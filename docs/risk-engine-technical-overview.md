# Himmat Multi-Signal Risk Engine — Technical Specification & Product Overview

## 1. Purpose & Role in the Product

The **Multi-Signal Risk Engine** (`RiskEngine` in `backend/app/services/risk_engine.py`) is the decision-making core of **Himmat**. Rather than triggering emergency alerts from a single isolated keyword or momentary loud noise, it fuses **NLP contextual signals**, **acoustic stress indicators**, and **short-term temporal session history** into a calibrated risk score (`0.0`–`1.0`) and a graduated escalation action.

### How It Helps the Product
- **Prevents False Alarms:** Isolated audio spikes or single-chunk anomalies trigger a discreet **Safety Check-in** (`SAFETY_CHECK`) rather than immediately dispatching emergency SMS/push notifications to trusted contacts.
- **Sustained Distress Confirmation:** High-risk signals (`>= 0.75`) require consecutive confirmation across a rolling 30-second window (`REQUIRED_CONFIRMATION_CHUNKS = 2`) before escalating to `EMERGENCY_ALERT`—unless an extreme acoustic+score critical override is met.
- **Graceful Degradation:** If speech-to-text (STT) or NLP fails (e.g., noisy environment, background interference, or offline transcription), the engine automatically falls back to acoustic-only scoring (`ACOUSTIC_ONLY`) rather than failing silently.
- **Explainable & Auditable Decisions:** Every evaluation emits machine-readable `reason_codes`, an `evidence_quality` classification, and a per-component `breakdown`, and persists an audit record in the `risk_evaluations` database table.
- **Ethical Non-Response Policy:** Missing a safety check-in prompt does not automatically trigger an emergency alert; non-response escalates monitoring frequency first and only notifies contacts softly on repeated misses.

---

## 2. End-to-End Architecture & Data Flow

```mermaid
flowchart LR
    A["Voice Capture & D2 Pipeline<br/>(Whisper STT + IndicBERT NLP + Librosa Acoustics)"] --> B["Frontend D2→D3 Adapter<br/>(app/dashboard/page.tsx)"]
    B -->|"POST /api/v1/risk/evaluate"| C["RiskEngine.evaluate()"]
    C --> D["Temporal Window Buffer<br/>(30s rolling history per session_id)"]
    C --> E["SQLite / PostgreSQL<br/>(risk_evaluations table)"]
    C -->|"risk_level, risk_score,<br/>recommended_action"| F["Dashboard & Escalation"]
    F -->|"MONITOR"| G["Live Safety Status: All Clear"]
    F -->|"SAFETY_CHECK"| H["DiscreetSafetyCheckModal<br/>(45s response / Safe / Duress PIN)"]
    F -->|"EMERGENCY_ALERT"| I["AlertService<br/>(In-App + FCM Push + Appwrite/Bird SMS)"]
```

---

## 3. Inputs

The engine is exposed via `POST /api/v1/risk/evaluate` and accepts either a full D2 structured `VoiceEvidencePayload` or a `RiskEvaluationRequest` wrapper (defined in `backend/app/schemas/risk.py` and `backend/app/schemas/voice_evidence.py`).

### 3.1 Primary Input Contract (`VoiceEvidencePayload`)

| Field | Type | Description |
|---|---|---|
| `contract_version` | `string` | Payload schema version (default `"1.0"`). |
| `session_id` | `string` | Active safety session identifier used to scope temporal history. |
| `chunk_id` | `string \| null` | Unique chunk ID for duplicate-chunk suppression. |
| `chunk_index` | `int \| null` | Sequential index of the audio chunk. |
| `timestamp` | `string \| null` | ISO-8601 capture timestamp. |
| `audio_duration_seconds` | `float \| null` | Duration of the analyzed audio window. |
| `processing_status` | `string \| null` | `"completed"`, `"partial"`, etc. |
| `transcription` | `TranscriptionData \| null` | STT `status` (`completed`/`failed`/`partial`/`skipped`), `transcript`, `detected_language`, `stt_provider`, `transcription_confidence`. |
| `text_analysis` | `TextAnalysisData \| null` | NLP `status`, `text_distress_score` (`0.0`–`1.0`), `context_category`, `classification_label`, `confidence`, `supporting_phrases`. |
| `acoustic_analysis` | `AcousticAnalysisData \| null` | Acoustic `status`, `acoustic_distress_score` (`0.0`–`1.0`), `classification_label`, `confidence`, `features` (`AcousticFeatures`), `supporting_features`. |
| `analysis_confidence` | `float \| null` | Overall upstream confidence (`0.0`–`1.0`). |

### 3.2 Acoustic Feature Indicators (`AcousticFeatures`)
The engine inspects normalized acoustic metrics inside `acoustic_analysis.features`:
- `pitch_variability > 0.75` → emits `high_pitch_variability`
- `energy_mean > 0.80` → emits `high_rms_energy_screaming`
- `energy_variability > 0.70` → emits `irregular_energy_bursts`
- `voice_instability > 0.70` → emits `voice_tremor_crying`

### 3.3 Direct Score Fallbacks (`RiskEvaluationRequest`)
For testing or partial integrations, `RiskEvaluationRequest` also accepts root-level fallback fields when `voice_evidence` scores are absent:
- `acoustic_stress_score` (`float`)
- `nlp_distress_score` (`float`)
- `combined_distress_score` (`float`)

### 3.4 Frontend D2 → D3 Signal Calibration (`dashboard/page.tsx`)
When live voice chunks return from `/api/v1/voice/analyze`, `handleVoiceAnalysisComplete` maps IndicBERT's `context_category` and librosa's acoustic features into the D3 contract:
- **Category base weights:** `NORMAL_CONVERSATION` (`0.05`), `UNKNOWN` (`0.08`), `ASSERTIVE_BOUNDARY` (`0.45`), `VERBAL_CONFLICT` (`0.62`), `POSSIBLE_THREAT` (`0.84`), `POSSIBLE_DISTRESS` (`0.90`), scaled by `0.75 + 0.25 * confidence`.
- **Acoustic score:** `min(1.0, max(0.0, rms * 8.0 + pitchBoost))` where `pitchBoost = 0.15` when `mean_pitch > 220` Hz and `speech_activity_ratio > 0.2`.

---

## 4. Processing Logic & Mathematical Model

All thresholds and weights are configurable in `backend/app/config.py`:

| Parameter | Default | Role |
|---|---|---|
| `RISK_THRESHOLD_LOW` | `0.40` | Upper bound for `LOW` risk (`MONITOR`). |
| `RISK_THRESHOLD_HIGH` | `0.75` | Threshold for `HIGH` risk and temporal confirmation counting. |
| `TEMPORAL_WINDOW_SECONDS` | `30` | Rolling lookback window for chunk history (`_session_history`). |
| `REQUIRED_CONFIRMATION_CHUNKS` | `2` | Consecutive `HIGH` chunks required for `EMERGENCY_ALERT`. |
| `WEIGHT_ACOUSTIC` | `0.45` | Acoustic weight when history is present. |
| `WEIGHT_TEXT` | `0.45` | NLP text weight when history is present. |
| `WEIGHT_TEMPORAL_HISTORY` | `0.10` | Prior chunk average weight when history is present. |

### Step-by-Step Evaluation
1. **Window Pruning:** Chunks older than `30` seconds are pruned from `_session_history[session_id]`.
2. **Acoustic Calibration:** `raw_score = acoustic_distress_score` is boosted by `min(len(signals) * 0.02, 0.08)` when distress acoustic features co-occur, clamped to `[0.0, 1.0]`.
3. **Adaptive Composite Fusion:**
   - **Both Acoustic & Text available:**
     - With session history: $\text{score} = 0.45 \cdot A + 0.45 \cdot T + 0.10 \cdot \bar{H}$
     - First chunk in window: $\text{score} = 0.50 \cdot A + 0.50 \cdot T$
   - **Only Acoustic available** (e.g., STT/NLP failed):
     - With history: $\text{score} = 0.85 \cdot A + 0.15 \cdot \bar{H}$; otherwise $A$
   - **Only Text available:**
     - With history: $\text{score} = 0.85 \cdot T + 0.15 \cdot \bar{H}$; otherwise $T$
   - **No valid signal:** Baseline `0.05`.
4. **Duplicate Suppression:** If `chunk_id` already exists in the current window, it is not re-appended to `_session_history` and `DUPLICATE_CHUNK_SUPPRESSED` is recorded.
5. **Temporal Confirmation & Critical Override:**
   - Counts consecutive trailing chunks in the 30s window with `score >= 0.75`.
   - `temporal_confirmation_met = consecutive_high_chunks >= 2`.
   - `critical_override = composite_score >= 0.92` **and** (`high_rms_energy_screaming` or `voice_tremor_crying` detected).
6. **Graduated Decision Mapping:**
   - `composite_score < 0.40` → `risk_level = "LOW"`, `recommended_action = "MONITOR"`, `escalation_state = "NORMAL"`
   - `0.40 <= composite_score < 0.75` → `risk_level = "MEDIUM"`, `recommended_action = "SAFETY_CHECK"`, `escalation_state = "SAFETY_CONFIRMATION_REQUESTED"`
   - `composite_score >= 0.75` (first chunk, no override) → `risk_level = "HIGH"`, `recommended_action = "SAFETY_CHECK"`, `escalation_state = "TEMPORAL_CONFIRMATION_PENDING"`
   - `composite_score >= 0.75` **and** (`temporal_confirmation_met` or `critical_override`) → `risk_level = "HIGH"`, `recommended_action = "EMERGENCY_ALERT"`, `escalation_state = "EMERGENCY_ESCALATION"`

---

## 5. Outputs

### 5.1 API Response Contract (`RiskEvaluationResponse`)

| Field | Type | Description |
|---|---|---|
| `session_id` | `string` | Evaluated safety session ID. |
| `risk_level` | `string` | `"LOW"`, `"MEDIUM"`, or `"HIGH"`. |
| `risk_score` | `float` | Composite threat score in `[0.0, 1.0]` rounded to 4 decimals. |
| `recommended_action` | `string` | `"MONITOR"`, `"SAFETY_CHECK"`, or `"EMERGENCY_ALERT"`. |
| `reason_codes` | `string[]` | Machine-readable flags (e.g., `BASELINE_AMBIENT`, `ACOUSTIC_DISTRESS_ELEVATED`, `TEXT_DISTRESS_DETECTED`, `MULTIPLE_SIGNAL_SUPPORT`, `HIGH_RMS_SCREAMING`, `VOICE_TREMOR_CRYING`, `HIGH_PITCH_VARIABILITY`, `CRITICAL_OVERRIDE`, `TEMPORAL_CONFIRMATION_PENDING`, `TEMPORAL_CONFIRMATION_MET`, `DUPLICATE_CHUNK_SUPPRESSED`). |
| `evidence_quality` | `string` | `"FULL"`, `"PARTIAL"`, `"ACOUSTIC_ONLY"`, `"TEXT_ONLY"`, or `"UNKNOWN"`. |
| `escalation_state` | `string \| null` | Internal state machine label (`NORMAL`, `SAFETY_CONFIRMATION_REQUESTED`, `TEMPORAL_CONFIRMATION_PENDING`, `EMERGENCY_ESCALATION`). |
| `breakdown` | `RiskScoreBreakdown` | `acoustic_component`, `text_component`, `temporal_history_component`, `temporal_confirmation_met`, `consecutive_high_chunks`, `signals_detected`. |
| `decision_timestamp` | `string` | ISO-8601 UTC evaluation timestamp. |
| `evaluated_at` | `string` | ISO-8601 UTC evaluation timestamp. |

### 5.2 Database Persistence (`risk_evaluations`)
When a SQLAlchemy `Session` is provided, every evaluation writes a `RiskEvaluationLog` row (`backend/app/models/risk.py`) containing `session_id`, `chunk_id`, `chunk_index`, `risk_score`, `risk_level`, `recommended_action`, `acoustic_score`, `text_score`, serialized `evidence_json`, and `evaluated_at` for auditability and historical querying.

---

## 6. Safety Check-In & Non-Response Policy

When `recommended_action == "SAFETY_CHECK"`, the client opens `DiscreetSafetyCheckModal` with a 45-second response window and submits the user's response to `POST /api/v1/risk/safety-check/respond` (`SafetyCheckRespondRequest`):

- **`SAFE`:** Clears active checks and resets the session's risk history (`risk_engine.clear_session`).
- **`DURESS` (or Duress PIN `9999` / ending in `99`):** Immediately triggers a silent critical emergency dispatch without alerting a potential aggressor on screen.
- **`TIMEOUT`:** Invokes `risk_engine.register_missed_safety_check(session_id)`:
  - **1st miss (`CHECK_MISSED_LEVEL_1`):** `ELEVATE_SAMPLING_RATE` (`dispatch_emergency = False`).
  - **2nd miss (`CHECK_MISSED_LEVEL_2`):** `NOTIFY_CONTACTS_INFORMATIONAL` — soft notification only (`dispatch_emergency = False`).
  - **3rd+ miss (`CHECK_MISSED_LEVEL_3`):** `ESCALATION_PENDING_CONFIRMATION` (`dispatch_emergency = False` without direct danger proof).

---

## 7. API Endpoints Summary

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/risk/evaluate` | Evaluate D2 voice evidence or direct scores and return a graduated risk decision. |
| `POST` | `/api/v1/risk/safety-check/respond` | Process `SAFE`, `DURESS`, or `TIMEOUT` responses to a discreet safety check-in. |
| `GET` | `/api/v1/risk/history/{session_id}?limit=20` | Retrieve recent persisted `RiskEvaluationLog` entries for a session. |

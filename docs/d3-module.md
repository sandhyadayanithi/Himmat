# HERShield — D3: Risk Engine, Location & Emergency Alert Module

Developer 3 (D3) owns the complete **Risk, Location, and Emergency Alert** vertical across both frontend and backend for **HERShield**, an AI-powered women's safety Progressive Web Application (PWA).

---

## 1. Multi-Signal Risk Engine Methodology

The Risk Engine consumes structured acoustic and natural language evidence from D2 to compute a composite session threat score without ever relying on an isolated model prediction.

### A. Signal Inputs & Extraction
1. **Acoustic Stress Probabilities:**
   - Evaluates `acoustic_distress_score`, `confidence`, and acoustic features (`pitch_mean_hz`, `pitch_variability`, `energy_mean`, `energy_variability`, `voice_instability`, `speech_detected`).
   - Detects extreme acoustic distress indicators: screaming bursts (`energy_mean > 0.80`), irregular energy bursts, high pitch variability (`> 0.75`), and voice tremor crying (`> 0.70`).
2. **IndicBERT NLP Triggers:**
   - Evaluates `text_distress_score`, `classification_label`, `context_category`, and `supporting_phrases`.
3. **Temporal History Prior:**
   - Tracks recent chunk evaluations within a sliding temporal window (`TEMPORAL_WINDOW_SECONDS = 30s`).

### B. Adaptive Dynamic Re-Weighting (Handling Partial / Failed Signals)
- **Full Evidence (Acoustic + Text Available):**
  $$\text{Composite Score} = (S_{\text{acoustic}} \times 0.45) + (S_{\text{text}} \times 0.45) + (\text{Historical Avg} \times 0.10)$$
- **Acoustic-Only (e.g. Wispr STT Failed / NLP Skipped):**
  $$\text{Composite Score} = (S_{\text{acoustic}} \times 0.85) + (\text{Historical Avg} \times 0.15)$$
  *Crucial safety rule:* Failed transcription is **never** interpreted as zero distress or confirmed danger. It is treated as unknown, dynamically re-weighting the engine onto acoustic telemetry.
- **Text-Only (Acoustic Missing):**
  $$\text{Composite Score} = (S_{\text{text}} \times 0.85) + (\text{Historical Avg} \times 0.15)$$
- **Baseline (No Valid Signal):**
  $$\text{Composite Score} = 0.05 \quad (\text{LOW / MONITOR})$$

### C. Duplicate Chunk Suppression
Incoming chunks are tracked by `chunk_id`. Duplicate chunk submissions are logged and evaluated without re-accumulating artificial history into the temporal window, preventing artificial score escalation.

---

## 2. Configurable Thresholds & Graduated Escalation Policy

| Level | Threshold Range | Escalation Action | UI Experience |
|---|---|---|---|
| **LOW** | `0.00 - 0.39` | `MONITOR` | Normal active session, silent background monitoring. |
| **MEDIUM** | `0.40 - 0.74` | `SAFETY_CHECK` | Discreet safety confirmation modal with calm non-alarming UI, 45s timer, 1-tap dismiss, and duress code support. |
| **HIGH** | `0.75 - 1.00` | `EMERGENCY_ALERT` / `SAFETY_CHECK` | High distress requires **temporal confirmation** ($\ge 2$ consecutive high chunks within 30s) or critical screaming override ($\ge 0.92$) before dispatching emergency notifications. |

### Manual SOS Override
Manual SOS bypasses ordinary risk thresholds, immediately initiating the emergency alert workflow independently of AI evaluations.

### Non-Response Policy (Safety Check Timeout)
Non-response to a safety check is **never treated as proof of danger**:
1. **1st Miss:** Elevates sensor sampling frequency.
2. **2nd Miss:** Generates informational check-in notification for primary contact.
3. **Emergency alerts are never triggered on timeout alone** unless accompanied by corroborating acoustic or geospatial anomalies.

---

## 3. Location Telemetry & OpenStreetMap (OSM)

- **Map Rendering:** Built on **OpenStreetMap (OSM)** and **Leaflet / React Leaflet** (`frontend/components/map/`).
- **SSR Safety:** Dynamic Next.js wrapper (`SafetyMap.tsx`, `ssr: false`) guarantees zero server-side rendering errors.
- **Explicit Consent:** Geolocation is queried via `navigator.permissions` and only tracked when the user explicitly clicks "Start Safety Mode", "Enable Location", or "Ping".
- **Visuals:** Custom animated SVG radar beacon pin, accuracy radius circle in meters, chronological breadcrumbs path polyline, and OpenStreetMap attribution badge.
- **External View:** Direct link provided to `https://www.openstreetmap.org/?mlat=...&mlon=...`.
- **Retention Policy:** `location_service.cleanup_expired_logs()` purges location records older than `LOCATION_RETENTION_DAYS` (default 7 days).

---

## 4. Multi-Channel Emergency Notifications Architecture

```text
Risk Engine / Manual SOS
          │
          ▼
     Alert Service (Idempotency & 120s Cooldown Check)
          │
          ▼
 Notification Dispatcher
   ├── Appwrite Push (PWA Web Push via /sw.js)
   ├── Bird SMS via Appwrite Messaging (Emergency Contacts SMS)
   └── Bird Email via Appwrite Messaging (Optional Email Alerts)
```

1. **Appwrite Push Notifications:**
   - Manages client push registrations and service worker push subscriptions.
   - Dispatches emergency pushes to user and trusted contact targets.
2. **Bird SMS via Appwrite Messaging:**
   - Sends automated emergency SMS alerts with GPS coordinates to trusted contact phone numbers.
   - Secrets are strictly server-side (`APPWRITE_API_KEY`, `APPWRITE_BIRD_SMS_PROVIDER_ID`).
3. **Optional Bird Email:**
   - Dispatches emergency alert emails if configured. Gracefully skips without error if not configured.
4. **Idempotency & Anti-Spam:**
   - `Idempotency-Key` header and database unique constraint prevent duplicate alert creation.
   - 120-second cooldown suppression window prevents re-alerting contacts for identical severity events.
5. **Disclaimer:**
   - Alerts are dispatched over best-effort network protocols (Web Push, cellular SMS); delivery is contingent on device connectivity and network coverage.
   - No claim is made that HERShield directly dispatches 911/police unless a licensed integration exists.

---

## 5. Environment Variables & Setup Guide

### Backend (`backend/.env`)
```env
# Server & Database
APP_ENV=development
PORT=8000
DATABASE_URL=postgresql://user:pass@host:5432/hershield
SQLITE_FALLBACK_URL=sqlite:///./hershield_local.db

# Appwrite Server Secrets (Server-side only)
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_PROJECT_ID=YOUR_APPWRITE_PROJECT_ID_HERE
APPWRITE_API_KEY=YOUR_APPWRITE_API_KEY_HERE
APPWRITE_DATABASE_ID=hershield_db
APPWRITE_PUSH_PROVIDER_ID=YOUR_APPWRITE_PUSH_PROVIDER_ID_HERE

# Bird SMS via Appwrite Messaging
APPWRITE_MESSAGING_ID=YOUR_APPWRITE_MESSAGING_ID_HERE
APPWRITE_BIRD_SMS_PROVIDER_ID=YOUR_APPWRITE_BIRD_SMS_PROVIDER_ID_HERE
BIRD_API_KEY=
BIRD_SMS_ORIGINATOR=HERShield

# Optional Bird Email
APPWRITE_BIRD_EMAIL_PROVIDER_ID=

# OpenStreetMap & Nominatim
MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
MAP_ATTRIBUTION=&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org

# Risk Engine Thresholds
RISK_THRESHOLD_LOW=0.40
RISK_THRESHOLD_HIGH=0.75
RISK_LOW_THRESHOLD=0.40
RISK_MEDIUM_THRESHOLD=0.40
RISK_HIGH_THRESHOLD=0.75
SAFETY_CHECK_TIMEOUT_SECONDS=45
ALERT_COOLDOWN_SECONDS=120
LOCATION_RETENTION_DAYS=7
```

### Frontend (`frontend/.env`)
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=YOUR_APPWRITE_PROJECT_ID_HERE
NEXT_PUBLIC_APPWRITE_PUSH_PROVIDER_ID=YOUR_APPWRITE_PUSH_PROVIDER_ID_HERE
NEXT_PUBLIC_MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
NEXT_PUBLIC_MAP_ATTRIBUTION=&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
```

---

## 6. Running Tests

### Backend Unit & Integration Tests (30 tests)
```powershell
cd backend
.\venv\Scripts\activate
pytest tests -v
```

### Frontend Typecheck & Build
```powershell
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

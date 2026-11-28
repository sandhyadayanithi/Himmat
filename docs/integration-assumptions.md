# HERShield — Module Integration Assumptions & Coordination

This document details the interface assumptions and coordination protocols between **D1 (User Management & Sessions)**, **D2 (Voice Intelligence)**, and **D3 (Risk Engine, Location & Emergency Alerts)**.

---

## 1. D1 Integration (User Authentication & Emergency Contacts)

### Current D3 Implementation
- D3 operates independently using mock contacts (`Priya Sharma`, `Ananya Verma`) and mock user IDs (`mock_user_123`) seeded automatically in the database if no user profile is provided.
- In `frontend/app/dashboard/page.tsx`, D3 dynamically pulls contacts from D1's `apiClient.listContacts()` when an active authenticated user session exists, and gracefully falls back to `MOCK_EMERGENCY_CONTACTS` when offline.

### Handoff to Real D1 APIs
1. **User Scope Isolation:**
   - In `backend/app/services/alert_service.py`, `create_emergency_alert` reads `user_id` from the alert payload or authenticated JWT context (`request.user_id`).
   - Contacts are queried via `db.query(TrustedContact).filter(TrustedContact.user_id == user_id)`.
2. **Contact Communication Channels:**
   - `TrustedContact` supports `phone` (for Bird SMS), `email` (for Bird Email), and `push_target_id` (for Appwrite Push).
   - When D1 registers contacts, ensuring `phone` includes E.164 country code (e.g. `+91 ...`) guarantees zero-formatting SMS delivery via Bird.

---

## 2. D2 Integration (Voice Intelligence Structured Evidence)

### Contract Schema
- Handoff schema: [`contracts/risk.schema.json`](../contracts/risk.schema.json)
- Endpoint: `POST /api/v1/risk/evaluate`

### D3 Intake Behavior
1. **Partial / Failed STT:**
   - If `transcription.status == "failed"` (e.g. Wispr STT outage), D3 does **not** fail the request.
   - D3 marks `evidence_quality = "ACOUSTIC_ONLY"`, dynamically shifts weight to acoustic features, and returns an evaluated risk score.
2. **Missing Text Distress Score:**
   - If `text_analysis.text_distress_score` is null, D3 treats it as unknown, not zero.
3. **Chunk Deduping:**
   - D2 must provide a unique `chunk_id` per audio slice (e.g. `chunk_001`, `chunk_002`).
   - If D2 replays a chunk due to network retries, D3 detects the duplicate ID, suppresses re-accumulation, and returns the existing score.
4. **Provisional Score Derivation:**
   - If D2 provides `combined_distress_score`, D3 consumes it directly. If omitted, D3 computes the composite score using the weighted multi-signal algorithm.

---

## 3. Location Telemetry & Consent Assumptions

1. **Explicit User Consent:**
   - D3 never invokes `navigator.geolocation.watchPosition` without explicit user interaction (clicking "Start Safety Mode", "Enable Location", or "Ping").
2. **Coordinate Validation:**
   - Latitude must be between $-90.0$ and $+90.0$.
   - Longitude must be between $-180.0$ and $+180.0$.
   - Out-of-range coordinates return HTTP 422.
3. **Data Retention:**
   - Coordinates are stored in `location_logs` with session associations.
   - Records older than `LOCATION_RETENTION_DAYS` (default 7 days) can be purged via `location_service.cleanup_expired_logs()`.

---

## 4. Notifications Delivery Assumptions

1. **Best-Effort Delivery:**
   - All dispatches over Appwrite Push and Bird SMS are best-effort. Network carrier outages or device battery savers may delay receipt.
   - HERShield logs `SENT`, `DELIVERED` (if delivery receipts are returned by carrier), or `MOCK_SENT` in development.
2. **No False Police Claims:**
   - HERShield alerts designated emergency contacts; it does not claim to directly dispatch law enforcement or ambulances unless a government PSAP integration is formally connected.

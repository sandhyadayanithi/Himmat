# API Contracts

Shared JSON schemas live in [`contracts/`](../contracts/):

- `session.schema.json`
- `voice.schema.json`
- `risk.schema.json`
- `alert.schema.json`

## D1: Safety Session & User Management (`/api/v1`)

All endpoints (except `/health`) require a Firebase ID token in the `Authorization` header:

```http
Authorization: Bearer <firebase-id-token>
```

### 1. Register / Sync User
- **`POST /api/v1/auth/register`**
- **Request**: `{ "full_name": "Maya Lin", "email": "maya@hershield.app", "phone": "+1 555-111-2222" }`
- **Response (`201 Created`)**: `UserResponse` (`id`, `firebase_uid`, `email`, `full_name`, `phone`, `total_sessions`, `contacts_count`, `created_at`, `updated_at`)

### 2. User Profile
- **`GET /api/v1/users/me`** — Returns the authenticated user's `UserResponse`.
- **`PATCH /api/v1/users/me`** — Updates `full_name` and/or `phone`.

### 3. Emergency Contacts
- **`POST /api/v1/contacts`** — Creates a contact (`name`, `relationship_type`, `phone`, `is_primary`). Returns `201 Created`.
- **`GET /api/v1/contacts`** — Lists all contacts owned by the authenticated user.
- **`PATCH /api/v1/contacts/{contact_id}`** — Updates a contact owned by the user (`404` if not found or owned by another user).
- **`DELETE /api/v1/contacts/{contact_id}`** — Deletes a contact owned by the user (`204 No Content`).

### 4. Safety Sessions
- **`POST /api/v1/sessions`** — Creates a safety session (`activate_immediately?: boolean`). Returns `SessionResponse` (`session_id`, `user_id`, `status`, `started_at`, `ended_at`, `duration_seconds`, `voice_monitoring_state`, `location_monitoring_state`).
- **`GET /api/v1/sessions`** — Lists the user's recent safety sessions (newest first).
- **`PATCH /api/v1/sessions/{session_id}`** — Transitions session status (`{ "status": "active" | "stopped" }`). Returns `409 Conflict` if attempting to reactivate a `stopped` session.

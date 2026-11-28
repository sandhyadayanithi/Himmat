# HERShield

AI-powered women's safety Progressive Web Application (PWA).

## Project Structure

- `frontend/` — Next.js App Router + TypeScript + Tailwind CSS PWA (D1 foundation)
- `backend/` — FastAPI + SQLAlchemy + Alembic + Firebase Admin API (D1 Safety Session & User Management)
- `contracts/` — Shared JSON schemas (`session`, `voice`, `risk`, `alert`)
- `docs/` — Architecture and API contract documentation

## D1 Module: Safety Session & User Management

### Features Implemented
- **Authentication**: Firebase Email/Password login, sign-up, password reset, and server-side Firebase ID token verification (`Authorization: Bearer <token>`).
- **User Profile (`/profile`, `/api/v1/users/me`)**: View and update user profile details.
- **Emergency Contacts (`/contacts`, `/api/v1/contacts`)**: Full CRUD with user-scoped ownership enforcement.
- **Safety Mode Dashboard (`/dashboard`, `/api/v1/sessions`)**: Start/Stop Safety Mode controls, session duration timer, and mocked interfaces for D2 (Voice) and D3 (Location).
- **PWA & Session Recovery**: Web App Manifest (`/manifest.json`), Service Worker (`/sw.js`), and IndexedDB session-state recovery (`frontend/lib/session-db.ts`).

> **PWA Scope Note:** HERShield does **not** record audio indefinitely in the background. Voice monitoring in D1 is a session-scoped mock interface ready for D2's voice module integration.

## Local Setup

### 1. Backend (FastAPI + PostgreSQL)
```powershell
cd backend
cp .env.example .env
# Add your DATABASE_URL, FIREBASE_PROJECT_ID, and backend/firebase-service-account.json
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Run backend tests:
```powershell
cd backend
python -m pytest -v
```

### 2. Frontend (Next.js PWA)
```powershell
cd frontend
cp .env.example .env.local
# Add NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_FIREBASE_* keys
npm install
npm run dev
```

<p align="center">
  <img src="assets/himmat-logo.png" width="100%" alt="HIMMAT - Safety that listens. Protection that responds." />
</p>

<p align="center">
  <strong>HIMMAT</strong> — Voice-first women's safety PWA &amp; Android app with real-time distress detection, multi-signal risk scoring, live GPS tracking, and emergency alerts.
</p>

<p align="center">
  <sub>SOS alerts are sent to your emergency contacts &amp; the police (100) (live police notifications are disabled during testing).</sub>
</p>

<p align="center">
  <a href="https://himmat-kappa.vercel.app"><strong>Live App (Vercel)</strong></a> ·
  <a href="https://himmat-zrbs.onrender.com/docs"><strong>Backend API Docs (Render)</strong></a>
</p>

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (PWA)** | Next.js 15 (App Router), TypeScript, Tailwind CSS, Leaflet / OpenStreetMap |
| **Mobile (Android)** | Capacitor 8 (`com.himmat.safety`) |
| **Backend** | FastAPI, Python 3.12, Uvicorn, SQLAlchemy 2.0, Alembic |
| **Database** | PostgreSQL / Neon (automatic SQLite fallback `hershield_local.db` if unset) |
| **Voice & NLP** | Whisper (`faster-whisper` / `openai-whisper`), IndicBERT (`ai4bharat/indic-bert`), Librosa, FFmpeg |
| **Auth & Alerts** | Firebase Auth, FCM Push, Appwrite Messaging / Bird SMS |

---

## Quick Start (Docker — No `.env` or API Keys Required)

The app starts cleanly with `docker compose up` even without a `.env` file or external keys (uses local SQLite fallback, open-source local Whisper STT, and local-preview auth):

```bash
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend (Main App) | `http://localhost:3000` |
| Backend API & Swagger | `http://localhost:8000` · `http://localhost:8000/docs` |
| Health Check | `http://localhost:8000/health` |

> **Note:** To enable live external services (PostgreSQL, Whisper/IndicBERT, Firebase, Appwrite), copy `.env.example` to `.env` and fill in your values. Never commit real `.env` files or `firebase-service-account.json`.

---

## Local Development (Without Docker)

### Prerequisites
- **Python 3.12** + **FFmpeg** (required for WebM → WAV audio decoding)
- **Node.js 20+** & **npm**

### 1. Backend (`HerShield/backend`)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (`HerShield/frontend`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000/auth` (or `http://localhost:3000/dashboard`).

> **Tip:** To point local `npm run dev` to your local backend while keeping Render for production builds, set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.development`.

---

## Android Build (Capacitor)

Requires Android Studio + Android SDK installed locally:

```bash
cd frontend
npm run cap:sync   # Static export (out/) + sync to android/
npm run cap:open   # Open in Android Studio to build/run APK
```

On Android emulators, `localhost:8000` is automatically mapped to `10.0.2.2:8000`. For physical devices, set `NEXT_PUBLIC_ANDROID_API_URL=http://<LAN_IP>:8000` (or your HTTPS Render URL) before running `npm run cap:sync`.

---

## Environment Variables

All variables are documented with placeholders in [.env.example](.env.example).

| Variable | Required | Behavior When Unset |
|---|---|---|
| `DATABASE_URL` | No | Falls back to SQLite (`hershield_local.db`) |
| `STT_PROVIDER` | No | Defaults to `whisper` in Docker (no API key needed; `mock` also supported) |
| `HF_TOKEN` | Only for gated `indic-bert` | Falls back to contextual rule classifier |
| `NEXT_PUBLIC_API_URL` | Yes in prod | Defaults to `http://localhost:8000` |
| `NEXT_PUBLIC_FIREBASE_*` | For Google/Firebase Auth | Local preview login remains available |
| `APPWRITE_*` / `BIRD_API_KEY` | For live Push/SMS | Skips external dispatch; logs alert in DB |

---

## Verification & Tests

```bash
# Backend voice module tests
cd backend
python -m pytest app/modules/voice/tests -v

# Frontend type-check, lint & production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## Project Structure

```text
Himmat/
├── frontend/
│   ├── app/                  # Next.js 15 App Router (/auth, /dashboard, /contacts, /profile)
│   ├── components/           # Shared UI, layout, map, and dashboard cards
│   ├── features/             # D2 voice capture, audio codec, and analysis UI
│   ├── lib/                  # API client, Firebase/Appwrite helpers, IndexedDB session
│   ├── android/              # Capacitor Android project
│   ├── Dockerfile
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/v1/           # Risk, location, and alert endpoints
│   │   ├── modules/          # D1 safety sessions & D2 voice/NLP/acoustic pipeline
│   │   ├── services/         # RiskEngine, AlertService, notification dispatchers
│   │   └── main.py
│   ├── Dockerfile
│   └── requirements.txt
├── docs/                     # Architecture, API contracts, & Risk Engine spec
├── docker-compose.yml
└── .env.example
```

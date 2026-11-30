# HERShield — AI-Powered Women's Safety PWA

HERShield is an AI-powered women's safety Progressive Web Application (PWA) delivering real-time acoustic threat analysis, discreet risk evaluation, geo-safety tracking with OpenStreetMap, and graduated emergency alert escalation via Appwrite Push and Bird SMS.

---

## Architecture & Integration Overview

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Lucide Icons, Service Worker PWA.
- **Backend**: FastAPI (Python 3.13), SQLAlchemy 2.0, Alembic, PostgreSQL (with automatic SQLite fallback).
- **Mapping & Geolocation**:
  - **OpenStreetMap (OSM)** for live map tiles and attribution. 
  - **Leaflet & React-Leaflet** for client-side map rendering, user radar beacon, accuracy radius, and breadcrumbs trail.
  - **Browser Geolocation API** with explicit user consent controls.
  - **Nominatim** for optional reverse geocoding with caching and rate-limiting.
- **Push & Emergency Messaging**:
  - **Appwrite Push Notifications** for PWA Web Push alerts via Service Worker (`/sw.js`).
  - **Bird SMS via Appwrite Messaging** for automated SMS alerts to trusted emergency contacts.
  - **Bird Email via Appwrite Messaging** for optional email notifications.
  - **Graduated Risk Engine & Escalation**: Temporal confirmation window prevents single-chunk false alarms; discreet PIN safety check; duress code `9999` triggers silent emergency dispatch; idempotency keys and 120s cooldown window prevent duplicate SMS alerts.

---

## Integrations Checklist: Filling in Your Actual Credentials

The application is completely functional in **development mock mode** with placeholder values. When you are ready to connect your production accounts, follow this checklist:

### 1. Appwrite Cloud / Self-Hosted Setup
1. Create a project at [Appwrite Cloud](https://cloud.appwrite.io/) or your self-hosted Appwrite instance.
2. In Appwrite Console:
   - Copy your **Project ID** -> `NEXT_PUBLIC_APPWRITE_PROJECT_ID` (frontend) & `APPWRITE_PROJECT_ID` (backend).
   - Go to **Overview -> API Keys** -> Create an API key with permissions for `messaging.write`, `messaging.read` -> `APPWRITE_API_KEY` (backend only, keep secret).
3. **Appwrite Push Provider**:
   - Go to **Messaging -> Providers -> Add Provider -> Push (Web Push)**.
   - Configure your Web Push VAPID keys and note the provider ID -> `NEXT_PUBLIC_APPWRITE_PUSH_PROVIDER_ID` (frontend) & `APPWRITE_PUSH_PROVIDER_ID` (backend).
4. **Bird SMS via Appwrite Messaging**:
   - Go to **Messaging -> Providers -> Add Provider -> SMS -> Bird (MessageBird)**.
   - Enter your Bird API Access Key and Sender ID.
   - Copy the Provider ID -> `APPWRITE_BIRD_SMS_PROVIDER_ID` (backend).
5. **(Optional) Bird Email via Appwrite Messaging**:
   - Go to **Messaging -> Providers -> Add Provider -> Email -> Bird (MessageBird)**.
   - Enter your credentials and copy the Provider ID -> `APPWRITE_BIRD_EMAIL_PROVIDER_ID` (backend).

### 2. OpenStreetMap & Tile Provider (Optional Customization)
- Default tiles use the standard OpenStreetMap server (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
- To use an alternate tile provider (e.g. Mapbox, Stadia, Jawg, or self-hosted tile server), set `NEXT_PUBLIC_MAP_TILE_URL` and `NEXT_PUBLIC_MAP_ATTRIBUTION`.

---

## Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required | Default / Placeholder | Description |
|---|---|---|---|
| `PORT` | Optional | `8000` | FastAPI server port |
| `DATABASE_URL` | Optional | PostgreSQL or SQLite fallback | Database connection string |
| `APPWRITE_ENDPOINT` | **Yes** (for live) | `https://cloud.appwrite.io/v1` | Appwrite REST API endpoint |
| `APPWRITE_PROJECT_ID` | **Yes** (for live) | `YOUR_APPWRITE_PROJECT_ID_HERE` | Appwrite Project ID |
| `APPWRITE_API_KEY` | **Yes** (for live) | `YOUR_APPWRITE_API_KEY_HERE` | Server API key (never expose to client) |
| `APPWRITE_PUSH_PROVIDER_ID` | **Yes** (for push) | `YOUR_APPWRITE_PUSH_PROVIDER_ID_HERE` | Appwrite Push provider ID |
| `APPWRITE_BIRD_SMS_PROVIDER_ID` | **Yes** (for SMS) | `YOUR_APPWRITE_BIRD_SMS_PROVIDER_ID_HERE` | Appwrite Messaging Bird SMS provider ID |
| `BIRD_API_KEY` | Optional | Empty | Direct Bird API key fallback if bypassing Appwrite |
| `BIRD_SMS_ORIGINATOR` | Optional | `HERShield` | Sender name or alphanumeric originator |
| `APPWRITE_BIRD_EMAIL_PROVIDER_ID`| Optional | Empty | Appwrite Messaging Bird Email provider ID |
| `MAP_TILE_URL` | Optional | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` | OSM tile URL template |
| `NOMINATIM_BASE_URL` | Optional | `https://nominatim.openstreetmap.org` | OpenStreetMap reverse geocoding URL |

### Frontend (`frontend/.env` / `frontend/.env.local`)

| Variable | Required | Default / Placeholder | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Yes** | `http://localhost:8000` | Backend API base URL |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | **Yes** | `https://cloud.appwrite.io/v1` | Appwrite endpoint for client SDK |
| `NEXT_PUBLIC_APPWRITE_PROJECT_ID` | **Yes** | `YOUR_APPWRITE_PROJECT_ID_HERE` | Appwrite Project ID |
| `NEXT_PUBLIC_APPWRITE_PUSH_PROVIDER_ID` | **Yes** | `YOUR_APPWRITE_PUSH_PROVIDER_ID_HERE` | Appwrite Web Push provider ID |
| `NEXT_PUBLIC_MAP_TILE_URL` | Optional | Standard OSM tile URL | Custom tile provider URL |
| `NEXT_PUBLIC_MAP_ATTRIBUTION` | Optional | OSM attribution HTML | Tile attribution text/HTML |
| `NOMINATIM_BASE_URL` | Optional | `https://nominatim.openstreetmap.org` | Reverse geocoding endpoint |

---

## Local Development & Testing

### 1. Backend (FastAPI)
```powershell
cd backend
# Create virtual environment if not already present
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt

# Run backend test suite (22 unit & integration tests)
pytest tests -v

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js PWA)
```powershell
cd frontend
npm install

# Run TypeScript type check
npx tsc --noEmit

# Build production bundle
npm run build

# Start local development server
npm run dev
```

Visit [http://localhost:3000/dashboard](http://localhost:3000/dashboard) to test the live safety dashboard, OpenStreetMap radar map, safety checks, and multi-channel emergency alert dispatch.

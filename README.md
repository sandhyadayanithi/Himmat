# HIMMAT

<!-- Replace this placeholder with your logo when ready -->
<!-- <p align="center"><img src="assets/himmat-logo.png" width="180" alt="HIMMAT Logo" /></p> -->

<p align="center">
  <strong>Safety that listens. Protection that responds.</strong>
</p>

<p align="center">
  An AI-powered women's safety platform designed to detect potential distress, assess risk, and coordinate emergency responses.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Progressive%20Web%20App-6C63FF?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/Frontend-Next.js%2015-black?style=flat-square&logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=flat-square&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Status-Development-orange?style=flat-square" alt="Development" />
</p>

---

## Overview

HIMMAT is a privacy-conscious women's safety Progressive Web Application (PWA) that combines real-time acoustic analysis, contextual risk evaluation, location intelligence, and automated emergency escalation.

Rather than relying solely on manual distress signals, HIMMAT introduces an intelligent safety layer that can analyze voice patterns during an explicitly activated safety session, identify potential distress indicators, and provide supporting evidence to its risk evaluation system.

When a potential threat is identified, the platform supports graduated emergency response mechanisms, including discreet safety checks, trusted-contact notifications, and SMS-based escalation.

**The goal:** Build a safety system that is proactive, discreet, accessible, and responsive when it matters.

## Core Capabilities

### Voice Intelligence

- Real-time audio capture during an explicitly activated safety session.
- Acoustic analysis of voice characteristics, including pitch, energy, speech rate, and voice instability.
- Speech transcription and contextual distress classification.
- Structured voice intelligence outputs for downstream risk evaluation.

### Intelligent Risk Evaluation

- Multi-signal risk assessment.
- Temporal confirmation windows to reduce false alarms from isolated audio events.
- Discreet PIN-based safety verification.
- Duress PIN mechanism for silent emergency dispatch.
- Graduated escalation based on evaluated risk.

### Location Intelligence

- Live location tracking with explicit user consent.
- Interactive safety map with OpenStreetMap.
- User location beacon and GPS accuracy radius.
- Breadcrumb trail for location history during a safety session.
- Optional reverse geocoding through Nominatim.

### Emergency Response

- Web Push notifications through Appwrite.
- SMS notifications to trusted contacts through Bird, integrated via Appwrite Messaging.
- Optional email notifications.
- Idempotency controls to prevent duplicate emergency messages.
- 120-second cooldown mechanism for repeated SMS dispatches.

### Privacy-Conscious Design

- Explicit controls for location access and safety-session activation.
- No permanent raw-audio storage in the intended voice-processing workflow.
- Server-side management of sensitive API credentials.
- Discreet safety interactions and emergency verification.

---

## System Architecture

HIMMAT follows a modular frontend-backend architecture, separating user interaction, voice intelligence, risk evaluation, location services, and emergency communication.

```mermaid
flowchart TB
    U["User"] --> FE["Next.js PWA"]
    
    FE --> GEO["Geolocation & Safety Map"]
    FE --> VOICE["Voice Capture"]
    FE --> API["FastAPI Backend"]
    
    VOICE --> AI["Voice Intelligence"]
    AI --> STT["Speech-to-Text"]
    AI --> NLP["Contextual NLP"]
    AI --> ACOUSTIC["Acoustic Analysis"]
    
    API --> RISK["Risk Evaluation Engine"]
    GEO --> API
    RISK --> ALERT["Emergency Escalation"]
    
    ALERT --> PUSH["Appwrite Push"]
    ALERT --> SMS["Bird SMS"]
    ALERT --> EMAIL["Bird Email"]
    
    API --> DB["PostgreSQL / SQLite"]
```

### Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| UI & Icons | Lucide Icons |
| PWA | Service Workers |
| Maps | OpenStreetMap, Leaflet, React-Leaflet |
| Geolocation | Browser Geolocation API |
| Reverse Geocoding | Nominatim |
| Backend | FastAPI, Python 3.13 |
| ORM & Migrations | SQLAlchemy 2.0, Alembic |
| Database | PostgreSQL, SQLite fallback |
| Speech Processing | Wispr Flow Voice Interface API |
| NLP | IndicBERT |
| Push Notifications | Appwrite Messaging |
| SMS & Email | Bird via Appwrite Messaging |

---

## Application Integrations

### 1. Appwrite Cloud

HIMMAT uses Appwrite for push notifications and emergency messaging.

| Integration | Purpose |
|---|---|
| Appwrite Push | Web Push notifications |
| Appwrite Messaging | SMS dispatch |
| Bird SMS Provider | Trusted-contact emergency alerts |
| Bird Email Provider | Optional email notifications |

### 2. OpenStreetMap

Location intelligence is powered by OpenStreetMap and its surrounding ecosystem.

- **OpenStreetMap:** Map tiles and geographic data.
- **Leaflet:** Interactive map rendering.
- **React-Leaflet:** React integration for map components.
- **Nominatim:** Optional reverse geocoding.

### 3. Voice Intelligence

The voice-processing pipeline combines three components:

- **Speech-to-Text:** Wispr Flow Voice Interface API.
- **Contextual Analysis:** IndicBERT-based language classification.
- **Acoustic Analysis:** Python-based audio feature extraction.

These components provide supporting evidence to the risk evaluation engine rather than independently determining whether an emergency exists.

---

## Getting Started

Follow these instructions to run HIMMAT locally.

### Prerequisites

Ensure the following are installed:

- Python 3.13
- Node.js and npm
- Git
- PostgreSQL (optional; SQLite fallback is available)

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd HIMMAT
```

### 2. Backend Setup

Navigate to the backend directory:

```powershell
cd backend
```

Create and activate a virtual environment:

```powershell
python -m venv venv
.\venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Run the backend test suite:

```bash
pytest tests -v
```

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload --port 8000
```

The backend will be available at:

`http://localhost:8000`

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Run TypeScript validation:

```bash
npx tsc --noEmit
```

Build the production bundle:

```bash
npm run build
```

Start the development server:

```bash
npm run dev
```

Open:

**http://localhost:3000/dashboard**

---

## Environment Configuration

HIMMAT supports development mock mode using placeholder integration credentials. Configure actual credentials when connecting external services.

### Backend — `backend/.env`

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | FastAPI server port. Default: `8000` |
| `DATABASE_URL` | No | PostgreSQL or SQLite connection string |
| `APPWRITE_ENDPOINT` | For live integration | Appwrite API endpoint |
| `APPWRITE_PROJECT_ID` | For live integration | Appwrite project ID |
| `APPWRITE_API_KEY` | For live integration | Server-side Appwrite API key |
| `APPWRITE_PUSH_PROVIDER_ID` | For push | Appwrite Web Push provider ID |
| `APPWRITE_BIRD_SMS_PROVIDER_ID` | For SMS | Bird SMS provider ID |
| `BIRD_API_KEY` | Optional | Direct Bird API key fallback |
| `BIRD_SMS_ORIGINATOR` | Optional | SMS sender name; default: `HIMMAT` |
| `APPWRITE_BIRD_EMAIL_PROVIDER_ID` | Optional | Bird email provider ID |
| `MAP_TILE_URL` | No | Custom map tile URL |
| `NOMINATIM_BASE_URL` | No | Reverse geocoding endpoint |

### Frontend — `frontend/.env.local`

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes | Backend API base URL |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | For Appwrite | Appwrite endpoint |
| `NEXT_PUBLIC_APPWRITE_PROJECT_ID` | For Appwrite | Appwrite project ID |
| `NEXT_PUBLIC_APPWRITE_PUSH_PROVIDER_ID` | For push | Web Push provider ID |
| `NEXT_PUBLIC_MAP_TILE_URL` | No | Custom map tile URL |
| `NEXT_PUBLIC_MAP_ATTRIBUTION` | No | Map tile attribution |
| `NOMINATIM_BASE_URL` | No | Reverse geocoding endpoint |

**Security note:** Never expose server-side API keys or secrets through `NEXT_PUBLIC_` environment variables. Keep backend credentials in the backend environment.

---

## Connecting External Services

### Appwrite Setup

1. Create a project through [Appwrite Cloud](https://cloud.appwrite.io/).
2. Copy the Project ID into the frontend and backend environment files.
3. Navigate to **Overview → API Keys** and create a server-side API key with the required Messaging permissions.
4. Navigate to **Messaging → Providers** and configure a Web Push provider.
5. Configure the Bird SMS provider and obtain its provider ID.
6. Optionally configure an email provider.
7. Add the corresponding provider IDs to the backend environment.

### OpenStreetMap Configuration

HIMMAT uses the standard OpenStreetMap tile server by default:

```env
NEXT_PUBLIC_MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
```

For a custom tile provider, configure:

```env
NEXT_PUBLIC_MAP_TILE_URL=<YOUR_TILE_URL>
NEXT_PUBLIC_MAP_ATTRIBUTION=<YOUR_ATTRIBUTION>
```

Ensure that the selected tile provider's usage policy and attribution requirements are followed.

---

## Project Structure

```text
HIMMAT/
│
├── frontend/
│   ├── public/
│   │   └── sw.js
│   ├── src/
│   ├── package.json
│   └── .env.local
│
├── backend/
│   ├── app/
│   ├── tests/
│   ├── requirements.txt
│   └── .env
│
└── README.md
```

*The structure above illustrates the main application layout. Individual modules may vary as development progresses.*

---

## Development & Testing

The application includes a development mock mode to support testing without immediately connecting production credentials.

### Backend Validation

```bash
pytest tests -v
```

The current project documentation reports 22 unit and integration tests.

### Frontend Validation

```bash
npx tsc --noEmit
npm run build
```

### Local Application

| Service | URL |
|---|---|
| Frontend Dashboard | `http://localhost:3000/dashboard` |
| Backend API | `http://localhost:8000` |
| API Documentation | `http://localhost:8000/docs` |

---

## Important Implementation Considerations

- Voice monitoring is limited to explicitly activated safety sessions.
- Browser microphone access depends on user permission and browser capabilities.
- Background audio capture may be interrupted by browser or operating-system restrictions.
- AI-generated acoustic and linguistic scores are supporting signals, not definitive proof of danger.
- Emergency escalation should be based on the risk evaluation workflow, not a single voice-analysis result.
- Production deployment requires valid external-service credentials and end-to-end testing.

---

## Project Status

HIMMAT is under active development.

The development environment supports mock integrations, allowing individual components to be tested before production services are configured.

Production readiness requires verification of external integrations, browser-specific PWA behavior, emergency-message delivery, and the reliability of the voice-analysis and risk-evaluation pipeline.

---

<p align="center">
  <strong>HIMMAT</strong>
  <br />
  <sub>Building technology for safer spaces.</sub>
</p>

# D2 Voice Intelligence Module – Architecture & Integration Plan

## 1. Existing Architecture Overview

### Frontend
- **Framework**: Next.js 15.5.29 with React 19.3.1.
- **Router**: Next.js App Router (`frontend/app`).
- **Existing Routes**:
  - `frontend/app/page.tsx`: Landing / root redirect to `/dashboard`.
  - `frontend/app/auth/page.tsx`: Authentication screen (Mock login / signup).
  - `frontend/app/dashboard/page.tsx`: Safety Mode Dashboard.
- **Styling**: Tailwind CSS 3.4.19 with custom design system tokens in `frontend/tailwind.config.ts`.
- **Existing UI Components**:
  - `frontend/components/ui/Button.tsx`: Button component with variants (`primary`, `secondary`, `outline`, `ghost`, `danger`).
  - `frontend/components/ui/Card.tsx`: Card component with variants (`elevated`, `outlined`, `active`, `flat`).
  - `frontend/components/ui/StatusBadge.tsx`: Badge with variants (`active`, `inactive`, `warning`, `info`, `danger`).
  - `frontend/components/ui/BrandLogo.tsx`: SVG brand logo.
  - `frontend/components/layout/Header.tsx`, `Sidebar.tsx`.
  - `frontend/components/dashboard/SafetyModeCard.tsx`, `StatsCard.tsx`, `EmergencyContacts.tsx`, `SafetyTips.tsx`, `WelcomeSection.tsx`.
- **Authentication**: `frontend/lib/auth-storage.ts` using localStorage mock user profiles (`MOCK_USER`).
- **Existing State & Types**: `frontend/types/hershield.ts` defining `MonitoringStatus`, `SafetyModeStatus`, `SafetySessionState`.
- **Existing Safety Mode Card**: Currently contains mock indicators for `voiceMonitoring` (`{ label: 'Microphone', detail: 'Active · Simulated audio check', isMock: true, active: boolean }`).

### Backend
- **Framework**: FastAPI (v0.121.3) running on Python 3.12.10.
- **Application Structure**:
  - `backend/app/main.py`: Entry point with CORS middleware and `/health` route.
  - `backend/app/config.py`: Pydantic BaseSettings loading from `backend/.env`.
  - `backend/app/database.py`: SQLAlchemy session and PostgreSQL connection check.
  - `backend/app/shared/firebase.py`: Firebase Admin initialization helper.
- **Requirements**: Contains base requirements; `openai-whisper`, `torch`, `transformers`, `librosa`, `scipy`, `numpy`, `python-multipart` are installed in the Python environment.

### Contracts & Shared Protocols
- `contracts/voice.schema.json`: Base voice intelligence schema requiring `session_id`.
- `contracts/session.schema.json`: D1 safety session schema (`session_id`, `status`).
- `contracts/risk.schema.json`: D3 risk assessment schema (`session_id`, `risk_score`).

---

## 2. Files That D2 Can Safely Modify & Create

### Files D2 Can Create (Isolated Module Folders)
1. **Frontend**:
   - `frontend/features/voice-intelligence/components/MicrophonePermission.tsx`
   - `frontend/features/voice-intelligence/components/AudioRecorder.tsx`
   - `frontend/features/voice-intelligence/components/RecordingIndicator.tsx`
   - `frontend/features/voice-intelligence/components/AudioProcessingStatus.tsx`
   - `frontend/features/voice-intelligence/components/TranscriptionPreview.tsx`
   - `frontend/features/voice-intelligence/components/VoiceAnalysisResult.tsx`
   - `frontend/features/voice-intelligence/components/VoiceModuleContainer.tsx`
   - `frontend/features/voice-intelligence/hooks/useAudioRecorder.ts`
   - `frontend/features/voice-intelligence/services/voiceApi.ts`
   - `frontend/features/voice-intelligence/types/voice.ts`
   - `frontend/features/voice-intelligence/utils/audioCodec.ts`
2. **Backend**:
   - `backend/app/modules/voice/__init__.py`
   - `backend/app/modules/voice/config.py`
   - `backend/app/modules/voice/schemas.py`
   - `backend/app/modules/voice/router.py`
   - `backend/app/modules/voice/service.py`
   - `backend/app/modules/voice/providers/base.py`
   - `backend/app/modules/voice/providers/mock_provider.py`
   - `backend/app/modules/voice/providers/whisper_provider.py`
   - `backend/app/modules/voice/nlp/classifier.py`
   - `backend/app/modules/voice/nlp/mock_classifier.py`
   - `backend/app/modules/voice/acoustic/feature_extractor.py`
   - `backend/app/modules/voice/utils/audio_validation.py`
   - `backend/app/modules/voice/tests/test_voice_api.py`
   - `backend/app/modules/voice/tests/test_mock_stt.py`
   - `backend/app/modules/voice/tests/test_audio_validation.py`
   - `backend/app/modules/voice/tests/test_acoustic.py`

### Files D2 Can Safely Modify (Minimal Non-Breaking Changes)
1. `backend/app/main.py`: Include `voice_router` under `/api/v1/voice`.
2. `backend/requirements.txt`: Add `openai-whisper`, `librosa`, `scipy`, `transformers`, `torch`, `python-multipart`.
3. `frontend/components/dashboard/SafetyModeCard.tsx`: Allow rendering D2's real-time voice capture indicator and monitoring panel when active.
4. `frontend/app/dashboard/page.tsx`: Connect active safety session to voice capture module without breaking D1 session logic or D3 mock placeholders.

---

## 3. Files D2 Should NOT Modify

- `frontend/components/auth/*` and `frontend/app/auth/*` (D1 Auth / Onboarding ownership)
- `frontend/lib/auth-storage.ts` (Shared session storage)
- `backend/app/database.py` and `backend/app/shared/firebase.py` (Shared DB / Auth infrastructure)
- `contracts/session.schema.json`, `contracts/risk.schema.json`, `contracts/alert.schema.json` (D1 / D3 contracts)

---

## 4. Existing Reusable Components & UI Patterns

- `Button` (`@/components/ui/Button`): Supports sizes, disabled states, loading spinners, variants.
- `Card` (`@/components/ui/Card`): Provides container styling for the Voice Panel.
- `StatusBadge` (`@/components/ui/StatusBadge`): Visual status display for recording, transcribing, analyzing, and completed states.
- Colors and typography defined in `tailwind.config.ts` (e.g., `brand-pink`, `primary`, `danger`, `on-surface-variant`, etc.).

---

## 5. Proposed D2 Module Architecture

### Frontend Architecture
- `useAudioRecorder`: Custom React hook managing:
  - Microphone permissions via `navigator.mediaDevices.getUserMedia`.
  - Browser codec support check with `MediaRecorder.isTypeSupported('audio/webm;codecs=opus')` / `audio/mp4`.
  - Audio chunk slice (e.g. 5-second windows) when Safety Mode is active.
  - Page visibility listener (`visibilitychange`) to pause or warn if PWA background suspension occurs.
  - Track termination listeners (`ended` event on MediaStreamTrack).
  - Safe error handling and upload to `/api/v1/voice/analyze`.
- UI Components:
  - `MicrophonePermission`: Explains safety rationale and requests consent explicitly.
  - `RecordingIndicator`: Pulsing active indicator reflecting live state.
  - `AudioProcessingStatus`: Visual feedback for IDLE, RECORDING, UPLOADING, TRANSCRIBING, ANALYZING, COMPLETED, ERROR, INTERRUPTED.
  - `TranscriptionPreview`: Displays transcribed text, detected language, timestamp, and machine-generated notice.
  - `VoiceAnalysisResult`: Previews category and acoustic metrics.

### Backend Architecture
- **Provider Pattern**:
  - `BaseSTTProvider`: Interface defining `async transcribe(audio_bytes: bytes, filename: str, language: Optional[str] = None) -> STTResult`.
  - `MockSTTProvider`: Returns deterministic transcriptions for Phase 1 verification and tests.
  - `WhisperSTTProvider`: Uses `openai-whisper` for multilingual transcription in Phase 2.
- **NLP Classifier Head**:
  - `MockDistressClassifier`: Contextual heuristics/mock for Phase 1 & 2 development.
  - `IndicBERTClassifier`: PyTorch / Hugging Face pipeline for `ai4bharat/indic-bert`.
- **Acoustic Extractor**:
  - `AcousticFeatureExtractor`: `librosa` calculations for F0 (pitch), RMS energy, ZCR, spectral centroid, speech duration.
- **Audio Validation**:
  - File size limits (max 10MB per chunk), allowed MIME types (`audio/webm`, `audio/wav`, `audio/ogg`, `audio/mp4`, `audio/x-m4a`), non-empty payload checks, duration verification.
  - Automatic temp file cleanup with `tempfile.NamedTemporaryFile` context management.

---

## 6. Dependencies

- **Frontend**: All required dependencies (`react`, `react-dom`, `next`, `lucide-react`, `tailwindcss`) are already installed.
- **Backend**:
  - `openai-whisper` (Installed)
  - `torch`, `transformers` (Installed)
  - `librosa`, `scipy`, `numpy` (Installed)
  - `python-multipart` (Installed)
  - `httpx`, `pytest` (Installed)

---

## 7. API Integration Strategy

### Endpoint Contract: `POST /api/v1/voice/analyze`
**Form-Data Request**:
- `audio`: UploadFile (audio/webm, audio/wav, etc.)
- `session_id`: str (required)
- `language`: str (optional, e.g. "en", "hi")
- `chunk_sequence`: int (optional, default 0)

**Phase 1 Response**:
```json
{
  "session_id": "session_123",
  "transcript": "Please leave me alone",
  "detected_language": "en",
  "text_distress_score": null,
  "acoustic_distress_score": null,
  "context_category": "unclassified",
  "analysis_confidence": null,
  "processing_status": "transcribed",
  "timestamp": "2026-11-28T14:45:00Z"
}
```

**Phase 2 Response (Unified Evidence Fusion for D3)**:
```json
{
  "session_id": "session_123",
  "transcript": "Please leave me alone",
  "detected_language": "en",
  "text_analysis": {
    "category": "ASSERTIVE_BOUNDARY",
    "distress_score": null,
    "confidence": 0.85,
    "model_status": "indicbert_experimental"
  },
  "acoustic_analysis": {
    "features": {
      "mean_pitch": 210.4,
      "pitch_variation": 32.1,
      "rms_energy": 0.045,
      "zero_crossing_rate": 0.082,
      "speech_duration": 4.8
    },
    "distress_score": null,
    "model_status": "features_only"
  },
  "processing_status": "completed",
  "timestamp": "2026-11-28T14:45:00Z"
}
```

"""Unit and integration tests for Voice Intelligence API."""

import io
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_voice_analyze_success(monkeypatch):
    """Test successful voice upload and analysis with mock STT."""
    from app.modules.voice.config import voice_config
    monkeypatch.setattr(voice_config, "stt_provider", "mock")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Create a dummy audio byte stream
        fake_audio = io.BytesIO(b"RIFF....WAVEfmt ....data" + b"\x00" * 100)
        files = {
            "audio": ("sample_test.wav", fake_audio, "audio/wav")
        }
        data = {
            "session_id": "session_test_123",
            "language": "en",
            "chunk_sequence": 0
        }

        response = await client.post("/api/v1/voice/analyze", files=files, data=data)
        assert response.status_code == 200
        result = response.json()

        assert result["session_id"] == "session_test_123"
        assert "transcript" in result
        assert result["processing_status"] == "completed"
        assert result["text_distress_score"] is None
        assert result["acoustic_distress_score"] is None
        assert result["context_category"] == "ASSERTIVE_BOUNDARY"
        assert result["text_analysis"]["category"] == "ASSERTIVE_BOUNDARY"
        assert "features" in result["acoustic_analysis"]


@pytest.mark.anyio
async def test_voice_analyze_missing_session_id():
    """Test rejection when session_id is missing or empty."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        fake_audio = io.BytesIO(b"RIFF....WAVEfmt ....data" + b"\x00" * 100)
        files = {
            "audio": ("sample_test.wav", fake_audio, "audio/wav")
        }
        data = {
            "session_id": "   ",
        }

        response = await client.post("/api/v1/voice/analyze", files=files, data=data)
        assert response.status_code == 400
        assert "Session ID is required" in response.json()["detail"]


@pytest.mark.anyio
async def test_voice_analyze_empty_audio():
    """Test rejection when audio file is empty."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        fake_audio = io.BytesIO(b"")
        files = {
            "audio": ("empty.wav", fake_audio, "audio/wav")
        }
        data = {
            "session_id": "session_test_123"
        }

        response = await client.post("/api/v1/voice/analyze", files=files, data=data)
        assert response.status_code == 400
        assert "empty or corrupted" in response.json()["detail"]


@pytest.mark.anyio
async def test_voice_analyze_unsupported_media_type():
    """Test rejection of unsupported file types."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        fake_doc = io.BytesIO(b"This is a text file, not audio.")
        files = {
            "audio": ("malicious.txt", fake_doc, "text/plain")
        }
        data = {
            "session_id": "session_test_123"
        }

        response = await client.post("/api/v1/voice/analyze", files=files, data=data)
        assert response.status_code == 415
        assert "Unsupported audio type" in response.json()["detail"]

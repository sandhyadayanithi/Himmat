"""Tests for Mock STT provider."""

import pytest
from app.modules.voice.providers.mock_provider import MockSTTProvider


@pytest.mark.anyio
async def test_mock_stt_provider_transcription():
    provider = MockSTTProvider(default_transcript="Please help me")
    result = await provider.transcribe("non_existent_audio.wav", language="en")
    assert result.transcript == "Please help me"
    assert result.detected_language == "en"
    assert result.provider_name == "mock"

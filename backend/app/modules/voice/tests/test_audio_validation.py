"""Tests for audio validation utilities."""

import pytest
from fastapi import HTTPException
from app.modules.voice.utils.audio_validation import validate_language, validate_session_id


def test_validate_session_id():
    assert validate_session_id("abc-123") == "abc-123"
    with pytest.raises(HTTPException) as exc_info:
        validate_session_id("")
    assert exc_info.value.status_code == 400

    with pytest.raises(HTTPException) as exc_info_whitespace:
        validate_session_id("   ")
    assert exc_info_whitespace.value.status_code == 400


def test_validate_language():
    for code in ["en", "hi", "ta", "te", "ml", "kn"]:
        assert validate_language(code) == code
    assert validate_language("auto") is None
    assert validate_language(None) is None

    with pytest.raises(HTTPException) as exc_info:
        validate_language("fr")
    assert exc_info.value.status_code == 400
    assert "Unsupported language" in exc_info.value.detail

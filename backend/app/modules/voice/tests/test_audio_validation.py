"""Tests for audio validation utilities."""

import pytest
from fastapi import HTTPException
from app.modules.voice.utils.audio_validation import validate_session_id


def test_validate_session_id():
    assert validate_session_id("abc-123") == "abc-123"
    with pytest.raises(HTTPException) as exc_info:
        validate_session_id("")
    assert exc_info.value.status_code == 400

    with pytest.raises(HTTPException) as exc_info_whitespace:
        validate_session_id("   ")
    assert exc_info_whitespace.value.status_code == 400

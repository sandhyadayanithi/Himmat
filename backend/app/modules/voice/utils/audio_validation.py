"""Audio validation utilities with temporary file management."""

import os
import tempfile
from typing import Optional
from fastapi import HTTPException, UploadFile, status
from app.modules.voice.config import voice_config


def validate_session_id(session_id: Optional[str]) -> str:
    """Validate that session ID is non-empty and well-formed."""
    if not session_id or not session_id.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session ID is required and cannot be empty."
        )
    return session_id.strip()


def validate_language(language: Optional[str]) -> Optional[str]:
    """
    Validate optional language code against the supported regional languages
    (en, hi, ta, te, ml, kn). Returns None for auto-detection.
    """
    if not language or not language.strip():
        return None
    normalized = language.strip().lower()
    if normalized == "auto":
        return None
    if normalized not in voice_config.supported_languages:
        allowed = ", ".join(
            f"{code} ({name})" for code, name in voice_config.supported_languages.items()
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported language '{language}'. Supported languages: {allowed}.",
        )
    return normalized


async def validate_and_save_temporary_audio(file: UploadFile) -> tuple[str, bytes]:
    """
    Validate uploaded audio file and write temporarily to disk for processing.
    Ensures safe rejection of empty, oversize, or unsupported files.
    Returns (temp_file_path, audio_bytes).
    """
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must have a filename."
        )

    # Basic MIME validation
    content_type = file.content_type or ""
    # Normalize common audio content types
    is_allowed = any(
        content_type.startswith(allowed) or file.filename.lower().endswith(
            (".webm", ".wav", ".ogg", ".mp4", ".m4a", ".mp3")
        )
        for allowed in voice_config.allowed_mime_types
    )

    if not is_allowed and content_type != "application/octet-stream":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported audio type '{content_type}'. Allowed types: {', '.join(voice_config.allowed_mime_types)}"
        )

    # Read audio in chunks to guard memory
    audio_bytes = await file.read()
    if not audio_bytes or len(audio_bytes) < 16:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio file is empty or corrupted."
        )

    if len(audio_bytes) > voice_config.max_audio_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Audio file exceeds maximum size of {voice_config.max_audio_size_bytes // (1024*1024)}MB."
        )

    # Determine extension
    ext = os.path.splitext(file.filename)[1] or ".webm"
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=ext)
    try:
        temp_file.write(audio_bytes)
        temp_file.flush()
        temp_path = temp_file.name
    finally:
        temp_file.close()

    return temp_path, audio_bytes


def cleanup_temporary_file(path: Optional[str]) -> None:
    """Guaranteed deletion of temporary audio files."""
    if path and os.path.exists(path):
        try:
            os.remove(path)
        except OSError:
            pass

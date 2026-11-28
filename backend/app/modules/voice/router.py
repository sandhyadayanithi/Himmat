"""FastAPI router for Voice Intelligence module."""

from typing import Optional
from fastapi import APIRouter, File, Form, UploadFile, status
from app.modules.voice.schemas import VoiceAnalyzeResponse
from app.modules.voice.service import voice_service

router = APIRouter(prefix="/api/v1/voice", tags=["Voice Intelligence"])


@router.post(
    "/analyze",
    response_model=VoiceAnalyzeResponse,
    status_code=status.HTTP_200_OK,
    summary="Process and analyze audio chunk for safety monitoring",
    description="Accepts an audio file and active session ID, validates input, transcribes speech, and extracts safety indicators."
)
async def analyze_voice_chunk(
    audio: UploadFile = File(..., description="Audio file payload (webm, wav, etc.)"),
    session_id: str = Form(..., description="Active Safety Mode session ID"),
    language: Optional[str] = Form(None, description="Optional ISO language code, e.g. en, hi"),
    chunk_sequence: Optional[int] = Form(0, description="Optional chunk sequence index"),
) -> VoiceAnalyzeResponse:
    """Handle audio upload and safety analysis."""
    return await voice_service.process_voice_chunk(
        audio_file=audio,
        session_id=session_id,
        language=language,
        chunk_sequence=chunk_sequence,
    )

import { VoiceAnalyzeResponse } from '../types/voice';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function sendAudioChunkForAnalysis(
  audioBlob: Blob,
  sessionId: string,
  chunkSequence: number = 0,
  language?: string
): Promise<VoiceAnalyzeResponse> {
  const formData = new FormData();
  // Provide appropriate extension
  const extension = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
  formData.append('audio', audioBlob, `chunk_${chunkSequence}.${extension}`);
  formData.append('session_id', sessionId);
  formData.append('chunk_sequence', chunkSequence.toString());
  if (language) {
    formData.append('language', language);
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/voice/analyze`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errorDetail = 'Audio analysis request failed';
    try {
      const errJson = await response.json();
      if (errJson.detail) {
        errorDetail = typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
      }
    } catch {
      errorDetail = `HTTP ${response.status}: ${response.statusText}`;
    }
    throw new Error(errorDetail);
  }

  return response.json();
}

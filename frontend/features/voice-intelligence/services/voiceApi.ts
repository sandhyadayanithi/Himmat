import { VoiceAnalyzeResponse } from '../types/voice';
import { getApiBaseUrl } from '@/lib/api-base-url';

export async function sendAudioChunkForAnalysis(
  audioBlob: Blob,
  sessionId: string,
  chunkSequence: number = 0,
  language?: string
): Promise<VoiceAnalyzeResponse> {
  const apiBaseUrl = getApiBaseUrl();
  const formData = new FormData();
  const extension = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
  formData.append('audio', audioBlob, `chunk_${chunkSequence}.${extension}`);
  formData.append('session_id', sessionId);
  formData.append('chunk_sequence', chunkSequence.toString());
  if (language) {
    formData.append('language', language);
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/v1/voice/analyze`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error(
      `Cannot reach Himmat backend at ${apiBaseUrl}. Ensure FastAPI is running and reachable.`
    );
  }

  if (!response.ok) {
    let errorDetail = 'Audio analysis request failed';
    try {
      const errJson = await response.json();
      if (errJson.detail) {
        errorDetail =
          typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
      }
    } catch {
      errorDetail = `HTTP ${response.status}: ${response.statusText}`;
    }
    throw new Error(errorDetail);
  }

  return response.json();
}

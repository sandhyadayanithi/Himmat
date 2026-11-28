'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { AudioRecorderState, SupportedLanguage, VoiceAnalyzeResponse } from '../types/voice';
import { getSupportedAudioMimeType } from '../utils/audioCodec';
import { sendAudioChunkForAnalysis } from '../services/voiceApi';

interface UseAudioRecorderOptions {
  sessionId?: string;
  isSafetyActive: boolean;
  chunkDurationMs?: number; // e.g. 5000ms
  language?: SupportedLanguage;
  onTranscriptReceived?: (res: VoiceAnalyzeResponse) => void;
  onError?: (err: Error) => void;
}

export function useAudioRecorder({
  sessionId = 'session_mock_d1',
  isSafetyActive,
  chunkDurationMs = 5000,
  language = 'auto',
  onTranscriptReceived,
  onError,
}: UseAudioRecorderOptions) {
  const [recorderState, setRecorderState] = useState<AudioRecorderState>('IDLE');
  const [hasPermission, setHasPermission] = useState<boolean>(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [lastResponse, setLastResponse] = useState<VoiceAnalyzeResponse | null>(null);
  const [isInterrupted, setIsInterrupted] = useState<boolean>(false);
  const [interruptionReason, setInterruptionReason] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunkSequenceRef = useRef<number>(0);
  const activeIntervalRef = useRef<number | null>(null);
  const isUploadingRef = useRef<boolean>(false);

  // Stop recording and cleanup tracks
  const stopRecording = useCallback(() => {
    if (activeIntervalRef.current) {
      window.clearInterval(activeIntervalRef.current);
      activeIntervalRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignored
      }
    }
    mediaRecorderRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setRecorderState('IDLE');
  }, []);

  // Process a captured slice of audio
  const handleAudioChunk = useCallback(
    async (blob: Blob) => {
      if (!blob || blob.size < 100 || isUploadingRef.current) return;

      isUploadingRef.current = true;
      const seq = chunkSequenceRef.current++;
      setRecorderState('UPLOADING');

      try {
        setRecorderState('TRANSCRIBING');
        const langParam = language === 'auto' ? undefined : language;
        const result = await sendAudioChunkForAnalysis(blob, sessionId, seq, langParam);

        // Preserve previous non-empty transcript on silent chunks so UI does not flicker blank
        setLastResponse((prev) => {
          if (!result.transcript?.trim() && prev?.transcript?.trim()) {
            return {
              ...result,
              transcript: prev.transcript,
              detected_language: prev.detected_language,
              text_analysis: prev.text_analysis,
              context_category: prev.context_category,
              analysis_confidence: prev.analysis_confidence,
            };
          }
          return result;
        });

        setRecorderState(isSafetyActive ? 'RECORDING' : 'COMPLETED');
        onTranscriptReceived?.(result);
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Upload failed';
        setRecorderState('ERROR');
        onError?.(new Error(errorMsg));
      } finally {
        isUploadingRef.current = false;
      }
    },
    [sessionId, isSafetyActive, language, onTranscriptReceived, onError]
  );

  // Request explicit microphone permission
  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg = 'Microphone recording is not supported in this browser.';
      setPermissionError(msg);
      setRecorderState('ERROR');
      return false;
    }

    setRecorderState('REQUESTING_PERMISSION');
    setPermissionError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // Handle track ended (e.g. user unplugs mic or OS revokes access)
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          setIsInterrupted(true);
          setInterruptionReason('Microphone audio track was terminated by system or user.');
          stopRecording();
        };
      });

      mediaStreamRef.current = stream;
      setHasPermission(true);
      setRecorderState('IDLE');
      return true;
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : 'PermissionError';
      let message = 'Microphone permission was denied or unavailable.';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        message = 'Microphone access denied. Please grant permission in your browser.';
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        message = 'No microphone device was found.';
      }
      setPermissionError(message);
      setHasPermission(false);
      setRecorderState('ERROR');
      return false;
    }
  }, [stopRecording]);

  // Start continuous chunk capture
  const startRecording = useCallback(async () => {
    if (!isSafetyActive) return;

    let stream = mediaStreamRef.current;
    if (!stream || !stream.active) {
      const granted = await requestPermission();
      if (!granted) return;
      stream = mediaStreamRef.current;
    }

    if (!stream) return;

    const mimeType = getSupportedAudioMimeType();
    let currentChunks: Blob[] = [];

    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        currentChunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      if (currentChunks.length > 0) {
        const fullBlob = new Blob(currentChunks, { type: mimeType || 'audio/webm' });
        currentChunks = [];
        handleAudioChunk(fullBlob);
      }
    };

    recorder.start();
    setRecorderState('RECORDING');
    setIsInterrupted(false);
    setInterruptionReason(null);

    // Slice recorder on intervals to simulate continuous window processing
    activeIntervalRef.current = window.setInterval(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
        recorder.start();
      }
    }, chunkDurationMs);
  }, [isSafetyActive, requestPermission, chunkDurationMs, handleAudioChunk]);

  // Monitor Page Visibility for PWA compliance (PWA suspension limitation)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && recorderState === 'RECORDING') {
        setIsInterrupted(true);
        setInterruptionReason(
          'Background suspension: PWA audio capture is interrupted while browser tab is inactive.'
        );
        setRecorderState('INTERRUPTED');
      } else if (!document.hidden && recorderState === 'INTERRUPTED' && isSafetyActive) {
        setIsInterrupted(false);
        setInterruptionReason(null);
        setRecorderState('RECORDING');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [recorderState, isSafetyActive]);

  // Lifecycle coordination with Safety Mode status
  useEffect(() => {
    if (isSafetyActive) {
      startRecording();
    } else {
      stopRecording();
    }

    return () => {
      stopRecording();
    };
  }, [isSafetyActive, startRecording, stopRecording]);

  return {
    recorderState,
    hasPermission,
    permissionError,
    lastResponse,
    isInterrupted,
    interruptionReason,
    requestPermission,
    startRecording,
    stopRecording,
  };
}

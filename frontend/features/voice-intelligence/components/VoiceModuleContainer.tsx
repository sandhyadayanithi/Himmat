'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { SUPPORTED_LANGUAGES, SupportedLanguage, VoiceAnalyzeResponse } from '../types/voice';
import { MicrophonePermission } from './MicrophonePermission';
import { RecordingIndicator } from './RecordingIndicator';
import { AudioProcessingStatus } from './AudioProcessingStatus';
import { TranscriptionPreview } from './TranscriptionPreview';
import { VoiceAnalysisResult } from './VoiceAnalysisResult';

interface VoiceModuleContainerProps {
  isSafetyActive: boolean;
  sessionId?: string;
  onAnalysisComplete?: (response: VoiceAnalyzeResponse) => void;
}

export function VoiceModuleContainer({
  isSafetyActive,
  sessionId = 'session_mock_d1',
  onAnalysisComplete,
}: VoiceModuleContainerProps) {
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>('auto');

  const {
    recorderState,
    hasPermission,
    permissionError,
    lastResponse,
    isInterrupted,
    interruptionReason,
    requestPermission,
  } = useAudioRecorder({
    sessionId,
    isSafetyActive,
    chunkDurationMs: 3500,
    language: selectedLanguage,
    onTranscriptReceived: onAnalysisComplete,
  });

  return (
    <Card variant="outlined" className="p-4 flex flex-col gap-3 border-light-outline-variant">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light-outline-variant pb-2">
        <div className="flex items-center gap-3">
          <RecordingIndicator state={recorderState} />
          <div className="flex flex-col">
            <h3 className="text-sm font-semibold font-headline text-light-on-surface">
              Voice Intelligence Engine (D2)
            </h3>
            <span className="text-[11px] text-light-on-surface-variant font-body">
              Safety Session Audio Stream · 3.5s Sampling Window
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="voice-language-select" className="sr-only">
            Voice recognition language
          </label>
          <select
            id="voice-language-select"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value as SupportedLanguage)}
            className="text-xs font-body rounded border border-light-outline-variant bg-light-surface px-2 py-1 text-light-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          <AudioProcessingStatus
            state={recorderState}
            interruptionReason={interruptionReason}
            errorMessage={permissionError}
          />
        </div>
      </div>

      {!hasPermission && (
        <MicrophonePermission
          hasPermission={hasPermission}
          onRequestPermission={requestPermission}
          errorMessage={permissionError}
          isLoading={recorderState === 'REQUESTING_PERMISSION'}
        />
      )}

      {/* Transcription Preview Component */}
      <TranscriptionPreview
        response={lastResponse}
        isLoading={recorderState === 'UPLOADING' || recorderState === 'TRANSCRIBING'}
      />

      {/* Structured Analysis Result Component */}
      {lastResponse && <VoiceAnalysisResult response={lastResponse} />}
    </Card>
  );
}

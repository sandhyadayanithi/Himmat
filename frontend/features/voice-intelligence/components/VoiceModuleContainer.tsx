'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { MicrophonePermission } from './MicrophonePermission';
import { RecordingIndicator } from './RecordingIndicator';
import { AudioProcessingStatus } from './AudioProcessingStatus';
import { TranscriptionPreview } from './TranscriptionPreview';
import { VoiceAnalysisResult } from './VoiceAnalysisResult';

interface VoiceModuleContainerProps {
  isSafetyActive: boolean;
  sessionId?: string;
}

export function VoiceModuleContainer({
  isSafetyActive,
  sessionId = 'session_mock_d1',
}: VoiceModuleContainerProps) {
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
    chunkDurationMs: 5000,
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
              Safety Session Audio Stream · 5s Sampling Window
            </span>
          </div>
        </div>

        <AudioProcessingStatus
          state={recorderState}
          interruptionReason={interruptionReason}
          errorMessage={permissionError}
        />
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

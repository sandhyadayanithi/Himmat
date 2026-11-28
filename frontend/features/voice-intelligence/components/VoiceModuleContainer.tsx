'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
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
  const [showTechnical, setShowTechnical] = useState(false);

  const {
    recorderState,
    hasPermission,
    permissionError,
    lastResponse,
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
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-light-outline-variant pb-3">
        <div className="flex items-center gap-3">
          <RecordingIndicator state={recorderState} />
          <div className="flex flex-col">
            <h3 className="font-serif text-title-lg font-bold text-[#1E1E1E]">
              Voice Protection
            </h3>
            <span className="text-label-sm text-light-on-surface-variant font-body">
              Listens gently while Safety Mode is active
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
            className="text-xs font-body font-medium rounded-lg border-2 border-[#1E1E1E] bg-white px-2.5 py-1 text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#1E1E1E] cursor-pointer"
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
        showTechnical={showTechnical}
      />

      {/* Structured Analysis Result Component */}
      {lastResponse && (
        <VoiceAnalysisResult response={lastResponse} showTechnical={showTechnical} />
      )}

      {/* Explicit Technical Details Toggle */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowTechnical((prev) => !prev)}
          aria-expanded={showTechnical}
          className="inline-flex items-center gap-1.5 font-body text-label-sm font-semibold text-light-on-surface-variant hover:text-[#1E1E1E] cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showTechnical ? 'Hide technical diagnostics' : 'Show technical diagnostics'}</span>
          {showTechnical ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </Card>
  );
}

'use client';

import React from 'react';
import { Mic } from 'lucide-react';
import { AudioRecorderState } from '../types/voice';

interface RecordingIndicatorProps {
  state: AudioRecorderState;
}

export function RecordingIndicator({ state }: RecordingIndicatorProps) {
  const isRecording = state === 'RECORDING';
  const isProcessing = state === 'UPLOADING' || state === 'TRANSCRIBING' || state === 'ANALYZING';

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex items-center justify-center">
        {isRecording && (
          <span className="absolute inline-flex h-full w-full rounded-full bg-error opacity-75 animate-ping" />
        )}
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center ${
            isRecording
              ? 'bg-error text-white'
              : isProcessing
              ? 'bg-secondary text-white'
              : 'bg-light-surface-container text-light-on-surface-variant'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="flex flex-col">
        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-light-on-surface">
          {state}
        </span>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AudioRecorderState } from '../types/voice';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface AudioProcessingStatusProps {
  state: AudioRecorderState;
  interruptionReason?: string | null;
  errorMessage?: string | null;
}

export function AudioProcessingStatus({
  state,
  interruptionReason,
  errorMessage,
}: AudioProcessingStatusProps) {
  const isActive = state === 'RECORDING' || state === 'COMPLETED';
  let label = state.toString();

  switch (state) {
    case 'RECORDING':
      label = 'Recording Live';
      break;
    case 'UPLOADING':
    case 'TRANSCRIBING':
    case 'ANALYZING':
      label = state;
      break;
    case 'COMPLETED':
      label = 'Processed';
      break;
    case 'INTERRUPTED':
      label = 'Interrupted';
      break;
    case 'ERROR':
      label = 'Error';
      break;
    case 'IDLE':
    default:
      label = 'Standby';
      break;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <StatusBadge variant={isActive ? 'active' : 'inactive'}>{label}</StatusBadge>
        {(state === 'UPLOADING' || state === 'TRANSCRIBING' || state === 'ANALYZING') && (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-light-on-surface-variant" />
        )}
        {state === 'COMPLETED' && (
          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
        )}
      </div>

      {state === 'INTERRUPTED' && interruptionReason && (
        <div className="flex items-center gap-1.5 text-xs text-warning bg-warning/10 p-2 rounded border border-warning/20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{interruptionReason}</span>
        </div>
      )}

      {state === 'ERROR' && errorMessage && (
        <div className="flex items-center gap-1.5 text-xs text-error bg-error/10 p-2 rounded border border-error/20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}

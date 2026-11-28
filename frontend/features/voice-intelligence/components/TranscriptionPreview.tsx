'use client';

import React from 'react';
import { MessageSquare, Globe, Clock, Bot } from 'lucide-react';
import { VoiceAnalyzeResponse } from '../types/voice';

interface TranscriptionPreviewProps {
  response: VoiceAnalyzeResponse | null;
  isLoading?: boolean;
}

export function TranscriptionPreview({ response, isLoading }: TranscriptionPreviewProps) {
  if (isLoading && !response) {
    return (
      <div className="rounded-md border border-light-outline-variant bg-light-surface p-3 flex flex-col gap-2 animate-pulse">
        <div className="h-4 bg-light-surface-container rounded w-1/3" />
        <div className="h-6 bg-light-surface-container rounded w-3/4" />
      </div>
    );
  }

  if (!response || !response.transcript) {
    return (
      <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-3 text-center">
        <p className="text-xs text-light-on-surface-variant font-body">
          No voice input captured yet. Speak while Safety Mode is active.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-light-outline-variant bg-light-surface p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-light-on-surface-variant border-b border-light-outline-variant pb-1.5">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-primary" />
          <span className="font-semibold text-light-on-surface">Live Transcription</span>
        </div>
        <div className="flex items-center gap-2">
          {response.detected_language && (
            <span className="flex items-center gap-1 font-mono text-[11px] bg-light-surface-container px-1.5 py-0.5 rounded">
              <Globe className="w-3 h-3" />
              {response.detected_language.toUpperCase()}
            </span>
          )}
          <span className="flex items-center gap-1 font-mono text-[11px]">
            <Clock className="w-3 h-3" />
            {new Date(response.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        </div>
      </div>

      <div className="text-sm font-body text-light-on-surface bg-light-surface-container-low p-2.5 rounded border border-light-outline-variant">
        &ldquo;{response.transcript}&rdquo;
      </div>

      <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant font-mono">
        <span className="flex items-center gap-1">
          <Bot className="w-3 h-3" />
          Machine-generated transcription
        </span>
        <span>Status: {response.processing_status}</span>
      </div>
    </div>
  );
}

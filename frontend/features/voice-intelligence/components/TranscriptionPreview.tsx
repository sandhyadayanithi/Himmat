'use client';

import React from 'react';
import { MessageSquare, Globe, Clock, Bot } from 'lucide-react';
import { VoiceAnalyzeResponse } from '../types/voice';

interface TranscriptionPreviewProps {
  response: VoiceAnalyzeResponse | null;
  isLoading?: boolean;
  showTechnical?: boolean;
}

export function TranscriptionPreview({
  response,
  isLoading,
  showTechnical = false,
}: TranscriptionPreviewProps) {
  if (isLoading && !response) {
    return (
      <div className="rounded-xl border-2 border-[#1E1E1E] bg-white p-3.5 flex flex-col gap-2 animate-pulse">
        <div className="h-4 bg-light-surface-container rounded w-1/3" />
        <div className="h-6 bg-light-surface-container rounded w-3/4" />
      </div>
    );
  }

  if (!response || !response.transcript) {
    return (
      <div className="rounded-xl border-2 border-dashed border-light-outline-variant bg-light-surface-container-low p-4 text-center">
        <p className="text-body-md text-light-on-surface-variant font-body">
          No speech heard yet. Start Safety Mode and speak normally.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border-2 border-[#1E1E1E] bg-white p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between text-xs text-light-on-surface-variant border-b border-light-outline-variant pb-2">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[#1E1E1E]" />
          <span className="font-semibold text-[#1E1E1E]">Heard Speech</span>
        </div>
        <div className="flex items-center gap-2">
          {response.detected_language && (
            <span className="flex items-center gap-1 font-mono text-[11px] bg-pastel-lavender border border-[#1E1E1E] text-[#1E1E1E] px-2 py-0.5 rounded-full font-medium">
              <Globe className="w-3 h-3" />
              {response.detected_language.toUpperCase()}
            </span>
          )}
          <span className="flex items-center gap-1 font-mono text-[11px]">
            <Clock className="w-3 h-3" />
            {new Date(response.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>
      </div>

      <div className="text-body-md font-body text-[#1E1E1E] bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
        &ldquo;{response.transcript}&rdquo;
      </div>

      {showTechnical && (
        <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant font-mono pt-1">
          <span className="flex items-center gap-1">
            <Bot className="w-3 h-3" />
            Machine-generated transcription
          </span>
          <span>Status: {response.processing_status}</span>
        </div>
      )}
    </div>
  );
}

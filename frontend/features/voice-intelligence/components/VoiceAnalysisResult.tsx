'use client';

import React from 'react';
import { Activity, ShieldAlert, Cpu } from 'lucide-react';
import { VoiceAnalyzeResponse } from '../types/voice';

interface VoiceAnalysisResultProps {
  response: VoiceAnalyzeResponse | null;
}

export function VoiceAnalysisResult({ response }: VoiceAnalysisResultProps) {
  if (!response) return null;

  const textAnalysis = response.text_analysis;
  const acousticAnalysis = response.acoustic_analysis;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
      {/* Contextual Category Preview */}
      <div className="rounded border border-light-outline-variant bg-light-surface p-2.5 flex flex-col gap-1">
        <div className="flex items-center justify-between text-light-on-surface-variant">
          <span className="flex items-center gap-1 font-medium text-light-on-surface">
            <ShieldAlert className="w-3.5 h-3.5 text-secondary" />
            Context Category
          </span>
          <span className="font-mono text-[10px] uppercase bg-light-surface-container px-1 rounded">
            {textAnalysis?.model_status || 'mock'}
          </span>
        </div>
        <div className="font-mono font-semibold text-light-on-surface mt-0.5">
          {textAnalysis?.category || response.context_category || 'UNCLASSIFIED'}
        </div>
        <p className="text-[10px] text-light-on-surface-variant">
          {textAnalysis?.confidence !== null && textAnalysis?.confidence !== undefined
            ? `Confidence: ${(textAnalysis.confidence * 100).toFixed(0)}%`
            : 'Pretrained contextual signal for D3 Risk Fusion'}
        </p>
      </div>

      {/* Acoustic Metrics Preview */}
      <div className="rounded border border-light-outline-variant bg-light-surface p-2.5 flex flex-col gap-1">
        <div className="flex items-center justify-between text-light-on-surface-variant">
          <span className="flex items-center gap-1 font-medium text-light-on-surface">
            <Activity className="w-3.5 h-3.5 text-primary" />
            Acoustic Features
          </span>
          <span className="font-mono text-[10px] uppercase bg-light-surface-container px-1 rounded">
            {acousticAnalysis?.model_status || 'features'}
          </span>
        </div>
        <div className="font-mono text-[11px] text-light-on-surface flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
          <span>Pitch: {acousticAnalysis?.features.mean_pitch ? `${Math.round(acousticAnalysis.features.mean_pitch)} Hz` : 'N/A'}</span>
          <span>RMS: {acousticAnalysis?.features.rms_energy !== null && acousticAnalysis?.features.rms_energy !== undefined ? acousticAnalysis.features.rms_energy.toFixed(3) : 'N/A'}</span>
          <span>ZCR: {acousticAnalysis?.features.zero_crossing_rate !== null && acousticAnalysis?.features.zero_crossing_rate !== undefined ? acousticAnalysis.features.zero_crossing_rate.toFixed(3) : 'N/A'}</span>
          {acousticAnalysis?.features.speech_activity_ratio !== null && acousticAnalysis?.features.speech_activity_ratio !== undefined && (
            <span>Activity: {Math.round(acousticAnalysis.features.speech_activity_ratio * 100)}%</span>
          )}
        </div>
        <p className="text-[10px] text-light-on-surface-variant flex items-center gap-1">
          <Cpu className="w-3 h-3" />
          Raw acoustic indicators (not proof of distress alone)
        </p>
      </div>
    </div>
  );
}

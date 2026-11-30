'use client';

import React from 'react';
import { Activity, ShieldAlert, Cpu } from 'lucide-react';
import { VoiceAnalyzeResponse } from '../types/voice';

interface VoiceAnalysisResultProps {
  response: VoiceAnalyzeResponse | null;
  showTechnical?: boolean;
}

function toFriendlyContext(
  category?: string | null,
  rms?: number | null,
  meanPitch?: number | null,
  activityRatio?: number | null
): {
  label: string;
  toneClass: string;
} {
  const normalized = (category || '').toUpperCase();
  if (normalized.includes('DISTRESS') || normalized.includes('EMERGENCY') || normalized.includes('THREAT')) {
    return { label: 'Possible distress heard', toneClass: 'bg-danger-tint text-on-danger' };
  }
  if (normalized.includes('ASSERTIVE') || normalized.includes('BOUNDARY') || normalized.includes('CONFLICT')) {
    return { label: 'Assertive or tense tone', toneClass: 'bg-pastel-butter text-[#1E1E1E]' };
  }
  const hasAcousticStress =
    (rms !== null && rms !== undefined && rms > 0.05) ||
    (meanPitch !== null &&
      meanPitch !== undefined &&
      meanPitch > 235 &&
      (activityRatio ?? 0) > 0.2);
  if (hasAcousticStress) {
    return { label: 'Elevated vocal stress', toneClass: 'bg-pastel-butter text-[#1E1E1E]' };
  }
  if (!normalized || normalized === 'UNKNOWN' || normalized === 'UNCLASSIFIED') {
    return { label: 'Listening / No clear speech', toneClass: 'bg-light-surface-container text-light-on-surface-variant' };
  }
  return { label: 'Calm conversation', toneClass: 'bg-pastel-mint text-[#1E1E1E]' };
}

export function VoiceAnalysisResult({
  response,
  showTechnical = false,
}: VoiceAnalysisResultProps) {
  if (!response) return null;

  const textAnalysis = response.text_analysis;
  const acousticAnalysis = response.acoustic_analysis;
  const rawCategory = textAnalysis?.category || response.context_category || 'UNCLASSIFIED';
  const friendly = toFriendlyContext(
    rawCategory,
    acousticAnalysis?.features?.rms_energy,
    acousticAnalysis?.features?.mean_pitch,
    acousticAnalysis?.features?.speech_activity_ratio
  );

  if (!showTechnical) {
    return (
      <div className="flex items-center justify-between rounded-xl border-2 border-[#1E1E1E] bg-light-surface-container-low px-3.5 py-2.5 text-body-md">
        <span className="flex items-center gap-2 font-body font-medium text-[#1E1E1E]">
          <ShieldAlert className="w-4 h-4" />
          Voice Context
        </span>
        <span
          className={`px-3 py-0.5 rounded-full border border-[#1E1E1E] font-body text-label-sm font-semibold ${friendly.toneClass}`}
        >
          {friendly.label}
        </span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
      {/* Contextual Category Technical View */}
      <div className="rounded-xl border border-[#1E1E1E]/40 bg-white p-3 flex flex-col gap-1">
        <div className="flex items-center justify-between text-light-on-surface-variant">
          <span className="flex items-center gap-1 font-medium text-[#1E1E1E]">
            <ShieldAlert className="w-3.5 h-3.5 text-secondary" />
            Context Category
          </span>
          <span className="font-mono text-[10px] uppercase bg-light-surface-container px-1.5 py-0.5 rounded">
            {textAnalysis?.model_status || 'mock'}
          </span>
        </div>
        <div className="font-mono font-semibold text-[#1E1E1E] mt-0.5">
          {rawCategory}
        </div>
        <p className="text-[10px] text-light-on-surface-variant">
          {textAnalysis?.confidence !== null && textAnalysis?.confidence !== undefined
            ? `Confidence: ${(textAnalysis.confidence * 100).toFixed(0)}%`
            : 'Pretrained contextual signal for D3 Risk Fusion'}
        </p>
      </div>

      {/* Acoustic Metrics Technical View */}
      <div className="rounded-xl border border-[#1E1E1E]/40 bg-white p-3 flex flex-col gap-1">
        <div className="flex items-center justify-between text-light-on-surface-variant">
          <span className="flex items-center gap-1 font-medium text-[#1E1E1E]">
            <Activity className="w-3.5 h-3.5 text-primary" />
            Acoustic Features
          </span>
          <span className="font-mono text-[10px] uppercase bg-light-surface-container px-1.5 py-0.5 rounded">
            {acousticAnalysis?.model_status || 'features'}
          </span>
        </div>
        <div className="font-mono text-[11px] text-[#1E1E1E] flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
          <span>
            Pitch: {acousticAnalysis?.features.mean_pitch ? `${Math.round(acousticAnalysis.features.mean_pitch)} Hz` : 'N/A'}
          </span>
          <span>
            RMS: {acousticAnalysis?.features.rms_energy !== null && acousticAnalysis?.features.rms_energy !== undefined ? acousticAnalysis.features.rms_energy.toFixed(3) : 'N/A'}
          </span>
          <span>
            ZCR: {acousticAnalysis?.features.zero_crossing_rate !== null && acousticAnalysis?.features.zero_crossing_rate !== undefined ? acousticAnalysis.features.zero_crossing_rate.toFixed(3) : 'N/A'}
          </span>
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

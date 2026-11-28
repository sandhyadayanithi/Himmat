'use client';

import React, { useState } from 'react';
import {
  Activity,
  Brain,
  ChevronDown,
  ChevronUp,
  Clock,
  Mic,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { RiskEvaluationResult, RiskLevel } from '@/types/hershield';

interface RiskMonitoringCardProps {
  evaluation: RiskEvaluationResult | null;
  isEvaluating: boolean;
  isMonitoring?: boolean;
  onSimulateD2Chunk?: () => void;
}

export function RiskMonitoringCard({
  evaluation,
  isEvaluating,
  isMonitoring = true,
  onSimulateD2Chunk,
}: RiskMonitoringCardProps) {
  const [showTechnical, setShowTechnical] = useState(false);

  const riskLevel: RiskLevel = evaluation?.risk_level ?? 'LOW';
  const riskScore = isMonitoring ? (evaluation?.risk_score ?? 0) : 0;
  const action = isMonitoring ? (evaluation?.recommended_action ?? 'MONITOR') : 'STANDBY';
  const breakdown = evaluation?.breakdown;

  const levelStyles: Record<
    RiskLevel,
    { badgeBg: string; badgeText: string; progressColor: string; label: string; summary: string }
  > = {
    LOW: {
      badgeBg: 'bg-pastel-mint',
      badgeText: 'text-[#1E1E1E]',
      progressColor: 'bg-success',
      label: 'All Clear',
      summary: 'Everything sounds calm right now. HERShield is quietly watching out for you.',
    },
    MEDIUM: {
      badgeBg: 'bg-pastel-butter',
      badgeText: 'text-[#1E1E1E]',
      progressColor: 'bg-pineapple-yellow',
      label: 'Checking In',
      summary: 'Unusual sound or tone noticed. We may send a gentle safety check.',
    },
    HIGH: {
      badgeBg: 'bg-danger-tint',
      badgeText: 'text-on-danger',
      progressColor: 'bg-sos-coral',
      label: 'Distress Detected',
      summary: 'Potential distress detected. Emergency alert protocol is active.',
    },
  };

  const currentTheme = levelStyles[riskLevel];

  return (
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-9 h-9 rounded-lg bg-pastel-butter border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-serif font-bold text-title-lg text-[#1E1E1E]">
              Live Safety Status
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Continuous protection overview
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center px-3 py-1 rounded-full border-2 border-[#1E1E1E] text-label-sm font-semibold self-start sm:self-auto ${
            !isMonitoring
              ? 'bg-light-surface-container text-light-on-surface-variant'
              : `${currentTheme.badgeBg} ${currentTheme.badgeText}`
          }`}
        >
          {isEvaluating
            ? 'Checking...'
            : !isMonitoring
            ? 'Standby'
            : currentTheme.label}
        </span>
      </div>

      {/* Human-friendly Status Summary & Calm Meter */}
      <div className="p-gutter-md rounded-xl bg-light-surface-container-low border-2 border-[#1E1E1E] flex flex-col gap-3">
        <p className="font-body text-body-md font-medium text-[#1E1E1E]">
          {!isMonitoring
            ? 'Turn on Safety Mode above to begin live protection.'
            : currentTheme.summary}
        </p>

        <div className="relative w-full h-3 rounded-full bg-white border border-[#1E1E1E] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${currentTheme.progressColor}`}
            style={{ width: `${Math.min(100, Math.max(0, riskScore * 100))}%` }}
          />
        </div>
      </div>

      {/* Explicit Toggle for Technical Details */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => setShowTechnical((prev) => !prev)}
          aria-expanded={showTechnical}
          className="inline-flex items-center gap-1.5 font-body text-label-sm font-semibold text-light-on-surface-variant hover:text-[#1E1E1E] cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showTechnical ? 'Hide technical details' : 'Show technical details'}</span>
          {showTechnical ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {showTechnical && onSimulateD2Chunk && (
          <button
            type="button"
            onClick={onSimulateD2Chunk}
            disabled={isEvaluating}
            className="text-label-sm font-mono font-semibold text-[#1E1E1E] underline cursor-pointer disabled:opacity-50"
            title="Test with D2 sample evidence payload"
          >
            Test D2 Chunk
          </button>
        )}
      </div>

      {/* Technical Details Drawer (Hidden unless explicitly selected) */}
      {showTechnical && (
        <div className="flex flex-col gap-gutter-md pt-3 border-t-2 border-light-outline-variant animate-in fade-in">
          {/* Numeric Threat Score & Thresholds */}
          <div className="p-3 rounded-lg bg-white border border-[#1E1E1E]/30 flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                Composite Threat Score
              </span>
              <span className="font-mono text-mono-lg text-[#1E1E1E]">
                {(riskScore * 100).toFixed(0)}
                <span className="text-label-sm text-light-on-surface-variant font-normal">/100</span>
              </span>
            </div>
            <div className="flex justify-between font-mono text-[10px] text-light-on-surface-variant">
              <span>0 (Low)</span>
              <span className="text-pineapple-yellow font-semibold">40 (Safety Check)</span>
              <span className="text-danger font-semibold">75 (Emergency)</span>
              <span>100</span>
            </div>
          </div>

          {/* Multi-Signal Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="p-3 rounded-lg bg-white border border-[#1E1E1E]/30 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-title text-label-md text-[#1E1E1E]">
                  <Mic className="w-3.5 h-3.5 text-light-on-surface-variant" />
                  Acoustic Stress
                </span>
                <span className="font-mono text-label-sm font-medium">
                  {breakdown?.acoustic_component !== undefined && breakdown?.acoustic_component !== null
                    ? `${(breakdown.acoustic_component * 100).toFixed(0)}%`
                    : 'N/A'}
                </span>
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant">
                RMS Energy, Pitch Variability &amp; Screaming/Crying detection
              </p>
            </div>

            <div className="p-3 rounded-lg bg-white border border-[#1E1E1E]/30 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-title text-label-md text-[#1E1E1E]">
                  <Brain className="w-3.5 h-3.5 text-light-on-surface-variant" />
                  IndicBERT NLP
                </span>
                <span className="font-mono text-label-sm font-medium">
                  {breakdown?.text_component !== undefined && breakdown?.text_component !== null
                    ? `${(breakdown.text_component * 100).toFixed(0)}%`
                    : 'Standby'}
                </span>
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant">
                Distress triggers, harassment context &amp; keyword analysis
              </p>
            </div>
          </div>

          {/* Temporal Confirmation Policy */}
          <div className="p-3 rounded-lg bg-pastel-butter/40 border border-[#1E1E1E]/30 flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0 text-[#1E1E1E]" />
              <div className="flex flex-col">
                <span className="font-title text-label-sm font-semibold text-[#1E1E1E]">
                  Temporal Confirmation Policy
                </span>
                <span className="font-body text-[12px] text-light-on-surface-variant">
                  {breakdown?.temporal_confirmation_met
                    ? 'Distress confirmed across consecutive chunks.'
                    : 'Isolated spikes filtered to prevent false alarms.'}
                </span>
              </div>
            </div>
            <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-white border border-[#1E1E1E]/30 shrink-0">
              Chunk {breakdown?.consecutive_high_chunks ?? 0}/2
            </span>
          </div>

          {/* Action Recommendation & Reason Codes */}
          <div className="flex flex-col gap-2 text-label-sm">
            <div className="flex items-center justify-between font-body text-light-on-surface-variant">
              <span>Recommended Action:</span>
              <span className="font-mono font-semibold text-[#1E1E1E]">{action}</span>
            </div>

            {evaluation?.reason_codes && evaluation.reason_codes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-light-on-surface-variant mr-1">
                  Signals:
                </span>
                {evaluation.reason_codes.map((code) => (
                  <span
                    key={code}
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-light-surface-container border border-light-outline-variant text-[#1E1E1E]"
                  >
                    {code}
                  </span>
                ))}
                {evaluation.evidence_quality && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-pastel-butter text-[#1E1E1E]">
                    Quality: {evaluation.evidence_quality}
                  </span>
                )}
              </div>
            )}

            <p className="font-body text-[11px] text-light-on-surface-variant italic opacity-80">
              * Threat calculations represent probabilistic risk assessment derived from acoustic &amp; text signals, not confirmed facts.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}

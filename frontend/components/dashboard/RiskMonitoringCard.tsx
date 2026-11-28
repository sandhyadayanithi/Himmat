'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  Mic,
  Shield,
  Volume2,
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
  const riskLevel: RiskLevel = evaluation?.risk_level ?? 'LOW';
  const riskScore = isMonitoring ? (evaluation?.risk_score ?? 0.12) : 0.05;
  const action = isMonitoring ? (evaluation?.recommended_action ?? 'MONITOR') : 'STANDBY';
  const breakdown = evaluation?.breakdown;

  // Level Badge Styling
  const levelStyles: Record<
    RiskLevel,
    { badgeBg: string; badgeText: string; progressColor: string; label: string }
  > = {
    LOW: {
      badgeBg: 'bg-success-tint',
      badgeText: 'text-on-success-tint',
      progressColor: 'bg-success',
      label: 'LOW RISK · SECURE',
    },
    MEDIUM: {
      badgeBg: 'bg-pineapple-yellow/20',
      badgeText: 'text-light-on-primary-container',
      progressColor: 'bg-pineapple-yellow',
      label: 'MEDIUM RISK · SAFETY CHECK',
    },
    HIGH: {
      badgeBg: 'bg-danger-tint',
      badgeText: 'text-danger',
      progressColor: 'bg-danger',
      label: 'HIGH RISK · DISTRESS DETECTED',
    },
  };

  const currentTheme = levelStyles[riskLevel];

  return (
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
            <Activity className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Multi-Signal Risk Engine
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Voice Intelligence & Composite Distress Monitoring
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onSimulateD2Chunk && (
            <button
              type="button"
              onClick={onSimulateD2Chunk}
              disabled={isEvaluating}
              className="text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline cursor-pointer disabled:opacity-50"
              title="Test with D2 sample evidence payload"
            >
              Test D2 Chunk
            </button>
          )}

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-label-sm font-semibold tracking-wider ${
              !isMonitoring
                ? 'bg-light-surface-container text-light-on-surface-variant'
                : `${currentTheme.badgeBg} ${currentTheme.badgeText}`
            }`}
          >
            {isEvaluating
              ? 'EVALUATING...'
              : !isMonitoring
              ? 'MONITORING INACTIVE'
              : currentTheme.label}
          </span>
        </div>
      </div>

      {/* Risk Score Meter */}
      <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
        <div className="flex items-baseline justify-between">
          <span className="font-body text-label-md text-light-on-surface-variant">
            Composite Threat Score
          </span>
          <span className="font-mono text-mono-lg text-light-on-surface">
            {(riskScore * 100).toFixed(0)}
            <span className="text-label-sm text-light-on-surface-variant font-normal">
              /100
            </span>
          </span>
        </div>

        {/* Progress Bar with low/med/high threshold tick marks */}
        <div className="relative w-full h-3 rounded-full bg-light-outline-variant overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${currentTheme.progressColor}`}
            style={{ width: `${Math.min(100, Math.max(5, riskScore * 100))}%` }}
          />
        </div>

        {/* Threshold Indicators */}
        <div className="flex justify-between font-mono text-[10px] text-light-on-surface-variant">
          <span>0 (Low)</span>
          <span className="text-pineapple-yellow">40 (Safety Check)</span>
          <span className="text-danger">75 (Emergency)</span>
          <span>100</span>
        </div>
      </div>

      {/* Multi-Signal Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
        {/* Acoustic Stress Signal */}
        <div className="p-3 rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-title text-label-md text-light-on-surface">
              <Mic className="w-3.5 h-3.5 text-light-on-surface-variant" />
              Acoustic Stress
            </span>
            <span className="font-mono text-label-sm font-medium">
              {breakdown?.acoustic_component !== undefined && breakdown?.acoustic_component !== null
                ? `${(breakdown.acoustic_component * 100).toFixed(0)}%`
                : 'Active (0.24)'}
            </span>
          </div>
          <p className="font-body text-[12px] text-light-on-surface-variant">
            RMS Energy, Pitch Variability & Screaming/Crying detection
          </p>
        </div>

        {/* IndicBERT NLP Trigger */}
        <div className="p-3 rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-title text-label-md text-light-on-surface">
              <Brain className="w-3.5 h-3.5 text-light-on-surface-variant" />
              IndicBERT NLP
            </span>
            <span className="font-mono text-label-sm font-medium">
              {breakdown?.text_component !== undefined && breakdown?.text_component !== null
                ? `${(breakdown.text_component * 100).toFixed(0)}%`
                : 'Standby / Speech Check'}
            </span>
          </div>
          <p className="font-body text-[12px] text-light-on-surface-variant">
            Distress triggers, harassment context & keyword analysis
          </p>
        </div>
      </div>

      {/* Temporal Confirmation & Escalation Policy Status */}
      <div className="p-3 rounded-md bg-light-primary-container border border-light-outline-variant flex items-center justify-between gap-gutter-sm text-light-on-primary-container">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0 text-light-on-primary-container" />
          <div className="flex flex-col">
            <span className="font-title text-label-md font-semibold">
              Temporal Confirmation Policy
            </span>
            <span className="font-body text-[12px] opacity-90">
              {breakdown?.temporal_confirmation_met
                ? 'Distress confirmed across consecutive chunks. Escalation protocol active.'
                : 'Isolated spikes are filtered to prevent false alarms. Requires sustained signal.'}
            </span>
          </div>
        </div>

        <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-white/70 shrink-0">
          Chunk {breakdown?.consecutive_high_chunks ?? 0}/2
        </span>
      </div>

      {/* Action Recommendation & Reason Codes */}
      <div className="flex flex-col gap-2 border-t border-light-outline-variant pt-gutter-sm">
        <div className="flex items-center justify-between text-label-sm font-body text-light-on-surface-variant">
          <span>Recommended Action:</span>
          <span className="font-mono font-semibold text-light-on-surface">
            {action}
          </span>
        </div>

        {/* Reason Codes & Evidence Quality Badges */}
        {evaluation?.reason_codes && evaluation.reason_codes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-mono text-light-on-surface-variant mr-1">
              Signals:
            </span>
            {evaluation.reason_codes.map((code) => (
              <span
                key={code}
                className="px-2 py-0.5 rounded text-[10px] font-mono bg-light-surface-container border border-light-outline-variant text-light-on-surface"
              >
                {code}
              </span>
            ))}
            {evaluation.evidence_quality && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-pineapple-yellow/20 text-light-on-primary-container">
                Quality: {evaluation.evidence_quality}
              </span>
            )}
          </div>
        )}

        {/* Probabilistic Disclaimer Notice */}
        <p className="font-body text-[11px] text-light-on-surface-variant italic opacity-80 pt-0.5">
          * Threat calculations represent probabilistic risk assessment derived from acoustic & text signals, not confirmed facts.
        </p>
      </div>
    </Card>
  );
}

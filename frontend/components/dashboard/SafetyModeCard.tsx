'use client';

import React from 'react';
import { Clock, MapPin, Mic, Radio, ShieldCheck, ShieldOff } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatSessionDuration } from '@/lib/mock-data';
import type { MonitoringStatus, SafetyModeStatus } from '@/types/hershield';

interface SafetyModeCardProps {
  status: SafetyModeStatus;
  elapsedSeconds: number;
  voiceMonitoring: MonitoringStatus;
  locationMonitoring: MonitoringStatus;
  canActivate?: boolean;
  activationRequirementMessage?: string | null;
  onEnableLocation?: () => void;
  onToggle: () => void;
  onTriggerSOS?: () => void;
}

export function SafetyModeCard({
  status,
  elapsedSeconds,
  voiceMonitoring,
  locationMonitoring,
  canActivate = true,
  activationRequirementMessage = null,
  onEnableLocation,
  onToggle,
  onTriggerSOS,
}: SafetyModeCardProps) {
  const isActive = status === 'active';
  const isToggleDisabled = !isActive && !canActivate;

  return (
    <section aria-labelledby="safety-mode-heading">
      <Card
        variant={isActive ? 'active' : 'elevated'}
        className="p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
          <div className="flex flex-col gap-2.5 max-w-prose">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <StatusBadge variant={isActive ? 'active' : 'inactive'}>
                {isActive ? 'SAFETY MODE ACTIVE' : 'SAFETY MODE STANDBY'}
              </StatusBadge>
            </div>

            <h2
              id="safety-mode-heading"
              className="font-serif font-bold text-2xl sm:text-3xl text-[#1E1E1E]"
            >
              {isActive ? 'You are protected' : 'Safety Mode'}
            </h2>

            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {isActive
                ? 'HERShield is gently listening for distress and keeping your location ready for trusted contacts.'
                : 'Turn on Safety Mode before your commute or walk. Your voice and location stay private unless you need help.'}
            </p>
          </div>

          {/* Primary Emergency & Safety CTAs */}
          <div className="flex flex-col items-stretch sm:items-end gap-2.5 shrink-0">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <Button
                type="button"
                variant={isActive ? 'secondary' : 'primary'}
                size="lg"
                disabled={isToggleDisabled}
                onClick={onToggle}
                title={
                  isToggleDisabled && activationRequirementMessage
                    ? activationRequirementMessage
                    : undefined
                }
              >
                {isActive ? (
                  <>
                    <ShieldOff className="w-5 h-5" aria-hidden="true" />
                    <span>Stop Safety Mode</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    <span>Start Safety Mode</span>
                  </>
                )}
              </Button>

              {onTriggerSOS && (
                <Button
                  type="button"
                  variant="danger"
                  size="lg"
                  onClick={onTriggerSOS}
                  className="font-bold tracking-wide"
                >
                  <Radio className="w-5 h-5 animate-pulse" aria-hidden="true" />
                  <span>Urgent SOS</span>
                </Button>
              )}
            </div>

            {isToggleDisabled && activationRequirementMessage && (
              <div className="flex flex-wrap items-center justify-end gap-2 max-w-sm sm:text-right">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {activationRequirementMessage}
                </span>
                {onEnableLocation && (
                  <button
                    type="button"
                    onClick={onEnableLocation}
                    className="font-body text-label-sm font-semibold text-[#1E1E1E] underline decoration-2 decoration-pineapple-yellow underline-offset-2 hover:opacity-80 cursor-pointer"
                  >
                    Enable Live GPS
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Active Monitoring Panel */}
        {isActive && (
          <div className="pt-gutter-lg border-t-2 border-[#1E1E1E]/15 grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Session Time
                </span>
                <span className="font-mono text-mono-lg text-[#1E1E1E] tabular-nums">
                  {formatSessionDuration(elapsedSeconds)}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-pastel-butter border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center">
                <Clock className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>

            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm p-gutter-md flex items-center gap-gutter-sm">
              <span className="w-10 h-10 rounded-lg bg-pastel-lavender border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center shrink-0">
                <Mic className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-md font-semibold text-[#1E1E1E]">
                  {voiceMonitoring.label}
                </span>
                <span className="font-body text-label-sm text-on-success-tint">
                  {voiceMonitoring.detail}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm p-gutter-md flex items-center gap-gutter-sm">
              <span className="w-10 h-10 rounded-lg bg-pastel-mint border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-md font-semibold text-[#1E1E1E]">
                  {locationMonitoring.label}
                </span>
                <span className="font-body text-label-sm text-on-success-tint">
                  {locationMonitoring.detail}
                </span>
              </div>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}

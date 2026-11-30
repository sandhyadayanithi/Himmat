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
        className="p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2
              id="safety-mode-heading"
              className="font-serif font-bold text-2xl text-[#1E1E1E]"
            >
              {isActive ? 'Protected' : 'Safety Mode'}
            </h2>
            <StatusBadge variant={isActive ? 'active' : 'inactive'}>
              {isActive ? 'ACTIVE' : 'STANDBY'}
            </StatusBadge>
          </div>

          {isToggleDisabled && activationRequirementMessage && (
            <div className="flex items-center gap-2">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                GPS required
              </span>
              {onEnableLocation && (
                <button
                  type="button"
                  onClick={onEnableLocation}
                  className="font-body text-label-sm font-bold text-[#1E1E1E] underline decoration-2 decoration-pineapple-yellow underline-offset-2 hover:opacity-80 cursor-pointer"
                >
                  Enable GPS
                </button>
              )}
            </div>
          )}
        </div>

        {/* High-Visibility Primary CTAs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            type="button"
            variant={isActive ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
            disabled={isToggleDisabled}
            onClick={onToggle}
            className="min-h-[60px] text-base sm:text-lg font-bold shadow-editorial"
            title={
              isToggleDisabled && activationRequirementMessage
                ? activationRequirementMessage
                : undefined
            }
          >
            {isActive ? (
              <>
                <ShieldOff className="w-6 h-6" aria-hidden="true" />
                <span>Stop Safety Mode</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                <span>Start Safety Mode</span>
              </>
            )}
          </Button>

          {onTriggerSOS && (
            <Button
              type="button"
              variant="danger"
              size="lg"
              fullWidth
              disabled={!canActivate}
              onClick={onTriggerSOS}
              className="min-h-[60px] text-base sm:text-lg font-bold tracking-wide shadow-editorial"
              title={
                !canActivate && activationRequirementMessage
                  ? activationRequirementMessage
                  : undefined
              }
            >
              <Radio
                className={`w-6 h-6 ${canActivate ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span>Immediate SOS Trigger</span>
            </Button>
          )}
        </div>

        {onTriggerSOS && (
          <p className="font-body text-[12px] text-light-on-surface-variant">
            SOS alerts are sent to your emergency contacts &amp; the police (100){' '}
            <span className="font-semibold text-[#1E1E1E]">
              (live police notifications are disabled during testing)
            </span>
            .
          </p>
        )}

        {/* Active Monitoring Strip */}
        {isActive && (
          <div className="pt-3 border-t-2 border-[#1E1E1E]/15 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Duration
                </span>
                <span className="font-mono text-title-lg font-bold text-[#1E1E1E] tabular-nums">
                  {formatSessionDuration(elapsedSeconds)}
                </span>
              </div>
              <Clock className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
            </div>

            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm px-3.5 py-2.5 flex items-center gap-2.5">
              <Mic className="w-5 h-5 text-[#1E1E1E] shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-body text-label-sm font-bold text-[#1E1E1E]">
                  {voiceMonitoring.label}
                </span>
                <span className="font-body text-[12px] text-on-success-tint">
                  {voiceMonitoring.detail}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial-sm px-3.5 py-2.5 flex items-center gap-2.5">
              <MapPin className="w-5 h-5 text-[#1E1E1E] shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-body text-label-sm font-bold text-[#1E1E1E]">
                  {locationMonitoring.label}
                </span>
                <span className="font-body text-[12px] text-on-success-tint">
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

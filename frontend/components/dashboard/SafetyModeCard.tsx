'use client';

import React from 'react';
import { Clock, MapPin, Mic, ShieldCheck, ShieldOff } from 'lucide-react';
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
}: SafetyModeCardProps) {
  const isActive = status === 'active';
  const isToggleDisabled = !isActive && !canActivate;

  return (
    <section aria-labelledby="safety-mode-heading">
      <Card
        variant={isActive ? 'active' : 'outlined'}
        className="p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm max-w-prose">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <StatusBadge variant={isActive ? 'active' : 'inactive'}>
                {isActive ? 'SAFETY MODE ACTIVE' : 'SAFETY MODE INACTIVE'}
              </StatusBadge>
            </div>

            <h2
              id="safety-mode-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              Safety Mode
            </h2>

            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Activate Safety Mode before starting your journey. HERShield will monitor your active
              safety session for potential distress signals.
            </p>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-gutter-sm shrink-0">
            <Button
              type="button"
              variant={isActive ? 'danger' : 'primary'}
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
                  <span>Activate Safety Mode</span>
                </>
              )}
            </Button>

            {isToggleDisabled && activationRequirementMessage && (
              <div className="flex flex-wrap items-center justify-end gap-2 max-w-xs sm:text-right">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {activationRequirementMessage}
                </span>
                {onEnableLocation && (
                  <button
                    type="button"
                    onClick={onEnableLocation}
                    className="font-body text-label-sm font-semibold text-light-on-surface underline hover:opacity-80 cursor-pointer"
                  >
                    Enable Live GPS
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Active Monitoring Panel (Visible when Safety Mode is Active) */}
        {isActive && (
          <div className="pt-gutter-lg border-t border-light-outline-variant grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {/* Session Duration Timer */}
            <div className="rounded-md bg-light-surface border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Session Duration
                </span>
                <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
                  {formatSessionDuration(elapsedSeconds)}
                </span>
              </div>
              <span className="w-9 h-9 rounded-md bg-success-tint text-on-success-tint flex items-center justify-center">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>

            {/* Microphone Monitoring (MOCK) */}
            <div className="rounded-md bg-light-surface border border-light-outline-variant p-gutter-md flex items-center gap-gutter-sm">
              <span className="w-9 h-9 rounded-md bg-success-tint text-on-success-tint flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-body text-label-md text-light-on-surface">
                    {voiceMonitoring.label}
                  </span>
                  {voiceMonitoring.isMock && (
                    <span className="px-1.5 py-0.5 rounded-sm bg-light-surface-container text-light-on-surface-variant font-mono text-label-sm">
                      MOCK
                    </span>
                  )}
                </div>
                <span className="font-body text-label-sm text-on-success-tint">
                  {voiceMonitoring.detail}
                </span>
              </div>
            </div>

            {/* Location Monitoring (MOCK) */}
            <div className="rounded-md bg-light-surface border border-light-outline-variant p-gutter-md flex items-center gap-gutter-sm">
              <span className="w-9 h-9 rounded-md bg-success-tint text-on-success-tint flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-body text-label-md text-light-on-surface">
                    {locationMonitoring.label}
                  </span>
                  {locationMonitoring.isMock && (
                    <span className="px-1.5 py-0.5 rounded-sm bg-light-surface-container text-light-on-surface-variant font-mono text-label-sm">
                      MOCK
                    </span>
                  )}
                </div>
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

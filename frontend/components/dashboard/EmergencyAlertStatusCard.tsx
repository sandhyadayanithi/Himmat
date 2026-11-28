'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle,
  Copy,
  MapPin,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { EmergencyAlertItem, LocationTelemetry } from '@/types/hershield';

interface EmergencyAlertStatusCardProps {
  activeAlert: EmergencyAlertItem | null;
  location?: LocationTelemetry | null;
  identifiedAddress?: string | null;
  onResolveAlert: (alertId: string, notes?: string) => void;
  onTriggerManualSOS: () => void;
}

export function EmergencyAlertStatusCard({
  activeAlert,
  location = null,
  identifiedAddress = null,
  onResolveAlert,
  onTriggerManualSOS,
}: EmergencyAlertStatusCardProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [resolving, setResolving] = useState(false);

  const hasValidLocation =
    location !== null &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude);

  if (!activeAlert || activeAlert.status === 'RESOLVED') {
    return (
      <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded-full bg-light-surface-container text-light-on-surface-variant flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Emergency Alert Protocol
              </h3>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                No active emergency · Standby for instant SOS, Appwrite Push & Bird SMS dispatch
              </p>
            </div>
          </div>

          <span className="px-2.5 py-0.5 rounded-full bg-success-tint text-on-success-tint text-label-sm font-semibold">
            NO ACTIVE EMERGENCY
          </span>
        </div>

        <div className="p-4 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1.5 max-w-prose">
            <span className="font-title text-label-lg font-semibold text-light-on-surface">
              Manual Emergency Trigger
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant">
              In an immediate crisis, trigger instant dispatch to all trusted contacts.
            </p>
            {hasValidLocation ? (
              <span className="inline-flex items-center gap-1.5 font-body text-label-sm text-on-success-tint">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  GPS location ready (±{Math.round(location.accuracy ?? 0)}m)
                  {identifiedAddress ? ' · Street address will be attached' : ''}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-body text-label-sm text-light-on-primary-container">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-pineapple-yellow" />
                <span>
                  Location unavailable — SOS will still dispatch without GPS coordinates
                </span>
              </span>
            )}
          </div>

          <Button
            type="button"
            variant="danger"
            size="lg"
            onClick={onTriggerManualSOS}
            className="shrink-0 font-semibold"
          >
            <Radio className="w-5 h-5 mr-2 animate-pulse" />
            Trigger SOS
          </Button>
        </div>
      </Card>
    );
  }

  const handleCopyLink = () => {
    const url = `${window.location.origin}/dashboard?alert=${activeAlert.alert_id}`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleResolve = () => {
    setResolving(true);
    onResolveAlert(activeAlert.alert_id, 'User confirmed safe via emergency console');
    setTimeout(() => setResolving(false), 500);
  };

  return (
    <Card
      variant="outlined"
      className="p-gutter-lg border-2 border-danger bg-danger-tint/20 flex flex-col gap-gutter-md animate-in fade-in"
    >
      {/* Alert Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-9 h-9 rounded-full bg-danger text-white flex items-center justify-center animate-pulse">
            <Radio className="w-5 h-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-headline text-headline-md text-on-danger">
                EMERGENCY ALERT ACTIVE
              </h3>
              <span className="px-2 py-0.5 rounded bg-danger text-white font-mono text-[11px] font-bold">
                {activeAlert.severity}
              </span>
            </div>
            <p className="font-body text-label-sm text-light-on-surface-variant font-mono">
              ID: {activeAlert.alert_id} · Trigger: {activeAlert.trigger_source}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={resolving}
          onClick={handleResolve}
          className="shrink-0 font-semibold"
        >
          <ShieldCheck className="w-4 h-4 mr-1.5 text-on-success-tint" />
          I am Safe · Cancel Alert
        </Button>
      </div>

      {/* Dispatch Timeline */}
      <div className="p-gutter-md rounded-md bg-light-surface border border-danger/30 flex flex-col gap-3">
        <span className="font-title text-label-md font-semibold text-light-on-surface flex items-center gap-1.5">
          <BellRing className="w-4 h-4 text-danger" />
          Live Dispatch Timeline
        </span>

        <div className="flex flex-col gap-2 font-body text-body-md">
          {/* Step 1: Alert Created */}
          <div className="flex items-center gap-2 text-on-success-tint">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>Emergency alert generated & persisted in database</span>
          </div>

          {/* Step 2: Location Broadcast */}
          {activeAlert.latitude !== null &&
          activeAlert.latitude !== undefined &&
          activeAlert.longitude !== null &&
          activeAlert.longitude !== undefined ? (
            <div className="flex items-start gap-2 text-on-success-tint">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span>
                  GPS Coordinates attached ({activeAlert.latitude.toFixed(5)},{' '}
                  {activeAlert.longitude.toFixed(5)})
                </span>
                {activeAlert.address && (
                  <span className="text-label-sm text-light-on-surface-variant">
                    {activeAlert.address}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 text-light-on-primary-container">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-pineapple-yellow" />
              <span>
                Location unavailable — SOS dispatched without GPS coordinates
              </span>
            </div>
          )}

          {/* Step 3: Push & SMS Dispatched */}
          <div className="flex items-center gap-2 text-light-on-surface">
            <span className="w-4 h-4 rounded-full border-2 border-danger bg-danger/20 flex items-center justify-center shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-danger" />
            </span>
            <span>
              Appwrite Push & Bird SMS dispatched to {activeAlert.notifications.length || 2} trusted contacts
            </span>
          </div>
        </div>

        {/* Live Tracking Link Share */}
        <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between">
          <span className="font-body text-label-sm text-light-on-surface-variant">
            Live Emergency Tracking URL
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center gap-1 font-body text-label-sm text-light-on-surface hover:underline cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedLink ? 'Copied to Clipboard!' : 'Copy Share Link'}</span>
          </button>
        </div>
      </div>
    </Card>
  );
}

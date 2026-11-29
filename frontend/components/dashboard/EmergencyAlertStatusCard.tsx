'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  MapPin,
  Radio,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { EmergencyAlertItem } from '@/types/hershield';

interface EmergencyAlertStatusCardProps {
  activeAlert: EmergencyAlertItem | null;
  remainingSeconds?: number | null;
  onResolveAlert: (alertId: string, notes?: string) => Promise<void> | void;
}

function formatTriggerTime(iso?: string | null): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Just now';
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem.toString().padStart(2, '0')}s` : `${rem}s`;
}

export function EmergencyAlertStatusCard({
  activeAlert,
  remainingSeconds = null,
  onResolveAlert,
}: EmergencyAlertStatusCardProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmingResolve, setConfirmingResolve] = useState(false);
  const [resolving, setResolving] = useState(false);

  if (!activeAlert || activeAlert.status === 'RESOLVED') {
    return null;
  }

  const hasAlertCoords =
    typeof activeAlert.latitude === 'number' &&
    typeof activeAlert.longitude === 'number' &&
    Number.isFinite(activeAlert.latitude) &&
    Number.isFinite(activeAlert.longitude);

  const liveTrackingLink =
    activeAlert.maps_link ||
    (hasAlertCoords
      ? `https://maps.google.com/?q=${activeAlert.latitude},${activeAlert.longitude}`
      : null);

  const pushLogs = (activeAlert.notifications || []).filter(
    (n) => n.channel === 'APPWRITE_PUSH'
  );
  const ackedCount = pushLogs.filter((n) => n.status === 'ACKNOWLEDGED').length;
  const openedCount = pushLogs.filter(
    (n) => n.status === 'OPENED' || n.status === 'ACKNOWLEDGED'
  ).length;
  const sentCount = pushLogs.filter((n) => n.status === 'SENT').length;
  const queuedCount = pushLogs.filter((n) => n.status === 'QUEUED').length;
  const inAppOnlyCount = pushLogs.filter((n) => n.status === 'CREATED').length;
  const failedCount = pushLogs.filter((n) => n.status === 'FAILED').length;

  const isAutomatic =
    activeAlert.trigger_source === 'AUTOMATIC_VOICE_RISK' ||
    activeAlert.trigger_source === 'SAFETY_CHECK_TIMEOUT';

  const handleCopyLink = () => {
    if (!liveTrackingLink) return;
    navigator.clipboard?.writeText(liveTrackingLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleConfirmResolve = async () => {
    setResolving(true);
    try {
      await onResolveAlert(
        activeAlert.alert_id,
        'User confirmed safe via dashboard emergency card'
      );
    } finally {
      setResolving(false);
      setConfirmingResolve(false);
    }
  };

  return (
    <section aria-label="Emergency Alert Active">
      <Card
        variant="outlined"
        className="p-gutter-md sm:p-gutter-lg border-2 border-[#1E1E1E] bg-danger-tint flex flex-col gap-3 shadow-editorial"
      >
        {/* Compact Header: Status, Trigger Time, Severity */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-sos-coral border-2 border-[#1E1E1E] text-white flex items-center justify-center shrink-0 animate-pulse">
              <Radio className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-serif font-bold text-lg sm:text-xl text-on-danger">
                  Emergency Alert Active
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-sos-coral border border-[#1E1E1E] text-white font-mono text-[11px] font-bold">
                  {activeAlert.status}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-[#1E1E1E] text-[#1E1E1E] font-mono text-[11px] font-bold">
                  {activeAlert.severity}
                </span>
              </div>
              <p className="font-body text-xs text-light-on-surface-variant flex flex-wrap items-center gap-1.5 mt-0.5">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isAutomatic ? 'Automatic Distress' : 'Manual SOS'} at{' '}
                  {formatTriggerTime(activeAlert.created_at)}
                </span>
                {remainingSeconds !== null && remainingSeconds > 0 && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    · Card hides in {formatCountdown(remainingSeconds)}
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Persisted Alert Progress & Push Notification Status */}
        <div className="p-3 sm:p-3.5 rounded-xl bg-white border-2 border-[#1E1E1E] flex flex-col gap-2.5 text-sm">
          {/* 1. Alert Created */}
          <div className="flex items-center gap-2 text-on-success-tint font-body">
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold">
              Alert created & saved ({activeAlert.alert_id})
            </span>
          </div>

          {/* 2. Location Status */}
          <div className="flex items-start gap-2 font-body">
            {hasAlertCoords ? (
              <>
                <MapPin className="w-4 h-4 text-on-success-tint shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-on-success-tint">
                    Location attached:
                  </span>
                  <span className="text-xs text-[#1E1E1E]">
                    {activeAlert.address && activeAlert.address !== 'Location unavailable'
                      ? activeAlert.address
                      : `${activeAlert.latitude!.toFixed(5)}, ${activeAlert.longitude!.toFixed(5)}`}
                  </span>
                </div>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-medium text-amber-900">
                  Location could not be fetched — alert saved without GPS coordinates
                </span>
              </>
            )}
          </div>

          {/* 3. Push Notification & Acknowledgement Status */}
          <div className="flex flex-col gap-1.5 font-body">
            {pushLogs.length === 0 ? (
              <div className="flex items-start gap-2 text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold">
                  No trusted Himmat contacts linked yet — no recipients could be notified.
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E1E1E]">
                    <Bell className="w-4 h-4 text-sos-coral" aria-hidden="true" />
                    {pushLogs.length} trusted {pushLogs.length === 1 ? 'contact' : 'contacts'} notified
                  </span>
                  {sentCount > 0 && (
                    <span className="text-on-success-tint font-semibold">
                      · {sentCount} push sent
                    </span>
                  )}
                  {queuedCount > 0 && (
                    <span className="text-amber-800 font-semibold">
                      · {queuedCount} queued by Appwrite
                    </span>
                  )}
                  {inAppOnlyCount > 0 && (
                    <span className="text-amber-800 font-semibold">
                      · {inAppOnlyCount} in-app alert only (no registered device)
                    </span>
                  )}
                  {failedCount > 0 && (
                    <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      {failedCount} push failed
                    </span>
                  )}
                </div>

                {/* Opened & Acknowledged Counts */}
                <div className="flex flex-wrap items-center gap-3 pl-5 text-xs text-light-on-surface-variant">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    Opened: <strong className="text-[#1E1E1E]">{openedCount}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-on-success-tint" aria-hidden="true" />
                    Responding: <strong className="text-on-success-tint">{ackedCount}</strong>
                  </span>
                </div>
              </div>
            )}

            {pushLogs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pl-5">
                {pushLogs.map((log) => {
                  const isFailed = log.status === 'FAILED';
                  const isAcked = log.status === 'ACKNOWLEDGED';
                  const isPending = log.status === 'QUEUED' || log.status === 'CREATED';
                  return (
                    <span
                      key={log.id}
                      title={log.error_message || undefined}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs ${
                        isFailed
                          ? 'bg-red-50 border-red-300 text-red-900'
                          : isAcked
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-950'
                          : isPending
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      }`}
                    >
                      <span className="font-semibold">{log.contact_name}</span>
                      <span className="font-mono text-[10px] font-bold uppercase">
                        · {log.status}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Live Tracking Link (Only rendered if a valid link exists) */}
          {liveTrackingLink && (
            <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs">
              <a
                href={liveTrackingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#1E1E1E] underline decoration-pineapple-yellow decoration-2 underline-offset-2 hover:opacity-80"
              >
                <span>Open Live Location Link</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-light-surface-container-low border border-[#1E1E1E] font-semibold text-[#1E1E1E] hover:bg-pastel-butter cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Visually Separated Emergency Resolution Action (Two-step confirmation) */}
        <div className="pt-2 border-t-2 border-[#1E1E1E]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="font-body text-xs text-light-on-surface-variant">
            Emergency remains active in Safety History until resolved.
          </p>

          {!confirmingResolve ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmingResolve(true)}
              className="shrink-0 font-semibold self-start sm:self-auto"
            >
              <ShieldCheck className="w-4 h-4 text-on-success-tint" aria-hidden="true" />
              <span>Mark Safe / Resolve Emergency</span>
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-body text-xs font-bold text-[#1E1E1E]">
                Confirm safe?
              </span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={resolving}
                onClick={() => void handleConfirmResolve()}
                className="font-bold"
              >
                {resolving ? 'Resolving...' : 'Confirm Resolve'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={resolving}
                onClick={() => setConfirmingResolve(false)}
              >
                Keep Active
              </Button>
            </div>
          )}
        </div>
      </Card>
    </section>
  );
}

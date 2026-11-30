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
import { formatLocalTime, formatTriggerTime } from '@/lib/time';
import type { EmergencyAlertItem } from '@/types/hershield';

interface EmergencyAlertStatusCardProps {
  activeAlert: EmergencyAlertItem | null;
  remainingSeconds?: number | null;
  onResolveAlert: (alertId: string, notes?: string) => Promise<void> | void;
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

  const notifications = activeAlert.notifications || [];
  const ackedContacts = notifications.filter(
    (n) => n.status === 'ACKNOWLEDGED' || Boolean(n.acknowledged_at)
  );
  const openedContacts = notifications.filter(
    (n) => n.status === 'OPENED' || Boolean(n.opened_at)
  );

  // Unified 3-State SOS Lifecycle: UNACKNOWLEDGED, ACKNOWLEDGED, RESOLVED
  const isAcked = activeAlert.status === 'ACKNOWLEDGED' || ackedContacts.length > 0;
  const isResolved = activeAlert.status === 'RESOLVED';
  const primaryState: 'UNACKNOWLEDGED' | 'ACKNOWLEDGED' | 'RESOLVED' = isResolved
    ? 'RESOLVED'
    : isAcked
    ? 'ACKNOWLEDGED'
    : 'UNACKNOWLEDGED';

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
        'User confirmed safe via emergency resolution dialog'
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
        {/* Header: Primary Lifecycle State, Trigger Time, Severity */}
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
                <span
                  className={`px-2.5 py-0.5 rounded-md border font-mono text-[11px] font-bold ${
                    primaryState === 'ACKNOWLEDGED'
                      ? 'bg-emerald-100 border-emerald-600 text-emerald-950'
                      : primaryState === 'RESOLVED'
                      ? 'bg-pastel-mint border-[#1E1E1E] text-[#1E1E1E]'
                      : 'bg-sos-coral border-[#1E1E1E] text-white animate-pulse'
                  }`}
                >
                  {primaryState}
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

        {/* Primary Lifecycle Status Message */}
        {primaryState === 'UNACKNOWLEDGED' ? (
          <div className="rounded-xl bg-amber-50 border-2 border-amber-300 p-3 flex items-start gap-2.5 text-amber-950 text-xs sm:text-sm font-body">
            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 animate-pulse" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="font-bold">Waiting for a trusted contact to acknowledge your SOS.</span>
              <span className="text-light-on-surface-variant text-[11px]">
                Emergency alert is active and notifications have been delivered to your trusted contacts.
              </span>
            </div>
          </div>
        ) : primaryState === 'ACKNOWLEDGED' ? (
          <div className="rounded-xl bg-emerald-50 border-2 border-emerald-500 p-3 flex flex-col gap-2 text-emerald-950 text-xs sm:text-sm font-body">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Your SOS has been acknowledged.</span>
            </div>
            <div className="flex flex-col gap-1 pl-7 text-xs text-emerald-950">
              {ackedContacts.map((c) => (
                <span key={c.id} className="font-semibold">
                  {c.contact_name} acknowledged at{' '}
                  {c.acknowledged_at ? formatLocalTime(c.acknowledged_at) : 'recently'}.
                </span>
              ))}
            </div>
            <p className="pl-7 text-[11px] text-emerald-800">
              Emergency remains active. Only you can confirm safe and resolve the emergency.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-pastel-mint/70 border-2 border-[#1E1E1E] p-3 flex items-center gap-2 text-[#1E1E1E] text-xs sm:text-sm font-body">
            <CheckCircle className="w-4 h-4 text-emerald-800 shrink-0" aria-hidden="true" />
            <span className="font-bold">
              Emergency ended and resolved at{' '}
              {activeAlert.resolved_at ? formatLocalTime(activeAlert.resolved_at) : 'recently'}
            </span>
          </div>
        )}

        {/* Persisted Details & Location */}
        <div className="p-3 sm:p-3.5 rounded-xl bg-white border-2 border-[#1E1E1E] flex flex-col gap-2.5 text-sm">
          {/* Location Status */}
          <div className="flex items-start gap-2 font-body text-xs sm:text-sm">
            {hasAlertCoords ? (
              <>
                <MapPin className="w-4 h-4 text-on-success-tint shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-on-success-tint">
                    Reported Location:
                  </span>
                  <span className="text-[#1E1E1E]">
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

          {/* Individual Trusted Contact Responses */}
          <div className="flex flex-col gap-2 pt-1 border-t border-[#1E1E1E]/10">
            <span className="font-body text-xs font-bold text-light-on-surface-variant">
              Trusted Contact Responses:
            </span>
            {notifications.length === 0 ? (
              <span className="text-xs text-amber-900 font-semibold">
                No trusted contacts linked — no recipients could be notified.
              </span>
            ) : (
              <div className="flex flex-col gap-1.5 pl-2">
                {notifications.map((log) => {
                  const isAck = log.status === 'ACKNOWLEDGED' || Boolean(log.acknowledged_at);
                  const isOpen = log.status === 'OPENED' || Boolean(log.opened_at);
                  const isFail = log.status === 'FAILED' || log.status === 'PUSH_FAILED';

                  const ackTime = log.acknowledged_at
                    ? formatLocalTime(log.acknowledged_at)
                    : null;

                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-1 text-xs font-body py-1 border-b border-[#1E1E1E]/5 last:border-b-0"
                    >
                      <span className="font-semibold text-[#1E1E1E]">{log.contact_name}</span>
                      <span
                        className={`font-medium ${
                          isAck
                            ? 'text-emerald-900 font-bold'
                            : isOpen
                            ? 'text-amber-900'
                            : isFail
                            ? 'text-red-700'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {isAck
                          ? `Acknowledged${ackTime ? ` at ${ackTime}` : ''}`
                          : isOpen
                          ? 'Opened, not acknowledged'
                          : isFail
                          ? 'Delivery failed'
                          : 'Notification available, no response yet'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Police / Emergency Services Dispatch Status */}
          <div className="flex flex-col gap-1 pt-2 border-t border-[#1E1E1E]/10">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-body">
              <span className="font-bold text-[#1E1E1E]">
                Police (100)
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-400 text-amber-950 font-mono text-[11px] font-semibold">
                Test Mode · Not Sent
              </span>
            </div>
            <p className="font-body text-[11px] text-light-on-surface-variant">
              SOS alerts are designed to notify the police alongside your trusted contacts. Live police dispatch is disabled during testing.
            </p>
          </div>

          {/* Live Tracking Link */}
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

        {/* Sender Resolution Action & Confirmation Dialog */}
        <div className="pt-2 border-t-2 border-[#1E1E1E]/15 flex flex-col gap-2">
          {!confirmingResolve ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="font-body text-xs text-light-on-surface-variant">
                Emergency remains active in Safety History until you resolve it.
              </p>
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
            </div>
          ) : (
            <div className="rounded-xl border-2 border-[#1E1E1E] bg-white p-3.5 shadow-editorial flex flex-col gap-2.5 w-full animate-in fade-in">
              <div className="flex flex-col gap-0.5">
                <h4 className="font-serif font-bold text-base text-[#1E1E1E]">
                  Are you safe now?
                </h4>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Resolving this emergency will notify your trusted contacts that the SOS is over.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={resolving}
                  onClick={() => void handleConfirmResolve()}
                  className="font-bold bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  {resolving ? 'Resolving...' : "Yes, I'm Safe — Resolve SOS"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={resolving}
                  onClick={() => setConfirmingResolve(false)}
                  className="font-semibold"
                >
                  Keep Emergency Active
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </section>
  );
}

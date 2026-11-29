'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle,
  Copy,
  MapPin,
  Phone,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { EmergencyAlertItem, EmergencyContact, LocationTelemetry } from '@/types/hershield';

interface EmergencyAlertStatusCardProps {
  activeAlert: EmergencyAlertItem | null;
  contacts?: EmergencyContact[];
  location?: LocationTelemetry | null;
  identifiedAddress?: string | null;
  onResolveAlert: (alertId: string, notes?: string) => void;
  onTriggerManualSOS: () => void;
}

export function EmergencyAlertStatusCard({
  activeAlert,
  contacts = [],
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded-lg bg-pastel-pink border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-serif font-bold text-title-lg text-[#1E1E1E]">
                Emergency SOS
              </h3>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-pastel-mint border-2 border-[#1E1E1E] text-[#1E1E1E] text-label-sm font-semibold self-start sm:self-auto">
            Standby
          </span>
        </div>

        <div className="p-4 rounded-xl bg-light-surface-container-low border-2 border-[#1E1E1E] flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1 max-w-prose">
            <span className="font-title text-label-lg font-bold text-[#1E1E1E]">
              Instant Alert Dispatch
            </span>
            {hasValidLocation ? (
              <span className="inline-flex items-center gap-1.5 font-body text-label-sm font-medium text-on-success-tint">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Location ready{identifiedAddress ? ' · Address attached' : ''}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-body text-label-sm text-light-on-primary-container">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-pineapple-yellow" />
                <span>No GPS — SOS still notifies contacts</span>
              </span>
            )}
          </div>

          <Button
            type="button"
            variant="danger"
            size="lg"
            onClick={onTriggerManualSOS}
            className="shrink-0 font-bold"
          >
            <Radio className="w-5 h-5 animate-pulse" />
            <span>Trigger SOS</span>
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
      className="p-gutter-lg border-2 border-[#1E1E1E] bg-danger-tint flex flex-col gap-gutter-md shadow-editorial"
    >
      {/* Alert Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-lg bg-sos-coral border-2 border-[#1E1E1E] text-white flex items-center justify-center animate-pulse">
            <Radio className="w-5 h-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif font-bold text-headline-md text-on-danger">
                Emergency Alert Active
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-sos-coral border border-[#1E1E1E] text-white font-mono text-[11px] font-bold">
                {activeAlert.severity}
              </span>
            </div>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Your trusted contacts are being notified right now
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
          <ShieldCheck className="w-4 h-4 text-on-success-tint" />
          <span>I am Safe · Cancel Alert</span>
        </Button>
      </div>

      {/* Dispatch Timeline */}
      <div className="p-gutter-md rounded-xl bg-white border-2 border-[#1E1E1E] flex flex-col gap-3">
        <span className="font-title text-label-md font-bold text-[#1E1E1E] flex items-center gap-1.5">
          <BellRing className="w-4 h-4 text-sos-coral" />
          Alert Progress
        </span>

        <div className="flex flex-col gap-2 font-body text-body-md">
          <div className="flex items-center gap-2 text-on-success-tint">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>Emergency alert created and saved</span>
          </div>

          {activeAlert.latitude !== null &&
          activeAlert.latitude !== undefined &&
          activeAlert.longitude !== null &&
          activeAlert.longitude !== undefined ? (
            <div className="flex items-start gap-2 text-on-success-tint">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex flex-col">
                <span>Live location attached to alert</span>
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
                Location unavailable — SOS sent without GPS coordinates
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 text-[#1E1E1E]">
            <span className="w-4 h-4 rounded-full border-2 border-sos-coral bg-sos-coral/20 flex items-center justify-center shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-sos-coral" />
            </span>
            <span>
              {contacts.length > 0
                ? `Alert sent to ${contacts.length} trusted ${contacts.length === 1 ? 'contact' : 'contacts'}`
                : 'No emergency contacts saved in database yet'}
            </span>
          </div>

          {contacts.length > 0 && (
            <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {contacts.map((contact) => (
                <div
                  key={contact.id}
                  className="p-2.5 rounded-lg bg-light-surface-container-low border border-[#1E1E1E] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-pastel-butter border border-[#1E1E1E] text-[#1E1E1E] font-serif text-label-sm font-bold flex items-center justify-center shrink-0">
                      {contact.initials}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-label-md font-bold text-[#1E1E1E] truncate">
                        {contact.name}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant flex items-center gap-1 truncate">
                        <Phone className="w-3 h-3 shrink-0" />
                        {contact.phone}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-pastel-mint border border-[#1E1E1E] text-[10px] font-semibold text-[#1E1E1E] shrink-0">
                    {contact.relationship}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Tracking Link Share */}
        <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between">
          <span className="font-body text-label-sm text-light-on-surface-variant">
            Shareable Live Tracking Link
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center gap-1.5 font-body text-label-sm font-semibold text-[#1E1E1E] hover:underline cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
          </button>
        </div>
      </div>
    </Card>
  );
}

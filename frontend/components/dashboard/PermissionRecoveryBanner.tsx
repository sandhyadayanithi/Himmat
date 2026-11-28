'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  HelpCircle,
  MapPin,
  MapPinOff,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { PermissionStatusState } from '@/types/hershield';

interface PermissionRecoveryBannerProps {
  locationPermission: PermissionStatusState;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestLocation: () => void;
  onRequestNotification: () => void;
}

export function PermissionRecoveryBanner({
  locationPermission,
  notificationPermission,
  onRequestLocation,
  onRequestNotification,
}: PermissionRecoveryBannerProps) {
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const hasLocationIssue = locationPermission === 'denied';
  const hasNotificationIssue = notificationPermission === 'denied';

  if (dismissed || (!hasLocationIssue && !hasNotificationIssue)) {
    return null;
  }

  return (
    <>
      <div
        role="alert"
        className="w-full rounded-md bg-pineapple-yellow/15 border border-pineapple-yellow/40 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm animate-in fade-in"
      >
        <div className="flex items-start gap-gutter-sm">
          <ShieldAlert className="w-5 h-5 text-light-on-primary-container shrink-0 mt-0.5" />
          <div className="flex flex-col gap-0.5 text-light-on-primary-container">
            <span className="font-title text-label-lg font-semibold">
              Safety Permissions Needed for Full Protection
            </span>
            <p className="font-body text-body-md opacity-90">
              {hasLocationIssue && hasNotificationIssue
                ? 'Location tracking and push notifications are blocked. Emergency dispatch relies on these.'
                : hasLocationIssue
                ? 'Geolocation access is blocked. HERShield cannot broadcast your live coordinates to emergency contacts.'
                : 'Push notifications are blocked. You might miss safety check prompts and emergency alerts.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          {hasLocationIssue && (
            <button
              type="button"
              onClick={onRequestLocation}
              className="px-3 py-1.5 rounded-md bg-light-surface border border-light-outline font-body text-label-sm font-semibold text-light-on-surface hover:bg-light-surface-container transition-colors cursor-pointer"
            >
              Enable Location
            </button>
          )}

          {hasNotificationIssue && (
            <button
              type="button"
              onClick={onRequestNotification}
              className="px-3 py-1.5 rounded-md bg-light-surface border border-light-outline font-body text-label-sm font-semibold text-light-on-surface hover:bg-light-surface-container transition-colors cursor-pointer"
            >
              Enable Notifications
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="p-1.5 text-light-on-primary-container hover:opacity-75 cursor-pointer"
            title="How to enable permissions"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1.5 text-light-on-primary-container hover:opacity-75 cursor-pointer"
            title="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Permission Unblocking Help Modal */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h4 className="font-headline text-headline-md text-light-on-surface">
                How to Enable Permissions
              </h4>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="font-body text-body-md text-light-on-surface-variant flex flex-col gap-3">
              <p>
                To enable Geolocation and Push Notifications in your browser:
              </p>
              <ol className="list-decimal list-inside space-y-1.5 font-medium text-light-on-surface">
                <li>Click the <strong>Lock / Tune icon</strong> in the browser URL address bar.</li>
                <li>Find <strong>Location</strong> and <strong>Notifications</strong> settings.</li>
                <li>Toggle both permissions to <strong>Allow</strong>.</li>
                <li>Refresh the application to activate real-time protection.</li>
              </ol>
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2 rounded-md bg-pineapple-yellow text-light-on-primary font-semibold text-center cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

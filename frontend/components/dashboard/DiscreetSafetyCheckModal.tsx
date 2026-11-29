'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Lock,
  Radio,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface DiscreetSafetyCheckModalProps {
  isOpen: boolean;
  timeoutSeconds?: number;
  onConfirmSafe: (pin?: string) => void;
  onTriggerDuress: (pin?: string) => void;
  onRequestHelp?: () => void;
  onManualSOS?: () => void;
  onTimeout: () => void;
}

export function DiscreetSafetyCheckModal({
  isOpen,
  timeoutSeconds = 45,
  onConfirmSafe,
  onTriggerDuress,
  onRequestHelp,
  onManualSOS,
  onTimeout,
}: DiscreetSafetyCheckModalProps) {
  const [timeLeft, setTimeLeft] = useState(timeoutSeconds);
  const [enteredPin, setEnteredPin] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);
  const onTimeoutRef = useRef(onTimeout);
  const hasTimedOutRef = useRef(false);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  // Keyboard navigation & accessibility
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onConfirmSafe();
      }
    },
    [isOpen, onConfirmSafe]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  useEffect(() => {
    if (!isOpen) {
      setTimeLeft(timeoutSeconds);
      setEnteredPin('');
      setShowPinInput(false);
      hasTimedOutRef.current = false;
      return;
    }

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isOpen, timeoutSeconds]);

  useEffect(() => {
    if (isOpen && timeLeft === 0 && !hasTimedOutRef.current) {
      hasTimedOutRef.current = true;
      onTimeoutRef.current();
    }
  }, [isOpen, timeLeft]);

  if (!isOpen) return null;

  const handlePinSubmit = () => {
    // If PIN ends in 999 or is standard duress code
    if (enteredPin === '9999' || enteredPin.endsWith('99')) {
      onTriggerDuress(enteredPin);
    } else {
      onConfirmSafe(enteredPin);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-check-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#FCFBF7] border-2 border-[#1E1E1E] shadow-editorial-lg p-gutter-lg flex flex-col gap-gutter-md">
        {/* Subtle, Non-Alarming Header */}
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </span>
            <div>
              <h3
                id="safety-check-title"
                className="font-headline text-headline-md text-light-on-surface"
              >
                Safety Check-in
              </h3>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Unusual acoustic activity noted
              </p>
            </div>
          </div>

          <div
            className="px-2.5 py-1 rounded-full bg-light-primary-container font-mono text-mono-sm text-light-on-primary-container font-semibold tabular-nums"
            aria-live="polite"
          >
            00:{timeLeft < 10 ? `0${timeLeft}` : timeLeft}
          </div>
        </div>

        {/* Informative Guidance */}
        <div className="p-3 rounded-md bg-light-primary-container/40 border border-light-outline-variant font-body text-body-md text-light-on-surface">
          Please confirm you are safe. If this was a momentary sound or conversation spike, tap below to resume normal monitoring.
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          {/* Primary Safe Confirmation */}
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => onConfirmSafe()}
            className="w-full justify-center text-title-md font-semibold"
          >
            <CheckCircle2 className="w-5 h-5 mr-2" />
            I am Safe · Dismiss Check
          </Button>

          {/* Request Assistance / Help */}
          {onRequestHelp && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onRequestHelp}
              className="w-full justify-center text-label-md font-medium"
            >
              <HelpCircle className="w-4 h-4 mr-2" />
              Request Assistance
            </Button>
          )}

          {/* Immediate Emergency SOS */}
          {onManualSOS && (
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={onManualSOS}
              className="w-full justify-center text-label-md font-medium"
            >
              <Radio className="w-4 h-4 mr-2" />
              Immediate SOS Trigger
            </Button>
          )}
        </div>

        {/* PIN Entry Toggle */}
        {!showPinInput ? (
          <button
            type="button"
            onClick={() => setShowPinInput(true)}
            className="text-center font-body text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline cursor-pointer"
          >
            Enter Safe/Duress PIN instead
          </button>
        ) : (
          <div className="flex flex-col gap-2 p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant">
            <label className="font-body text-label-sm text-light-on-surface-variant flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              Safety PIN (Safe: Any / Duress: 9999)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={4}
                value={enteredPin}
                onChange={(e) => setEnteredPin(e.target.value)}
                placeholder="••••"
                className="flex-1 px-3 py-2 rounded border border-light-outline font-mono text-center tracking-widest text-lg"
              />
              <Button type="button" variant="secondary" size="md" onClick={handlePinSubmit}>
                Confirm
              </Button>
            </div>
          </div>
        )}

        {/* Discreet Silent Duress Button */}
        <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
          <button
            type="button"
            onClick={() => onTriggerDuress()}
            className="font-body text-[12px] text-light-on-surface-variant hover:text-danger flex items-center gap-1 cursor-pointer transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Discreetly Signal Distress (Duress)</span>
          </button>

          <span className="font-body text-[11px] text-light-on-surface-variant italic">
            Non-response is not treated as danger
          </span>
        </div>
      </div>
    </div>
  );
}

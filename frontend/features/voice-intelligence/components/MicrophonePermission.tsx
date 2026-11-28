'use client';

import React from 'react';
import { Mic, MicOff, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface MicrophonePermissionProps {
  hasPermission: boolean;
  onRequestPermission: () => Promise<boolean>;
  errorMessage?: string | null;
  isLoading?: boolean;
}

export function MicrophonePermission({
  hasPermission,
  onRequestPermission,
  errorMessage,
  isLoading,
}: MicrophonePermissionProps) {
  if (hasPermission) {
    return (
      <div className="flex items-center gap-2 text-xs font-mono text-success">
        <Mic className="w-3.5 h-3.5 text-success" />
        <span>Microphone Access Granted</span>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-col gap-2">
      <div className="flex items-start gap-2.5">
        <MicOff className="w-4 h-4 text-light-on-surface-variant mt-0.5 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <p className="text-xs font-body font-medium text-light-on-surface">
            Microphone Permission Required
          </p>
          <p className="text-xs text-light-on-surface-variant">
            HERShield monitors ambient audio during active Safety Mode to transcribe speech signals locally and securely.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-1.5 text-xs text-error font-body">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="self-end mt-1">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onRequestPermission}
          disabled={isLoading}
        >
          {isLoading ? 'Requesting...' : 'Grant Access'}
        </Button>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Safely log error without letting uncaught events bubble
    if (error instanceof Error) {
      console.warn('Global error boundary intercepted:', error.message);
    } else {
      console.warn('Global error boundary intercepted event/object:', error);
    }
  }, [error]);

  const rawMessage = error?.message;
  const displayMessage =
    rawMessage && rawMessage !== '[object Event]'
      ? rawMessage
      : 'A client-side event or network error occurred. Please refresh or try again.';

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-light-surface text-light-on-surface">
      <div className="max-w-md w-full p-6 rounded-lg bg-light-surface border border-light-outline-variant shadow-lg flex flex-col items-center text-center gap-4">
        <span className="w-12 h-12 rounded-full bg-danger-tint text-danger flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Something unexpected occurred
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {displayMessage}
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={() => reset()}
          className="font-semibold"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Reload Component
        </Button>
      </div>
    </div>
  );
}

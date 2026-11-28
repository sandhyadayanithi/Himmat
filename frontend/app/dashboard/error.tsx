'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (error instanceof Error) {
      console.warn('Dashboard error boundary intercepted:', error.message);
    } else {
      console.warn('Dashboard error boundary intercepted event/object:', error);
    }
  }, [error]);

  const rawMessage = error?.message;
  const displayMessage =
    rawMessage && rawMessage !== '[object Event]'
      ? rawMessage
      : 'A dashboard telemetry or map event issue was encountered.';

  return (
    <div className="p-gutter-xl max-w-6xl mx-auto flex flex-col items-center justify-center text-center gap-4">
      <div className="p-gutter-lg rounded-lg bg-light-surface-container border border-light-outline-variant flex flex-col items-center gap-3 max-w-md">
        <AlertTriangle className="w-8 h-8 text-pineapple-yellow" />
        <h3 className="font-title text-title-md text-light-on-surface font-semibold">
          Safety Dashboard Notice
        </h3>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {displayMessage}
        </p>
        <Button type="button" variant="primary" onClick={() => reset()}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Reload Dashboard
        </Button>
      </div>
    </div>
  );
}

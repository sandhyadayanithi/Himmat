'use client';

import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';

export function WelcomeSection() {
  const [dateLabel, setDateLabel] = useState('Saturday, Nov 28, 2026');

  useEffect(() => {
    try {
      const formatted = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      setDateLabel(formatted);
    } catch {
      // Keep fallback date
    }
  }, []);

  return (
    <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-light-on-surface">
          Welcome back!
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
          Your safety matters. We&apos;re here with you.
        </p>
      </div>

      <div className="inline-flex items-center gap-gutter-sm px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant self-start sm:self-auto">
        <Calendar className="w-4 h-4 text-light-on-surface-variant" aria-hidden="true" />
        <time className="font-body text-label-md text-light-on-surface tabular-nums" suppressHydrationWarning>
          {dateLabel}
        </time>
      </div>
    </section>
  );
}

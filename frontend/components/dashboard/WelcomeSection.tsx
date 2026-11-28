'use client';

import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { SafetyHeroIllustration } from '@/components/ui/EditorialIllustration';

export function WelcomeSection() {
  const [dateLabel, setDateLabel] = useState('Sunday, Nov 29, 2026');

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
    <section className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
      <div className="flex flex-col gap-3 max-w-xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border-2 border-[#1E1E1E] shadow-editorial-sm self-start">
          <Calendar className="w-3.5 h-3.5 text-[#1E1E1E]" aria-hidden="true" />
          <time className="font-mono text-label-sm font-medium text-[#1E1E1E] tabular-nums">
            {dateLabel}
          </time>
        </div>

        <h1 className="font-serif font-bold text-3xl sm:text-4xl tracking-tight text-[#1E1E1E] leading-tight">
          Walk with calm.{' '}
          <span className="inline-block bg-pastel-pink px-2.5 py-0.5 rounded-lg border-2 border-[#1E1E1E] shadow-editorial-sm -rotate-1">
            Your safety shield
          </span>{' '}
          is ready.
        </h1>

        <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
          One tap starts discreet voice &amp; location protection. Need help right away? Use{' '}
          <span className="font-semibold text-[#1E1E1E]">Urgent SOS</span> anytime.
        </p>
      </div>

      <div className="hidden sm:flex items-center justify-center shrink-0">
        <SafetyHeroIllustration className="w-52 h-36" />
      </div>
    </section>
  );
}

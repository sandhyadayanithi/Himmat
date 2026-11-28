'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import type { LocationTelemetry } from '@/types/hershield';

interface SafetyMapProps {
  location: LocationTelemetry | null;
  trail?: LocationTelemetry[];
  zoom?: number;
  interactive?: boolean;
  className?: string;
}

// Dynamically import OpenStreetMap client-side only (disables Next.js SSR for Leaflet)
const DynamicOSM = dynamic(() => import('./OpenStreetMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[220px] bg-light-surface-container-low flex flex-col items-center justify-center gap-2 text-light-on-surface-variant">
      <Loader2 className="w-6 h-6 animate-spin text-pineapple-yellow" />
      <span className="font-body text-label-sm">Loading OpenStreetMap...</span>
    </div>
  ),
});

export function SafetyMap(props: SafetyMapProps) {
  return <DynamicOSM {...props} />;
}

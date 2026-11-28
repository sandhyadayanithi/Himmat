'use client';

import React, { useState, useEffect } from 'react';
import {
  Compass,
  Crosshair,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SafetyMap } from '@/components/map/SafetyMap';
import type { LocationTelemetry, PermissionStatusState } from '@/types/hershield';

interface LocationMapCardProps {
  location: LocationTelemetry | null;
  trail: LocationTelemetry[];
  permissionState: PermissionStatusState;
  isTracking: boolean;
  onRefreshLocation: () => void;
  onRequestPermission: () => void;
}

export function LocationMapCard({
  location,
  trail,
  permissionState,
  isTracking,
  onRefreshLocation,
  onRequestPermission,
}: LocationMapCardProps) {
  const [mapZoom, setMapZoom] = useState<number>(16);
  const [formattedFixTime, setFormattedFixTime] = useState<string>('');

  useEffect(() => {
    if (location?.timestamp) {
      try {
        setFormattedFixTime(new Date(location.timestamp).toLocaleTimeString());
      } catch {
        setFormattedFixTime('Fix acquired');
      }
    } else {
      setFormattedFixTime('Awaiting fix');
    }
  }, [location?.timestamp]);

  // Telemetry formatting
  const lat = location?.latitude ?? 28.6139;
  const lng = location?.longitude ?? 77.2090;
  const accuracy = Math.round(location?.accuracy ?? 15);
  const speed = location?.speed ? (location.speed * 3.6).toFixed(1) : '0.0';
  const heading = location?.heading ? `${Math.round(location.heading)}°` : 'N/A';

  return (
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center">
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Live Location & Geo-Safety
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Browser Geolocation & OpenStreetMap (OSM)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {permissionState === 'granted' && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRefreshLocation}
              title="Ping GPS Coordinates"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              <span className="text-label-sm">Ping</span>
            </Button>
          )}

          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-label-sm font-mono ${
              isTracking
                ? 'bg-success-tint text-on-success-tint'
                : 'bg-light-surface-container text-light-on-surface-variant'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                isTracking ? 'bg-success animate-pulse' : 'bg-light-outline'
              }`}
            />
            {isTracking ? 'TRACKING' : 'IDLE'}
          </span>
        </div>
      </div>

      {/* Permission Denied / Blocked State */}
      {permissionState === 'denied' && (
        <div className="rounded-md bg-danger-tint border border-danger/20 p-gutter-md flex items-start gap-gutter-sm">
          <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1 text-on-danger">
            <h4 className="font-title text-label-lg font-semibold">Location Access Denied</h4>
            <p className="font-body text-label-sm opacity-90">
              HERShield requires Geolocation access to broadcast your exact location in emergencies.
              Please enable location in your browser site permissions.
            </p>
            <button
              type="button"
              onClick={onRequestPermission}
              className="mt-1 text-left font-body text-label-sm font-semibold underline hover:opacity-80 cursor-pointer"
            >
              Retry Location Permission
            </button>
          </div>
        </div>
      )}

      {/* Permission Prompt State (User has not yet granted consent) */}
      {permissionState === 'prompt' && !isTracking && (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Navigation className="w-5 h-5 text-pineapple-yellow shrink-0" />
            <div className="flex flex-col">
              <span className="font-title text-label-md font-semibold text-light-on-surface">
                Location Consent Required
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Enable live GPS tracking to allow real-time location sharing during safety mode.
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onRequestPermission}
            className="shrink-0"
          >
            Enable Location
          </Button>
        </div>
      )}

      {/* Interactive OpenStreetMap Viewport */}
      <div className="relative w-full h-64 sm:h-72 rounded-md overflow-hidden bg-light-surface-container-low border border-light-outline-variant">
        <SafetyMap
          location={location}
          trail={trail}
          zoom={mapZoom}
          className="w-full h-full"
        />

        {/* Map Control Overlay */}
        <div className="absolute top-2 right-2 z-[1000] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setMapZoom((prev) => Math.min(prev + 1, 19))}
            title="Zoom In"
            className="w-8 h-8 rounded bg-white/90 backdrop-blur-sm border border-light-outline-variant text-light-on-surface font-bold text-sm shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setMapZoom((prev) => Math.max(prev - 1, 10))}
            title="Zoom Out"
            className="w-8 h-8 rounded bg-white/90 backdrop-blur-sm border border-light-outline-variant text-light-on-surface font-bold text-sm shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
          >
            -
          </button>
        </div>
      </div>

      {/* Coordinates and Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm text-center">
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Latitude
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {lat.toFixed(5)}
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Longitude
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {lng.toFixed(5)}
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Speed
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {speed} km/h
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            GPS Accuracy
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            ±{accuracy}m
          </span>
        </div>
      </div>

      {/* Location Footer: Timestamp & External OpenStreetMap Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-body text-light-on-surface-variant pt-1 border-t border-light-outline-variant">
        <span>
          Latest GPS fix:{' '}
          <span className="font-mono text-light-on-surface" suppressHydrationWarning>
            {formattedFixTime || (location?.timestamp ? 'Fix acquired' : 'Awaiting fix')}
          </span>{' '}
          (Sharing: {isTracking ? 'Active' : 'Standby'})
        </span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-pineapple-yellow font-medium hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
        >
          View on OpenStreetMap ↗
        </a>
      </div>
    </Card>
  );
}

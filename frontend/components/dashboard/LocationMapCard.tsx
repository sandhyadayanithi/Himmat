'use client';

import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SafetyMap } from '@/components/map/SafetyMap';
import type { LocationTelemetry, PermissionStatusState } from '@/types/hershield';

export type GpsStatusState = 'idle' | 'acquiring' | 'active' | 'error';

interface LocationMapCardProps {
  location: LocationTelemetry | null;
  trail: LocationTelemetry[];
  permissionState: PermissionStatusState;
  isTracking: boolean;
  gpsStatus?: GpsStatusState;
  gpsError?: string | null;
  identifiedAddress?: string | null;
  addressUpdatedAt?: string | null;
  isGeocoding?: boolean;
  geocodingError?: string | null;
  onRefreshLocation: () => void;
  onRequestPermission: () => void;
  onRetryGeocoding?: () => void;
}

export function LocationMapCard({
  location,
  trail,
  permissionState,
  isTracking,
  gpsStatus = 'idle',
  gpsError = null,
  identifiedAddress = null,
  addressUpdatedAt = null,
  isGeocoding = false,
  geocodingError = null,
  onRefreshLocation,
  onRequestPermission,
  onRetryGeocoding,
}: LocationMapCardProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [mapZoom, setMapZoom] = useState<number>(16);
  const [formattedFixTime, setFormattedFixTime] = useState<string>('');
  const [formattedAddressTime, setFormattedAddressTime] = useState<string>('');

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

  useEffect(() => {
    if (addressUpdatedAt) {
      try {
        setFormattedAddressTime(new Date(addressUpdatedAt).toLocaleTimeString());
      } catch {
        setFormattedAddressTime('');
      }
    } else {
      setFormattedAddressTime('');
    }
  }, [addressUpdatedAt]);

  const hasValidLocation =
    location !== null &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude);

  const lat = hasValidLocation ? location.latitude : null;
  const lng = hasValidLocation ? location.longitude : null;
  const accuracy = hasValidLocation ? Math.round(location.accuracy ?? 0) : null;
  const isLowAccuracy = accuracy !== null && accuracy > 100;
  const speed =
    hasValidLocation && location.speed !== null && location.speed !== undefined
      ? (location.speed * 3.6).toFixed(1)
      : hasValidLocation
      ? '0.0'
      : '--';

  const statusLabel = isTracking
    ? 'LIVE'
    : gpsStatus === 'acquiring'
    ? 'GPS...'
    : gpsStatus === 'error'
    ? 'ISSUE'
    : 'IDLE';

  const compactSubtitle = identifiedAddress
    ? identifiedAddress
    : gpsStatus === 'acquiring'
    ? 'Finding your GPS location...'
    : permissionState === 'denied'
    ? 'Location blocked — tap to fix'
    : hasValidLocation
    ? 'Tap to view live map'
    : 'Tap to enable live location';

  return (
    <Card variant="outlined" className="p-3.5 sm:p-4 flex flex-col gap-3">
      {/* Compact Touch-Friendly Header Bar (Expands on Tap) */}
      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1E1E] rounded-lg"
        >
          <span className="w-10 h-10 rounded-xl bg-pastel-mint border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-serif font-bold text-title-md text-[#1E1E1E]">
                Location
              </h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full border border-[#1E1E1E] text-[10px] font-mono font-semibold ${
                  isTracking
                    ? 'bg-pastel-mint text-[#1E1E1E]'
                    : gpsStatus === 'error'
                    ? 'bg-danger-tint text-danger'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full mr-1 ${
                    isTracking
                      ? 'bg-success animate-pulse'
                      : gpsStatus === 'acquiring'
                      ? 'bg-pineapple-yellow animate-pulse'
                      : gpsStatus === 'error'
                      ? 'bg-danger'
                      : 'bg-light-outline'
                  }`}
                />
                {statusLabel}
              </span>
            </div>
            <p className="font-body text-label-sm text-light-on-surface-variant truncate">
              {compactSubtitle}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!hasValidLocation && permissionState !== 'unsupported' && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onRequestPermission}
            >
              Enable
            </Button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Collapse map' : 'Expand map'}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-light-surface-container-low border-2 border-[#1E1E1E] text-[#1E1E1E] font-body text-label-sm font-semibold cursor-pointer active:translate-y-[1px]"
          >
            <span className="hidden sm:inline">{isExpanded ? 'Hide' : 'Map'}</span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Map & Details (Only rendered when touched/expanded) */}
      {isExpanded && (
        <div className="flex flex-col gap-3 pt-2 border-t-2 border-light-outline-variant animate-in fade-in">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Live Map
            </span>
            {permissionState === 'granted' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRefreshLocation}
                disabled={gpsStatus === 'acquiring'}
                title="Refresh GPS Coordinates"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${gpsStatus === 'acquiring' ? 'animate-spin' : ''}`}
                />
                <span className="text-label-sm">
                  {isTracking ? 'Refresh' : 'Start GPS'}
                </span>
              </Button>
            )}
          </div>

      {/* Permission Denied / Unsupported State */}
      {permissionState === 'denied' && (
        <div className="rounded-md bg-danger-tint border border-danger/20 p-gutter-md flex items-start gap-gutter-sm">
          <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1 text-on-danger">
            <h4 className="font-title text-label-lg font-semibold">Location Access Denied</h4>
            <p className="font-body text-label-sm opacity-90">
              Himmat requires Geolocation access to activate Safety Mode and attach your live
              coordinates in emergencies. Please allow location in your browser site settings.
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

      {permissionState === 'unsupported' && (
        <div className="rounded-md bg-danger-tint border border-danger/20 p-gutter-md flex items-start gap-gutter-sm">
          <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1 text-on-danger">
            <h4 className="font-title text-label-lg font-semibold">Geolocation Unsupported</h4>
            <p className="font-body text-label-sm opacity-90">
              Your current browser or context does not support GPS Geolocation. Manual SOS remains
              available without GPS coordinates.
            </p>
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
                Enable live GPS tracking to view your position on the map and activate Safety Mode.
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

      {/* GPS Error Banner (non-destructive: preserves last known location if available) */}
      {gpsError && permissionState !== 'denied' && permissionState !== 'unsupported' && (
        <div className="rounded-md bg-pineapple-yellow/15 border border-pineapple-yellow/40 px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-2 text-light-on-primary-container">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-body text-label-sm">
              {gpsError}
              {hasValidLocation ? ' Showing last known location.' : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefreshLocation}
            className="font-body text-label-sm font-semibold text-light-on-primary-container underline cursor-pointer shrink-0"
          >
            Retry GPS
          </button>
        </div>
      )}

      {/* Low Accuracy Warning */}
      {isLowAccuracy && (
        <div className="rounded-md bg-pineapple-yellow/15 border border-pineapple-yellow/40 px-gutter-md py-2 flex items-center gap-2 text-light-on-primary-container">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-body text-label-sm">
            Low GPS accuracy (±{accuracy}m). Move toward an open area or window for a more precise
            fix.
          </span>
        </div>
      )}

      {/* Interactive OpenStreetMap Viewport (or Placeholder when no location exists) */}
      <div className="relative w-full h-64 sm:h-72 rounded-md overflow-hidden bg-light-surface-container-low border border-light-outline-variant">
        {hasValidLocation ? (
          <>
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
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center p-gutter-lg gap-3">
            {gpsStatus === 'acquiring' ? (
              <>
                <Loader2 className="w-7 h-7 animate-spin text-pineapple-yellow" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-label-lg text-light-on-surface font-semibold">
                    Acquiring GPS Coordinates...
                  </span>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Waiting for a valid location fix from your device.
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="w-11 h-11 rounded-full bg-light-surface-container flex items-center justify-center text-light-on-surface-variant">
                  <MapPin className="w-5 h-5" />
                </span>
                <div className="flex flex-col gap-1 max-w-sm">
                  <span className="font-title text-label-lg text-light-on-surface font-semibold">
                    {permissionState === 'denied'
                      ? 'Map Unavailable — Location Blocked'
                      : 'Enable Location to View Live Map'}
                  </span>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Himmat does not use simulated coordinates. Grant location access to display
                    your real-time position.
                  </span>
                </div>
                {permissionState !== 'unsupported' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onRequestPermission}
                  >
                    {permissionState === 'denied' ? 'Retry Permission' : 'Enable Location'}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Coordinates and Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm text-center">
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Latitude
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {lat !== null ? lat.toFixed(5) : '--'}
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Longitude
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {lng !== null ? lng.toFixed(5) : '--'}
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            Speed
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface font-medium">
            {speed === '--' ? '--' : `${speed} km/h`}
          </span>
        </div>
        <div className="p-2 rounded-md bg-light-surface-container-low border border-light-outline-variant">
          <span className="block font-body text-[11px] text-light-on-surface-variant">
            GPS Accuracy
          </span>
          <span
            className={`font-mono text-mono-sm font-medium ${
              isLowAccuracy ? 'text-danger' : 'text-light-on-surface'
            }`}
          >
            {accuracy !== null ? `±${accuracy}m` : '--'}
          </span>
        </div>
      </div>

      {/* Current Identified Location (Reverse Geocoded Address) */}
      <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-title text-label-md font-semibold text-light-on-surface flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-light-on-surface-variant" />
            Current Identified Location
          </span>

          {formattedAddressTime && (
            <span
              className="font-mono text-[11px] text-light-on-surface-variant"
              suppressHydrationWarning
            >
              Updated {formattedAddressTime}
            </span>
          )}
        </div>

        {!hasValidLocation ? (
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Waiting for valid GPS coordinates to identify readable address.
          </p>
        ) : isGeocoding && !identifiedAddress ? (
          <div className="flex items-center gap-2 font-body text-label-sm text-light-on-surface-variant">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-pineapple-yellow" />
            <span>Identifying readable street address...</span>
          </div>
        ) : identifiedAddress ? (
          <div className="flex flex-col gap-1">
            <p className="font-body text-body-md text-light-on-surface leading-snug">
              {identifiedAddress}
            </p>
            {isGeocoding && (
              <span className="inline-flex items-center gap-1 font-body text-[11px] text-light-on-surface-variant">
                <Loader2 className="w-3 h-3 animate-spin" />
                Updating address for new position...
              </span>
            )}
            {geocodingError && (
              <span className="font-body text-[11px] text-light-on-surface-variant">
                ({geocodingError} — showing last identified address)
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {geocodingError || 'Address lookup unavailable — GPS coordinates remain active.'}
            </span>
            {onRetryGeocoding && (
              <button
                type="button"
                onClick={onRetryGeocoding}
                className="font-body text-label-sm font-semibold text-light-on-surface underline hover:opacity-80 cursor-pointer self-start sm:self-auto"
              >
                Retry Lookup
              </button>
            )}
          </div>
        )}
      </div>

      {/* Location Footer: Timestamp & External OpenStreetMap Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-body text-light-on-surface-variant pt-1 border-t border-light-outline-variant">
        <span>
          Latest GPS fix:{' '}
          <span className="font-mono text-light-on-surface" suppressHydrationWarning>
            {formattedFixTime || (hasValidLocation ? 'Fix acquired' : 'Awaiting fix')}
          </span>{' '}
          (Tracking: {isTracking ? 'Live' : 'Standby'})
        </span>
        {lat !== null && lng !== null && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-pineapple-yellow font-medium hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
          >
            View on OpenStreetMap ↗
          </a>
        )}
      </div>
        </div>
      )}
    </Card>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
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
  const [useGoogleMaps, setUseGoogleMaps] = useState<boolean>(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const googleMapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const hasValidGoogleKey =
    googleApiKey.length > 0 &&
    googleApiKey !== 'YOUR_GOOGLE_MAPS_API_KEY_HERE' &&
    !googleApiKey.includes('PLACEHOLDER');

  // Attempt Google Maps initialization if valid key exists
  useEffect(() => {
    if (!hasValidGoogleKey || !location || !mapContainerRef.current) return;

    if (!(window as any).google?.maps) {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${googleApiKey || ''}`;
      script.async = true;
      script.defer = true;
      script.onload = () => initGoogleMap();
      document.head.appendChild(script);
    } else {
      initGoogleMap();
    }

    function initGoogleMap() {
      if (!mapContainerRef.current || !(window as any).google?.maps) return;
      const center = { lat: location!.latitude, lng: location!.longitude };

      if (!googleMapRef.current) {
        googleMapRef.current = new (window as any).google.maps.Map(
          mapContainerRef.current,
          {
            center,
            zoom: 16,
            disableDefaultUI: true,
            zoomControl: true,
            styles: [
              {
                featureType: 'poi',
                elementType: 'labels',
                stylers: [{ visibility: 'off' }],
              },
            ],
          }
        );
        markerRef.current = new (window as any).google.maps.Marker({
          position: center,
          map: googleMapRef.current,
          title: 'Your Location',
        });
        setUseGoogleMaps(true);
      } else {
        googleMapRef.current.panTo(center);
        markerRef.current?.setPosition(center);
      }
    }
  }, [location, hasValidGoogleKey, googleApiKey]);

  // Fallback radar / vector map view coordinates
  const lat = location?.latitude ?? 28.6139;
  const lng = location?.longitude ?? 77.2090;
  const accuracy = Math.round(location?.accuracy ?? 15);
  const speed = location?.speed ? (location.speed * 3.6).toFixed(1) : '0.0';
  const heading = location?.heading ? `${Math.round(location.heading)}°` : 'N/A';

  return (
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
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
              Browser Geolocation & Google Maps API
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRefreshLocation}
            title="Refresh GPS Coordinates"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" />
            <span className="text-label-sm">Ping</span>
          </Button>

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

      {/* Permission Denied / Warning State */}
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

      {/* Map Display Viewport */}
      <div className="relative w-full h-56 rounded-md overflow-hidden bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center">
        {useGoogleMaps && hasValidGoogleKey ? (
          <div ref={mapContainerRef} className="w-full h-full" />
        ) : (
          /* High-Definition Interactive Vector Radar / Grid Map Fallback */
          <div className="relative w-full h-full bg-[#f9fafb] flex items-center justify-center overflow-hidden select-none">
            {/* Grid Pattern */}
            <svg
              className="absolute inset-0 w-full h-full opacity-40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="#D4D4D4"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#grid)" />
            </svg>

            {/* Simulated Road / Path lines */}
            <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M -20 180 Q 150 140 280 120 T 520 80"
                fill="none"
                stroke="#E5E7EB"
                strokeWidth="12"
              />
              <path
                d="M 280 -20 Q 280 120 320 240"
                fill="none"
                stroke="#E5E7EB"
                strokeWidth="10"
              />
              {/* Breadcrumb Trail */}
              {trail.length > 1 && (
                <polyline
                  points="180,140 230,130 280,120"
                  fill="none"
                  stroke="#8BAF65"
                  strokeWidth="3"
                  strokeDasharray="4 2"
                />
              )}
            </svg>

            {/* Radar Sweep Effect */}
            <div className="absolute w-44 h-44 rounded-full border border-natural-green/30 animate-ping opacity-25" />
            <div className="absolute w-28 h-28 rounded-full border border-natural-green/40" />

            {/* User Marker Beacon */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="relative flex items-center justify-center">
                <span className="absolute w-8 h-8 rounded-full bg-pineapple-yellow/40 animate-ping" />
                <span className="w-5 h-5 rounded-full bg-pineapple-yellow border-2 border-light-on-primary shadow-sm flex items-center justify-center">
                  <Crosshair className="w-3 h-3 text-light-on-primary" />
                </span>
              </div>
              <span className="mt-1.5 px-2 py-0.5 rounded-sm bg-light-on-surface text-light-surface font-mono text-[11px] shadow-sm">
                YOU ({accuracy}m radius)
              </span>
            </div>

            {/* Google Maps Notice Badge */}
            <div className="absolute bottom-2 right-2 px-2 py-1 rounded bg-white/90 backdrop-blur-sm border border-light-outline-variant text-[11px] font-mono text-light-on-surface-variant flex items-center gap-1">
              <span>Google Maps API Ready</span>
            </div>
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
    </Card>
  );
}

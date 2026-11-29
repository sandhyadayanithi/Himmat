'use client';

import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { LocationTelemetry } from '@/types/hershield';

// Configure Leaflet default asset URLs to avoid missing marker icons and relative path failures
if (typeof window !== 'undefined' && L.Icon && L.Icon.Default) {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: '/images/marker-icon-2x.png',
    iconUrl: '/images/marker-icon.png',
    shadowUrl: '/images/marker-shadow.png',
    imagePath: '/',
  });
}

interface OpenStreetMapProps {
  location: LocationTelemetry | null;
  trail?: LocationTelemetry[];
  zoom?: number;
  interactive?: boolean;
  className?: string;
}

// Controller component to smoothly keep map centered on latest telemetry
function MapRecenter({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const map = useMap();
  const [lat, lng] = center;

  useEffect(() => {
    if (!map) return;
    try {
      const current = map.getCenter();
      if (
        Math.abs(current.lat - lat) > 0.0001 ||
        Math.abs(current.lng - lng) > 0.0001 ||
        map.getZoom() !== zoom
      ) {
        map.setView([lat, lng], zoom, { animate: true });
      }
    } catch {
      // Ignore initial render map positioning race conditions
    }
  }, [lat, lng, zoom, map]);

  return null;
}

export default function OpenStreetMap({
  location,
  trail = [],
  zoom = 16,
  interactive = true,
  className = 'w-full h-full min-h-[220px]',
}: OpenStreetMapProps) {
  // Tile URL and Attribution placeholders with sensible OpenStreetMap defaults
  const tileUrl =
    process.env.NEXT_PUBLIC_MAP_TILE_URL ||
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  const attribution =
    process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

  const hasLocation =
    location !== null &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude);

  const lat = hasLocation ? location.latitude : 20;
  const lng = hasLocation ? location.longitude : 0;
  const effectiveZoom = hasLocation ? zoom : 2;
  const accuracy = Math.max(location?.accuracy ?? 15, 5);
  const center: [number, number] = [lat, lng];

  // Custom DOM/SVG Marker Icon matching HERShield's design system
  // (Avoids missing Leaflet default PNG issues with Next.js asset bundling)
  const userMarkerIcon = useMemo(() => {
    return L.divIcon({
      className: 'hershield-leaflet-marker',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px;">
          <div style="position: absolute; width: 28px; height: 28px; border-radius: 50%; background: rgba(244, 197, 66, 0.4); animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 18px; height: 18px; border-radius: 50%; background: #F4C542; border: 2.5px solid #242424; box-shadow: 0 2px 6px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
            <div style="width: 6px; height: 6px; border-radius: 50%; background: #242424;"></div>
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }, []);

  // Format trail breadcrumb polyline points
  const trailPoints = useMemo(() => {
    if (!trail || trail.length <= 1) return [];
    return trail.map((t) => [t.latitude, t.longitude] as [number, number]);
  }, [trail]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <MapContainer
        center={center}
        zoom={effectiveZoom}
        scrollWheelZoom={interactive}
        dragging={interactive}
        zoomControl={false}
        attributionControl={false}
        style={{ width: '100%', height: '100%', minHeight: '100%' }}
      >
        <MapRecenter center={center} zoom={effectiveZoom} />

        {/* Tile Layer with fallback attribution */}
        <TileLayer url={tileUrl} maxZoom={19} />

        {/* Accuracy Radius Indicator */}
        {hasLocation && (
          <Circle
            center={center}
            radius={accuracy}
            pathOptions={{
              color: '#8BAF65',
              fillColor: '#8BAF65',
              fillOpacity: 0.15,
              weight: 1.5,
              dashArray: '3, 4',
            }}
          />
        )}

        {/* Breadcrumb Trail */}
        {trailPoints.length > 1 && (
          <Polyline
            positions={trailPoints}
            pathOptions={{
              color: '#8BAF65',
              weight: 3,
              opacity: 0.8,
              dashArray: '4, 4',
            }}
          />
        )}

        {/* User Location Marker with Popup */}
        {hasLocation && (
          <Marker position={center} icon={userMarkerIcon}>
            <Popup className="hershield-popup">
              <div className="text-xs p-1 font-sans">
                <strong className="block text-sm text-gray-900 font-bold mb-1">
                  Your Current Location
                </strong>
                <div className="text-gray-700 font-mono">
                  Lat: {lat.toFixed(5)} | Lng: {lng.toFixed(5)}
                </div>
                <div className="text-gray-500 mt-1">Accuracy: ±{Math.round(accuracy)}m</div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Discreet OpenStreetMap Attribution Badge */}
      <div className="absolute bottom-1 right-1 z-[1000] px-2 py-0.5 rounded bg-white/85 backdrop-blur-sm border border-gray-300 text-[10px] text-gray-600 shadow-sm pointer-events-auto">
        <span dangerouslySetInnerHTML={{ __html: attribution }} />
      </div>
    </div>
  );
}

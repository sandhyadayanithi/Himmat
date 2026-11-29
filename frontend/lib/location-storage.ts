import type { LocationTelemetry } from '@/types/hershield';

const LOCATION_STORAGE_KEY = 'hershield_last_known_location_v1';
const MAX_TRAIL_POINTS = 40;

export interface PersistedLocationState {
  location: LocationTelemetry;
  trail: LocationTelemetry[];
  identifiedAddress: string | null;
  addressUpdatedAt: string | null;
  geocodedCoords: { latitude: number; longitude: number } | null;
}

export function isValidCoordinates(latitude: unknown, longitude: unknown): boolean {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return false;
  return true;
}

/**
 * Compute great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function loadPersistedLocation(): PersistedLocationState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedLocationState>;
    if (
      !parsed?.location ||
      !isValidCoordinates(parsed.location.latitude, parsed.location.longitude)
    ) {
      return null;
    }

    const validTrail = Array.isArray(parsed.trail)
      ? parsed.trail
          .filter((pt) => pt && isValidCoordinates(pt.latitude, pt.longitude))
          .slice(-MAX_TRAIL_POINTS)
      : [parsed.location];

    const geocodedCoords =
      parsed.geocodedCoords &&
      isValidCoordinates(parsed.geocodedCoords.latitude, parsed.geocodedCoords.longitude)
        ? parsed.geocodedCoords
        : null;

    return {
      location: parsed.location,
      trail: validTrail,
      identifiedAddress:
        typeof parsed.identifiedAddress === 'string' && parsed.identifiedAddress.trim()
          ? parsed.identifiedAddress
          : null,
      addressUpdatedAt:
        typeof parsed.addressUpdatedAt === 'string' ? parsed.addressUpdatedAt : null,
      geocodedCoords,
    };
  } catch {
    return null;
  }
}

export function savePersistedLocation(state: PersistedLocationState): void {
  if (typeof window === 'undefined') return;
  if (!isValidCoordinates(state.location.latitude, state.location.longitude)) return;
  try {
    const payload: PersistedLocationState = {
      location: state.location,
      trail: state.trail.slice(-MAX_TRAIL_POINTS),
      identifiedAddress: state.identifiedAddress,
      addressUpdatedAt: state.addressUpdatedAt,
      geocodedCoords: state.geocodedCoords,
    };
    window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-browsing restrictions
  }
}

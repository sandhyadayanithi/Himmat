/**
 * Optional Nominatim Reverse Geocoding helper for HERShield.
 * Uses OpenStreetMap Nominatim with respectful rate limiting and in-memory cache.
 */

const NOMINATIM_BASE_URL =
  process.env.NEXT_PUBLIC_NOMINATIM_BASE_URL ||
  process.env.NOMINATIM_BASE_URL ||
  'https://nominatim.openstreetmap.org';

const geocodeCache = new Map<string, { address: string; timestamp: number }>();
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache per coordinate

export interface ReverseGeocodeResult {
  ok: boolean;
  address: string | null;
  error?: string;
}

/**
 * Reverse geocode latitude and longitude to a human-readable address with status details.
 * Respects OpenStreetMap usage policies with in-memory caching.
 */
export async function reverseGeocodeDetailed(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { ok: false, address: null, error: 'Invalid coordinates' };
  }

  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = geocodeCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ok: true, address: cached.address };
  }

  try {
    const url = `${NOMINATIM_BASE_URL.replace(/\/$/, '')}/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        address: null,
        error: `Geocoding service returned HTTP ${response.status}`,
      };
    }

    const data = await response.json();
    const address =
      typeof data?.display_name === 'string' && data.display_name.trim()
        ? data.display_name.trim()
        : null;

    if (address) {
      geocodeCache.set(cacheKey, { address, timestamp: Date.now() });
      return { ok: true, address };
    }

    return {
      ok: false,
      address: null,
      error: 'No readable street address found for these coordinates',
    };
  } catch {
    return {
      ok: false,
      address: null,
      error: 'Unable to reach address lookup service',
    };
  }
}

/**
 * Reverse geocode latitude and longitude to a human-readable address.
 */
export async function reverseGeocodeNominatim(
  latitude: number,
  longitude: number
): Promise<string | null> {
  const result = await reverseGeocodeDetailed(latitude, longitude);
  return result.address;
}

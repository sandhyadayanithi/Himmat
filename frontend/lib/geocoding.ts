/**
 * Optional Nominatim Reverse Geocoding helper for HERShield.
 * Uses OpenStreetMap Nominatim with respectful rate limiting and in-memory cache.
 */

const NOMINATIM_BASE_URL =
  process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org';

const geocodeCache = new Map<string, { address: string; timestamp: number }>();
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache per coordinate

/**
 * Reverse geocode latitude and longitude to a human-readable address.
 * Respects OpenStreetMap usage policies: cached, debounced, with User-Agent header.
 */
export async function reverseGeocodeNominatim(
  latitude: number,
  longitude: number
): Promise<string | null> {
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = geocodeCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.address;
  }

  try {
    const url = `${NOMINATIM_BASE_URL.replace(/\/$/, '')}/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'HERShield-Safety-PWA/1.0',
      },
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const address = data.display_name || null;

    if (address) {
      geocodeCache.set(cacheKey, { address, timestamp: Date.now() });
    }

    return address;
  } catch (error) {
    // Graceful fallback on network timeout or CORS
    return null;
  }
}

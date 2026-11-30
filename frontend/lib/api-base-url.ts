import { Capacitor } from '@capacitor/core';

/**
 * Resolve the FastAPI backend base URL across Web/PWA and Capacitor Android.
 * On Android emulators, localhost/127.0.0.1 maps to 10.0.2.2 (host loopback).
 */
export function getApiBaseUrl(): string {
  const isNativeAndroid =
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android';

  const rawUrl =
    (isNativeAndroid ? process.env.NEXT_PUBLIC_ANDROID_API_URL : undefined) ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'https://himmat-zrbs.onrender.com';

  let cleaned = rawUrl.replace(/\/+$/, '');

  // Local development uvicorn/FastAPI servers run over plain HTTP.
  // Prevent accidental https:// on localhost/127.0.0.1/10.0.2.2 which triggers SSL handshake errors.
  if (/^https:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?/i.test(cleaned)) {
    cleaned = cleaned.replace(/^https:/i, 'http:');
  }

  if (isNativeAndroid) {
    return cleaned.replace(
      /^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i,
      '$110.0.2.2'
    );
  }

  return cleaned;
}

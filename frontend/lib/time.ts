/**
 * Consistent timezone parsing and formatting utilities for HerShield / Himmat.
 *
 * Ensures all ISO 8601 UTC server timestamps (with or without 'Z') are
 * accurately parsed in UTC and converted to the user's local timezone
 * (Asia/Kolkata, IST) strictly for display.
 */

export const DEFAULT_APP_TIMEZONE = 'Asia/Kolkata';

/**
 * Safely parses any ISO 8601 string as a UTC Date object.
 * If the string lacks a timezone suffix (e.g. from naive DB storage),
 * 'Z' is appended to prevent the browser from misinterpreting it as local time.
 */
export function parseUtcDate(isoString?: string | null): Date | null {
  if (!isoString) return null;
  const trimmed = isoString.trim();
  if (!trimmed) return null;

  // Append 'Z' if no timezone offset or 'Z' is present
  const hasTimezone = trimmed.endsWith('Z') || /[+-]\d{2}(:\d{2})?$/.test(trimmed);
  const normalized = hasTimezone ? trimmed : `${trimmed}Z`;

  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a UTC ISO timestamp into the local date and time string in Asia/Kolkata.
 * Example output: "30 Nov 2026, 2:17 am"
 */
export function formatLocalDateTime(
  isoString?: string | null,
  options?: Intl.DateTimeFormatOptions,
  timeZone: string = DEFAULT_APP_TIMEZONE
): string {
  const date = parseUtcDate(isoString);
  if (!date) return '—';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  };

  return date.toLocaleString('en-IN', { ...defaultOptions, ...options });
}

/**
 * Formats a UTC ISO timestamp into a local time-only string in Asia/Kolkata.
 * Example output: "2:17 am" or "2:17:32 am" (if includeSeconds is true)
 */
export function formatLocalTime(
  isoString?: string | null,
  includeSeconds = false,
  timeZone: string = DEFAULT_APP_TIMEZONE
): string {
  const date = parseUtcDate(isoString);
  if (!date) return '—';

  const options: Intl.DateTimeFormatOptions = {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  };

  if (includeSeconds) {
    options.second = '2-digit';
  }

  return date.toLocaleTimeString('en-IN', options);
}

/**
 * Formats an alert trigger time, returning local time or fallback 'Just now'.
 */
export function formatTriggerTime(
  isoString?: string | null,
  includeSeconds = true,
  timeZone: string = DEFAULT_APP_TIMEZONE
): string {
  if (!isoString) return 'Just now';
  const formatted = formatLocalTime(isoString, includeSeconds, timeZone);
  return formatted === '—' ? 'Just now' : formatted;
}

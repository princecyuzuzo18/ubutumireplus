/**
 * Event times are stored as wall-clock values plus an IANA timezone. Browsers
 * must not silently interpret them in the viewer's local timezone, otherwise
 * a guest in another country sees the wrong countdown and calendar entry.
 */

const FALLBACK_TIMEZONE = 'Africa/Kigali';

function safeZone(timeZone?: string | null): string {
  if (!timeZone) return FALLBACK_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return FALLBACK_TIMEZONE;
  }
}

/** Offset (ms) of a timezone at a given instant, computed via Intl (no deps). */
function offsetAt(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value || 0);
  const wallAsUtc = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Converts an event's wall-clock date/time in its timezone to a real instant. */
export function zonedDateTimeToDate(date: string, time: string, timeZone?: string | null): Date | null {
  const match = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const timeMatch = String(time || '12:00').match(/^(\d{1,2}):(\d{2})/);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(timeMatch?.[1] ?? 12);
  const minute = Number(timeMatch?.[2] ?? 0);
  const zone = safeZone(timeZone);
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let instant = guess - offsetAt(new Date(guess), zone);
  // One refinement handles DST transitions near the event time.
  const refined = guess - offsetAt(new Date(instant), zone);
  if (refined !== instant) instant = refined;
  return new Date(instant);
}

/** Formats an event date/time for the event's timezone, not the browser's. */
export function formatEventDateTime(
  date: string,
  time: string,
  timeZone?: string | null,
  locale = 'en',
): string {
  const instant = zonedDateTimeToDate(date, time, timeZone);
  if (!instant) return `${date} ${time}`.trim();
  const localeMap: Record<string, string> = { en: 'en-GB', rw: 'rw-RW', fr: 'fr-FR' };
  try {
    return new Intl.DateTimeFormat(localeMap[locale] || 'en-GB', {
      timeZone: safeZone(timeZone),
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(instant);
  } catch {
    return `${date} ${time}`.trim();
  }
}

/** iCalendar UTC timestamp for an event's wall-clock time in its timezone. */
export function toIcsUtc(date: string, time: string, timeZone?: string | null): string {
  const instant = zonedDateTimeToDate(date, time, timeZone);
  if (!instant) return `${String(date).replace(/-/g, '')}T120000Z`;
  return `${instant.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/** Escapes text values per RFC 5545 so punctuation cannot corrupt the file. */
export function icsEscape(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

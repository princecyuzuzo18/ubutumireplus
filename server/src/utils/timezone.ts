/** Default business timezone for UBUTUMIRE PLUS events and daily reports. */
export const DEFAULT_EVENT_TIMEZONE = 'Africa/Kigali';

/** Returns YYYY-MM-DD for the given IANA timezone (Kigali by default). */
export function todayInZone(timeZone: string = DEFAULT_EVENT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const value = (type: string) => parts.find((part) => part.type === type)?.value || '';
    return `${value('year')}-${value('month')}-${value('day')}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

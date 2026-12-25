import { describe, expect, it } from 'vitest';
import { getCalendarDateKey } from './calendar';

describe('timezone-aware calendar dates', () => {
  it('uses the occurrence timezone rather than the browser timezone', () => {
    const instant = '2026-12-25T23:30:00.000Z';
    expect(getCalendarDateKey(instant, 'UTC')).toBe('2026-12-25');
    expect(getCalendarDateKey(instant, 'Europe/Paris')).toBe('2026-12-26');
  });

  it('handles daylight-saving transitions using the named timezone', () => {
    expect(getCalendarDateKey('2026-03-29T00:30:00.000Z', 'Europe/Paris')).toBe('2026-03-29');
    expect(getCalendarDateKey('2026-03-29T22:30:00.000Z', 'Europe/Paris')).toBe('2026-03-30');
  });

  it('returns null for invalid date input', () => {
    expect(getCalendarDateKey('not-a-date', 'UTC')).toBeNull();
  });

  it('falls back to the local calendar when a timezone identifier is invalid', () => {
    const localNoon = new Date(2026, 11, 25, 12, 0, 0).toISOString();
    const expectedLocalDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(localNoon));
    expect(getCalendarDateKey(localNoon, 'Invalid/Timezone')).toBe(expectedLocalDate);
  });
});

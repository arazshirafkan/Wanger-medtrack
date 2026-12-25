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
    expect(getCalendarDateKey('2026-12-25T12:00:00.000Z', 'Invalid/Timezone')).toMatch(/^2026-12-25$/);
  });
});

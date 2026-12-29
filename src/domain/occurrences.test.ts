import { describe, expect, it } from 'vitest';
import { getUpcomingOccurrences } from './occurrences';

describe('getUpcomingOccurrences', () => {
  const now = Date.parse('2026-12-25T12:00:00.000Z');
  const occurrences = [
    { id: 'later', scheduledFor: '2026-12-25T18:00:00.000Z' },
    { id: 'past', scheduledFor: '2026-12-25T06:00:00.000Z' },
    { id: 'soon', scheduledFor: '2026-12-25T13:00:00.000Z' },
    { id: 'middle', scheduledFor: '2026-12-25T15:00:00.000Z' },
    { id: 'invalid', scheduledFor: 'not-a-date' },
    { id: 'last', scheduledFor: '2026-12-25T20:00:00.000Z' },
  ];

  it('filters past and invalid timestamps, sorts chronologically, and applies the limit', () => {
    expect(getUpcomingOccurrences(occurrences, now).map(({ id }) => id))
      .toEqual(['soon', 'middle', 'later']);
  });

  it('does not mutate the caller array', () => {
    const input = [...occurrences];
    getUpcomingOccurrences(input, now);
    expect(input).toEqual(occurrences);
  });

  it('returns an empty list for invalid limits or invalid current time', () => {
    expect(getUpcomingOccurrences(occurrences, now, 0)).toEqual([]);
    expect(getUpcomingOccurrences(occurrences, now, -1)).toEqual([]);
    expect(getUpcomingOccurrences(occurrences, Number.NaN)).toEqual([]);
  });

  it('includes an occurrence exactly at the current instant', () => {
    expect(getUpcomingOccurrences([{ id: 'now', scheduledFor: new Date(now).toISOString() }], now))
      .toHaveLength(1);
  });
});

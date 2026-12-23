import { describe, expect, it } from 'vitest';
import { selectUpcomingNativeDoseAlarms, type NativeDoseAlarm } from './native-alarms';

describe('selectUpcomingNativeDoseAlarms', () => {
  const now = Date.parse('2026-12-23T12:00:00.000Z');
  const alarm = (occurrenceId: string, scheduledFor: string): NativeDoseAlarm => ({
    occurrenceId,
    scheduledFor,
  });

  it('keeps only future, incomplete occurrences within the rolling 14-day window', () => {
    const occurrences = [
      alarm('future', '2026-12-23T12:05:00.000Z'),
      alarm('completed', '2026-12-23T12:10:00.000Z'),
      alarm('past', '2026-12-23T11:59:00.000Z'),
      alarm('too-far', '2027-01-07T12:00:01.000Z'),
      alarm('invalid', 'not-a-date'),
    ];

    expect(selectUpcomingNativeDoseAlarms(
      occurrences,
      new Set(['completed']),
      now,
    )).toEqual([occurrences[0]]);
  });

  it('includes an occurrence exactly at the end of the scheduling horizon', () => {
    const occurrence = alarm('edge', '2027-01-06T12:00:00.000Z');
    expect(selectUpcomingNativeDoseAlarms([occurrence], new Set(), now)).toEqual([occurrence]);
  });

  it('returns no alarms when all occurrences are completed', () => {
    const occurrence = alarm('done', '2026-12-24T12:00:00.000Z');
    expect(selectUpcomingNativeDoseAlarms([occurrence], new Set(['done']), now)).toEqual([]);
  });
});

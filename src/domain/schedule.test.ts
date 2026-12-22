import { describe, expect, it } from 'vitest';
import { parseDailyTimes, toDailyScheduleRules } from './schedule';

describe('daily medication schedule rules', () => {
  it('parses valid 24-hour times and sorts them', () => {
    expect(parseDailyTimes('20:00, 08:00')).toEqual(['08:00', '20:00']);
  });

  it('allows an empty schedule when the user has not entered times', () => {
    expect(parseDailyTimes('  ')).toEqual([]);
  });

  it('rejects free-text dosing instructions as a schedule', () => {
    expect(() => parseDailyTimes('once daily')).toThrow();
  });

  it('rejects invalid hour and minute values', () => {
    expect(() => parseDailyTimes('24:00')).toThrow();
    expect(() => parseDailyTimes('08:75')).toThrow();
  });

  it('rejects duplicate times rather than silently duplicating reminders', () => {
    expect(() => parseDailyTimes('08:00, 08:00')).toThrow();
  });

  it('maps valid times to explicit daily schedule rules', () => {
    expect(toDailyScheduleRules(['08:00'])).toEqual([
      { local_time: '08:00', days_of_week: [0, 1, 2, 3, 4, 5, 6] },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  createDoseOccurrenceKey,
  getDoseStatus,
  isValidCorrection,
  validateDoseEvent,
  type DoseEvent,
} from './dose';

const baseEvent: DoseEvent = {
  id: 'event-1',
  occurrenceId: 'occurrence-1',
  status: 'taken',
  reportedAt: '2026-12-23T08:00:00.000Z',
};

describe('dose event domain rules', () => {
  it('does not infer a dose status when no user event exists', () => {
    expect(getDoseStatus([])).toBe('not_recorded');
  });

  it('uses the most recent user-reported event', () => {
    expect(getDoseStatus([
      baseEvent,
      { ...baseEvent, id: 'event-2', status: 'uncertain', reportedAt: '2026-12-23T09:00:00.000Z' },
    ])).toBe('uncertain');
  });

  it('uses a stable tie-break when timestamps match', () => {
    expect(getDoseStatus([
      baseEvent,
      { ...baseEvent, id: 'event-2', status: 'skipped' },
    ])).toBe('skipped');
  });

  it('rejects invalid event payloads', () => {
    expect(validateDoseEvent({
      occurrenceId: '',
      status: 'taken',
      reportedAt: 'not-a-date',
      note: 'x'.repeat(1001),
    })).toHaveLength(3);
  });

  it('accepts a valid event payload', () => {
    expect(validateDoseEvent({
      occurrenceId: 'occurrence-1',
      status: 'skipped',
      reportedAt: '2026-12-23T09:00:00.000Z',
    })).toEqual([]);
  });

  it('creates a deterministic occurrence key independent of timezone formatting', () => {
    expect(createDoseOccurrenceKey({
      id: 'occurrence-1',
      medicationId: 'med-1',
      scheduledFor: '2026-12-23T09:00:00+01:00',
      timezone: 'Europe/Berlin',
    })).toBe('med-1:2026-12-23T08:00:00.000Z');
  });

  it('allows a correction only when it references the same occurrence event', () => {
    expect(isValidCorrection({
      occurrenceId: 'occurrence-1',
      status: 'uncertain',
      reportedAt: '2026-12-23T10:00:00.000Z',
      correctionOf: 'event-1',
    }, baseEvent)).toBe(true);
  });

  it('rejects corrections that target another occurrence', () => {
    expect(isValidCorrection({
      occurrenceId: 'occurrence-2',
      status: 'uncertain',
      reportedAt: '2026-12-23T10:00:00.000Z',
      correctionOf: 'event-1',
    }, baseEvent)).toBe(false);
  });
});

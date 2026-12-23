import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from } }));

import { loadDoseHistory } from './dose-history';

function queryResult(data: unknown[]) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order']) {
    builder[method] = vi.fn(() => builder);
  }
  builder.range = vi.fn(async () => ({ data, error: null }));
  builder.in = vi.fn(async () => ({ data, error: null }));
  return builder;
}

describe('loadDoseHistory', () => {
  beforeEach(() => from.mockReset());

  it('loads beyond the rolling occurrence window and paginates without dropping records', async () => {
    const firstPage = Array.from({ length: 500 }, (_, index) => ({
      id: `event-${index}`, occurrence_id: `occurrence-${index}`,
      event_type: 'taken', reported_at: new Date(2026, 0, 1, 0, index).toISOString(), correction_of: null,
    }));
    const secondPage = [{
      id: 'event-500', occurrence_id: 'occurrence-500',
      event_type: 'uncertain', reported_at: new Date(2025, 0, 1).toISOString(), correction_of: null,
    }];
    const eventQueries = [queryResult(firstPage), queryResult(secondPage)];
    const occurrenceRows = Array.from({ length: 501 }, (_, index) => ({
      id: `occurrence-${index}`, medication_id: 'medication-1', scheduled_for: new Date(2025, 0, 1).toISOString(),
    }));
    const occurrenceQuery = queryResult(occurrenceRows);
    const medicationQuery = queryResult([{ id: 'medication-1', display_name: 'Medication A' }]);
    const tableSequence = [
      'dose_events', 'dose_events',
      'dose_occurrences', 'dose_occurrences', 'dose_occurrences',
      'medications',
    ];
    from.mockImplementation(() => {
      const table = tableSequence.shift();
      if (table === 'dose_events') return eventQueries.shift();
      if (table === 'dose_occurrences') return occurrenceQuery;
      if (table === 'medications') return medicationQuery;
      throw new Error(`Unexpected query sequence: ${String(table)}`);
    });

    const rows = await loadDoseHistory('user-1');

    expect(rows).toHaveLength(501);
    expect(rows[0].id).toBe('event-0');
    expect(rows[500].id).toBe('event-500');
    expect(rows[500].status).toBe('uncertain');
    expect(rows.every((row) => row.medicationName === 'Medication A')).toBe(true);
    expect(from).toHaveBeenCalledTimes(6);
  });

  it('returns an empty history without querying occurrence or medication tables', async () => {
    from.mockImplementation(() => queryResult([]));
    await expect(loadDoseHistory('user-1')).resolves.toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });
});

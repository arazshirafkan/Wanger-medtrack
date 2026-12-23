import { supabase } from '../lib/supabase';

export interface DoseHistoryRecord {
  id: string;
  occurrenceId: string;
  medicationName: string;
  status: 'taken' | 'skipped' | 'uncertain';
  reportedAt: string;
  scheduledFor: string;
  correctionOf: string | null;
}

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

/** Loads the full user-owned append-only dose ledger, not just the rolling schedule window. */
export async function loadDoseHistory(userId: string): Promise<DoseHistoryRecord[]> {
  const db = client();
  const pageSize = 500;
  const events: Array<{ id: string; occurrence_id: string; event_type: DoseHistoryRecord['status']; reported_at: string; correction_of: string | null }> = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from('dose_events')
      .select('id, occurrence_id, event_type, reported_at, correction_of')
      .eq('user_id', userId)
      .order('reported_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    events.push(...page);
    if (page.length < pageSize) break;
  }

  const occurrenceIds = [...new Set(events.map((event) => event.occurrence_id))];
  const occurrenceRows: Array<{ id: string; medication_id: string; scheduled_for: string }> = [];
  for (let offset = 0; offset < occurrenceIds.length; offset += 200) {
    const ids = occurrenceIds.slice(offset, offset + 200);
    const { data, error } = await db.from('dose_occurrences')
      .select('id, medication_id, scheduled_for')
      .eq('user_id', userId)
      .in('id', ids);
    if (error) throw error;
    occurrenceRows.push(...(data ?? []));
  }

  const medicationIds = [...new Set(occurrenceRows.map((row) => row.medication_id))];
  const medicationRows: Array<{ id: string; display_name: string }> = [];
  for (let offset = 0; offset < medicationIds.length; offset += 200) {
    const ids = medicationIds.slice(offset, offset + 200);
    const { data, error } = await db.from('medications')
      .select('id, display_name')
      .eq('user_id', userId)
      .in('id', ids);
    if (error) throw error;
    medicationRows.push(...(data ?? []));
  }

  const occurrenceById = new Map(occurrenceRows.map((row) => [row.id, row]));
  const medicationById = new Map(medicationRows.map((row) => [row.id, row.display_name]));
  return events.flatMap((event) => {
    const occurrence = occurrenceById.get(event.occurrence_id);
    if (!occurrence) return [];
    return [{
      id: event.id,
      occurrenceId: event.occurrence_id,
      medicationName: medicationById.get(occurrence.medication_id) ?? 'داروی بایگانی‌شده',
      status: event.event_type,
      reportedAt: event.reported_at,
      scheduledFor: occurrence.scheduled_for,
      correctionOf: event.correction_of,
    }];
  });
}

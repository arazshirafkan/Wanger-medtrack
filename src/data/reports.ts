import { supabase } from '../lib/supabase';
import { getDoseStatus, type DoseEvent, type DoseStatus } from '../domain/dose';

export interface DoseReportRow {
  occurrenceId: string;
  medicationName: string;
  scheduledFor: string;
  timezone: string;
  status: DoseStatus;
  reportedAt: string | null;
}

export interface DoseReport {
  from: string;
  to: string;
  rows: DoseReportRow[];
  total: number;
  taken: number;
  skipped: number;
  uncertain: number;
  notRecorded: number;
  reported: number;
}

export async function loadDoseReport(userId: string, days = 30): Promise<DoseReport> {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - Math.max(1, Math.min(days, 90)));

  const { data: occurrences, error: occurrenceError } = await supabase.from('dose_occurrences')
    .select('id, medication_id, scheduled_for, timezone')
    .eq('user_id', userId)
    .gte('scheduled_for', start.toISOString())
    .lte('scheduled_for', end.toISOString())
    .order('scheduled_for', { ascending: true });
  if (occurrenceError) throw occurrenceError;

  const medicationIds = [...new Set((occurrences ?? []).map((row) => row.medication_id))];
  const [medications, events] = await Promise.all([
    medicationIds.length
      ? supabase.from('medications').select('id, display_name').eq('user_id', userId).in('id', medicationIds)
      : Promise.resolve({ data: [], error: null }),
    occurrences?.length
      ? supabase.from('dose_events')
          .select('id, occurrence_id, event_type, reported_at, correction_of')
          .eq('user_id', userId)
          .in('occurrence_id', occurrences.map((row) => row.id))
          .order('reported_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (medications.error) throw medications.error;
  if (events.error) throw events.error;

  const names = new Map((medications.data ?? []).map((row) => [row.id, row.display_name]));
  const eventsByOccurrence = new Map<string, DoseEvent[]>();
  for (const row of events.data ?? []) {
    const event: DoseEvent = {
      id: row.id,
      occurrenceId: row.occurrence_id,
      status: row.event_type,
      reportedAt: row.reported_at,
      correctionOf: row.correction_of,
    };
    const list = eventsByOccurrence.get(event.occurrenceId) ?? [];
    list.push(event);
    eventsByOccurrence.set(event.occurrenceId, list);
  }

  const rows: DoseReportRow[] = (occurrences ?? []).map((occurrence) => {
    const occurrenceEvents = eventsByOccurrence.get(occurrence.id) ?? [];
    const latest = [...occurrenceEvents].sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))[0];
    return {
      occurrenceId: occurrence.id,
      medicationName: names.get(occurrence.medication_id) ?? 'دارو',
      scheduledFor: occurrence.scheduled_for,
      timezone: occurrence.timezone,
      status: getDoseStatus(occurrenceEvents),
      reportedAt: latest?.reportedAt ?? null,
    };
  });

  const count = (status: DoseStatus) => rows.filter((row) => row.status === status).length;
  const taken = count('taken');
  const skipped = count('skipped');
  const uncertain = count('uncertain');
  const notRecorded = count('not_recorded');

  return {
    from: start.toISOString(),
    to: end.toISOString(),
    rows,
    total: rows.length,
    taken,
    skipped,
    uncertain,
    notRecorded,
    reported: taken + skipped + uncertain,
  };
}

import { supabase } from '../lib/supabase';
import { parseDailyTimes, toDailyScheduleRules } from '../domain/schedule';
import type { DoseEvent, DoseEventStatus, DoseOccurrence } from '../domain/dose';

export interface MedicationInput {
  name: string;
  strength: string;
  instructions: string;
  schedule: string;
}

export interface MedicationRecord {
  id: string;
  name: string;
  strength: string;
  instructions: string;
  schedule: string;
}

export interface AppointmentInput {
  title: string;
  clinician: string;
  startsAt: string;
}

export interface AppointmentRecord extends AppointmentInput {
  id: string;
}

export interface MeasurementInput {
  kind: string;
  value: string;
  unit: string;
}

export interface MeasurementRecord extends MeasurementInput {
  id: string;
  measuredAt: string;
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function loadWorkspace(userId: string) {
  const db = client();
  const profile = await db.from('profiles').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });
  if (profile.error) throw profile.error;

  const generated = await db.rpc('ensure_dose_occurrences', { p_days: 14 });
  if (generated.error) throw generated.error;

  const now = new Date();
  const end = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const [medications, appointments, measurements, occurrences, schedules] = await Promise.all([
    db.from('medications')
      .select('id, display_name, strength, instructions')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: false }),
    db.from('appointments')
      .select('id, title, clinician, starts_at')
      .eq('user_id', userId)
      .order('starts_at', { ascending: true }),
    db.from('health_measurements')
      .select('id, measurement_type, value, unit, measured_at')
      .eq('user_id', userId)
      .order('measured_at', { ascending: false }),
    db.from('dose_occurrences')
      .select('id, medication_id, scheduled_for, timezone')
      .eq('user_id', userId)
       .gte('scheduled_for', new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString())
      .lte('scheduled_for', end.toISOString())
      .order('scheduled_for', { ascending: true }),
    db.from('medication_schedule_versions')
      .select('medication_id, schedule')
      .eq('user_id', userId)
      .is('effective_until', null)
      .order('effective_from', { ascending: false }),
  ]);

  if (medications.error) throw medications.error;
  if (appointments.error) throw appointments.error;
  if (measurements.error) throw measurements.error;
  if (occurrences.error) throw occurrences.error;
  if (schedules.error) throw schedules.error;

  const scheduleByMedication = new Map<string, string>();
  for (const row of schedules.data ?? []) {
    if (scheduleByMedication.has(row.medication_id)) continue;
    const times = Array.isArray(row.schedule)
      ? row.schedule.map((rule: { local_time?: string }) => rule.local_time).filter((time): time is string => typeof time === 'string')
      : [];
    scheduleByMedication.set(row.medication_id, times.join(', '));
  }

  const occurrenceIds = (occurrences.data ?? []).map((row) => row.id);
  let events: DoseEvent[] = [];
  if (occurrenceIds.length > 0) {
    const result = await db.from('dose_events')
      .select('id, occurrence_id, event_type, reported_at, correction_of')
      .eq('user_id', userId)
      .in('occurrence_id', occurrenceIds)
      .order('reported_at', { ascending: true });
    if (result.error) throw result.error;
    events = (result.data ?? []).map((row) => ({
      id: row.id,
      occurrenceId: row.occurrence_id,
      status: row.event_type as DoseEventStatus,
      reportedAt: row.reported_at,
      correctionOf: row.correction_of,
    }));
  }

  return {
    medications: (medications.data ?? []).map((row) => ({
      id: row.id,
      name: row.display_name,
      strength: row.strength ?? '',
      instructions: row.instructions ?? '',
      schedule: scheduleByMedication.get(row.id) ?? '',
    })),
    appointments: (appointments.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      clinician: row.clinician ?? '',
      startsAt: row.starts_at,
    })),
    measurements: (measurements.data ?? []).map((row) => ({
      id: row.id,
      kind: row.measurement_type,
      value: String(row.value),
      unit: row.unit,
      measuredAt: row.measured_at,
    })),
    occurrences: (occurrences.data ?? []).map((row) => ({
      id: row.id,
      medicationId: row.medication_id,
      scheduledFor: row.scheduled_for,
      timezone: row.timezone,
    } satisfies DoseOccurrence)),
    events,
  };
}

export async function saveMedication(_userId: string, input: MedicationInput, medicationId?: string): Promise<MedicationRecord> {
  const scheduleTimes = parseDailyTimes(input.schedule);
  const { data, error } = await client().rpc('save_medication_with_schedule', {
    p_medication_id: medicationId ?? null,
    p_display_name: input.name.trim(),
    p_strength: input.strength.trim() || null,
    p_instructions: input.instructions.trim() || null,
    p_schedule: toDailyScheduleRules(scheduleTimes),
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Medication was not returned after saving.');
  if (scheduleTimes.length > 0) {
    const generated = await client().rpc('ensure_dose_occurrences', { p_days: 14 });
    if (generated.error) throw generated.error;
  }

  return {
    id: row.id,
    name: row.display_name,
    strength: row.strength ?? '',
    instructions: row.instructions ?? '',
    schedule: scheduleTimes.join(', '),
  };
}

export async function recordDoseEvent(
  _userId: string,
  occurrenceId: string,
  status: DoseEventStatus,
  note = '',
  correctionOf?: string,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<DoseEvent> {
  const { data, error } = await client().rpc('record_dose_event', {
    p_occurrence_id: occurrenceId,
    p_event_type: status,
    p_idempotency_key: idempotencyKey,
    p_note: note.trim() || null,
    p_correction_of: correctionOf ?? null,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Dose event was not returned after recording.');
  return {
    id: row.event_id,
    occurrenceId: row.occurrence_id,
    status: row.event_type as DoseEventStatus,
    reportedAt: row.reported_at,
    correctionOf: row.correction_of,
  };
}

export async function saveAppointment(userId: string, input: AppointmentInput): Promise<AppointmentRecord> {
  const db = client();
  const { data, error } = await db.from('appointments').insert({
    user_id: userId,
    title: input.title.trim(),
    clinician: input.clinician.trim() || null,
    starts_at: new Date(input.startsAt).toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  }).select('id, title, clinician, starts_at').single();

  if (error) throw error;
  return { id: data.id, title: data.title, clinician: data.clinician ?? '', startsAt: data.starts_at };
}

export async function saveMeasurement(userId: string, input: MeasurementInput): Promise<MeasurementRecord> {
  const db = client();
  const { data, error } = await db.from('health_measurements').insert({
    user_id: userId,
    measurement_type: input.kind.trim(),
    value: Number(input.value),
    unit: input.unit.trim(),
    measured_at: new Date().toISOString(),
    source: 'user_entered',
  }).select('id, measurement_type, value, unit, measured_at').single();

  if (error) throw error;
  return { id: data.id, kind: data.measurement_type, value: String(data.value), unit: data.unit, measuredAt: data.measured_at };
}

export async function archiveMedication(_userId: string, medicationId: string): Promise<void> {
  const { error } = await client().rpc('archive_medication', {
    p_medication_id: medicationId,
  });
  if (error) throw error;
}

export async function deleteAppointment(userId: string, appointmentId: string): Promise<void> {
  const { error } = await client().from('appointments')
    .delete().eq('id', appointmentId).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteMeasurement(userId: string, measurementId: string): Promise<void> {
  const { error } = await client().from('health_measurements')
    .delete().eq('id', measurementId).eq('user_id', userId);
  if (error) throw error;
}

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

export interface WorkspaceDoseOccurrence extends DoseOccurrence {
  medicationName: string;
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function loadWorkspace(userId: string) {
  const db = client();
  const now = new Date();
  const generationStart = new Date(now);
  generationStart.setDate(generationStart.getDate() - 1);
  const end = new Date(now);
  end.setDate(end.getDate() + 29);

  const profile = await db.from('profiles').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });
  if (profile.error) throw profile.error;

  const generation = await db.rpc('generate_dose_occurrences', {
    p_start_date: localDateValue(generationStart),
    p_end_date: localDateValue(end),
  });
  if (generation.error) throw generation.error;

  const [medications, appointments, measurements, schedules, occurrences] = await Promise.all([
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
    db.from('medication_schedule_versions')
      .select('medication_id, schedule')
      .eq('user_id', userId)
      .is('effective_until', null),
    db.from('dose_occurrences')
      .select('id, medication_id, scheduled_for, timezone')
      .eq('user_id', userId)
      .gte('scheduled_for', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
      .lte('scheduled_for', new Date(end.getTime() + 24 * 60 * 60 * 1000).toISOString())
      .order('scheduled_for', { ascending: true }),
  ]);

  if (medications.error) throw medications.error;
  if (appointments.error) throw appointments.error;
  if (measurements.error) throw measurements.error;
  if (schedules.error) throw schedules.error;
  if (occurrences.error) throw occurrences.error;

  const medicationNames = new Map((medications.data ?? []).map((row) => [row.id, row.display_name]));
  const scheduleByMedication = new Map((schedules.data ?? []).map((row) => [
    row.medication_id,
    Array.isArray(row.schedule)
      ? row.schedule.map((rule: { local_time?: string }) => rule.local_time).filter(Boolean).join(', ')
      : '',
  ]));

  const doseOccurrences: WorkspaceDoseOccurrence[] = (occurrences.data ?? []).map((row) => ({
    id: row.id,
    medicationId: row.medication_id,
    scheduledFor: row.scheduled_for,
    timezone: row.timezone,
    medicationName: medicationNames.get(row.medication_id) ?? 'دارو',
  }));

  const occurrenceIds = doseOccurrences.map((occurrence) => occurrence.id);
  let doseEvents: DoseEvent[] = [];
  if (occurrenceIds.length > 0) {
    const { data, error } = await db.from('dose_events')
      .select('id, occurrence_id, event_type, reported_at, correction_of')
      .eq('user_id', userId)
      .in('occurrence_id', occurrenceIds)
      .order('reported_at', { ascending: true });
    if (error) throw error;
    doseEvents = (data ?? []).map((row) => ({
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
    doseOccurrences,
    doseEvents,
  };
}

export async function saveMedication(userId: string, input: MedicationInput): Promise<MedicationRecord> {
  const scheduleTimes = parseDailyTimes(input.schedule);
  const db = client();
  const { data, error } = await db.from('medications').insert({
    user_id: userId,
    display_name: input.name.trim(),
    strength: input.strength.trim() || null,
    instructions: input.instructions.trim() || null,
    status: 'active',
  }).select('id, display_name, strength, instructions').single();

  if (error) throw error;

  if (scheduleTimes.length > 0) {
    const { error: scheduleError } = await db.rpc('revise_medication_schedule', {
      p_medication_id: data.id,
      p_schedule: toDailyScheduleRules(scheduleTimes),
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    if (scheduleError) {
      await db.from('medications').update({ status: 'archived', archived_at: new Date().toISOString() }).eq('id', data.id).eq('user_id', userId);
      throw scheduleError;
    }
  }

  return {
    id: data.id,
    name: data.display_name,
    strength: data.strength ?? '',
    instructions: data.instructions ?? '',
    schedule: input.schedule,
  };
}

export async function updateMedication(
  userId: string,
  medicationId: string,
  input: Omit<MedicationInput, 'schedule'>,
): Promise<void> {
  const { error } = await client().from('medications').update({
    display_name: input.name.trim(),
    strength: input.strength.trim() || null,
    instructions: input.instructions.trim() || null,
  }).eq('id', medicationId).eq('user_id', userId).eq('status', 'active');

  if (error) throw error;
}

export async function reviseMedicationSchedule(
  medicationId: string,
  schedule: string,
): Promise<void> {
  const times = parseDailyTimes(schedule);
  const { error } = await client().rpc('revise_medication_schedule', {
    p_medication_id: medicationId,
    p_schedule: toDailyScheduleRules(times),
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });

  if (error) throw error;
}

export async function saveDoseEvent(
  occurrenceId: string,
  status: DoseEventStatus,
  idempotencyKey: string,
  note: string | null = null,
): Promise<string> {
  const { data, error } = await client().rpc('record_dose_event', {
    p_occurrence_id: occurrenceId,
    p_event_type: status,
    p_idempotency_key: idempotencyKey,
    p_note: note,
    p_correction_of: null,
  });

  if (error) throw error;
  return data as string;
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

export async function updateAppointment(
  userId: string,
  appointmentId: string,
  input: AppointmentInput,
): Promise<void> {
  const { error } = await client().from('appointments').update({
    title: input.title.trim(),
    clinician: input.clinician.trim() || null,
    starts_at: new Date(input.startsAt).toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  }).eq('id', appointmentId).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteAppointment(userId: string, appointmentId: string): Promise<void> {
  const { error } = await client().from('appointments').delete()
    .eq('id', appointmentId).eq('user_id', userId);
  if (error) throw error;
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

export async function updateMeasurement(
  userId: string,
  measurementId: string,
  input: MeasurementInput,
): Promise<void> {
  const value = Number(input.value);
  if (!Number.isFinite(value)) throw new Error('Measurement value must be a finite number.');
  const { error } = await client().from('health_measurements').update({
    measurement_type: input.kind.trim(),
    value,
    unit: input.unit.trim(),
    measured_at: new Date().toISOString(),
  }).eq('id', measurementId).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteMeasurement(userId: string, measurementId: string): Promise<void> {
  const { error } = await client().from('health_measurements').delete()
    .eq('id', measurementId).eq('user_id', userId);
  if (error) throw error;
}

export async function archiveMedication(userId: string, medicationId: string): Promise<void> {
  const { error } = await client().from('medications').update({
    status: 'archived',
    archived_at: new Date().toISOString(),
  }).eq('id', medicationId).eq('user_id', userId);

  if (error) throw error;
}


export async function loadNativeAlarmState(occurrenceIds: readonly string[]): Promise<{
  activeOccurrenceIds: string[];
  completedOccurrenceIds: string[];
}> {
  const ids = [...new Set(occurrenceIds)];
  if (ids.length === 0) return { activeOccurrenceIds: [], completedOccurrenceIds: [] };

  const db = client();
  const [occurrences, events] = await Promise.all([
    db.from('dose_occurrences')
      .select('id, medication_id, schedule_version_id, scheduled_for')
      .in('id', ids),
    db.from('dose_events')
      .select('occurrence_id')
      .in('occurrence_id', ids),
  ]);
  if (occurrences.error) throw occurrences.error;
  if (events.error) throw events.error;

  const rows = occurrences.data ?? [];
  const medicationIds = [...new Set(rows.map((row) => row.medication_id))];
  const scheduleIds = [...new Set(rows.map((row) => row.schedule_version_id))];
  const [medications, schedules] = await Promise.all([
    medicationIds.length
      ? db.from('medications').select('id, status').in('id', medicationIds)
      : Promise.resolve({ data: [], error: null }),
    scheduleIds.length
      ? db.from('medication_schedule_versions')
        .select('id, medication_id, effective_until')
        .in('id', scheduleIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (medications.error) throw medications.error;
  if (schedules.error) throw schedules.error;

  const medicationStatus = new Map((medications.data ?? []).map((row) => [row.id, row.status]));
  const scheduleById = new Map((schedules.data ?? []).map((row) => [row.id, row]));
  const completed = new Set((events.data ?? []).map((row) => row.occurrence_id));
  const active = rows.filter((row) => {
    if (completed.has(row.id) || medicationStatus.get(row.medication_id) !== 'active') return false;
    const schedule = scheduleById.get(row.schedule_version_id);
    if (!schedule || schedule.medication_id !== row.medication_id) return false;
    return !schedule.effective_until
      || new Date(row.scheduled_for).getTime() < new Date(schedule.effective_until).getTime();
  }).map((row) => row.id);

  return {
    activeOccurrenceIds: active,
    completedOccurrenceIds: [...completed],
  };
}

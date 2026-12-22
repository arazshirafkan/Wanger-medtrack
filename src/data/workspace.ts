import { supabase } from '../lib/supabase';
import { parseDailyTimes, toDailyScheduleRules } from '../domain/schedule';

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

  const [medications, appointments, measurements, schedules] = await Promise.all([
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
  ]);

  if (medications.error) throw medications.error;
  if (appointments.error) throw appointments.error;
  if (measurements.error) throw measurements.error;
  if (schedules.error) throw schedules.error;
  const scheduleByMedication = new Map((schedules.data ?? []).map((row) => [
    row.medication_id,
    Array.isArray(row.schedule)
      ? row.schedule.map((rule: { local_time?: string }) => rule.local_time).filter(Boolean).join(', ')
      : '',
  ]));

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
      p_effective_from: new Date().toISOString(),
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

export async function archiveMedication(userId: string, medicationId: string): Promise<void> {
  const { error } = await client().from('medications').update({
    status: 'archived',
    archived_at: new Date().toISOString(),
  }).eq('id', medicationId).eq('user_id', userId);

  if (error) throw error;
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
  userId: string,
  medicationId: string,
  schedule: string,
): Promise<void> {
  const times = parseDailyTimes(schedule);
  const { error } = await client().rpc('revise_medication_schedule', {
    p_medication_id: medicationId,
    p_schedule: toDailyScheduleRules(times),
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    p_effective_from: new Date().toISOString(),
  });

  if (error) throw error;
}

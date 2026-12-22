import { supabase } from '../lib/supabase';

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

export async function exportUserData(userId: string): Promise<Record<string, unknown>> {
  const db = client();
  const resources: Array<[string, string, string]> = [
    ['profile', 'profiles', 'id'],
    ['preferences', 'user_preferences', 'user_id'],
    ['medications', 'medications', 'user_id'],
    ['medication_schedule_versions', 'medication_schedule_versions', 'user_id'],
    ['dose_occurrences', 'dose_occurrences', 'user_id'],
    ['dose_events', 'dose_events', 'user_id'],
    ['reminder_preferences', 'reminder_preferences', 'user_id'],
    ['notification_jobs', 'notification_jobs', 'user_id'],
    ['notification_attempts', 'notification_attempts', 'user_id'],
    ['appointments', 'appointments', 'user_id'],
    ['health_measurements', 'health_measurements', 'user_id'],
    ['medical_documents', 'medical_documents', 'user_id'],
    ['medical_conditions', 'medical_conditions', 'user_id'],
    ['prescriptions', 'prescriptions', 'user_id'],
    ['owned_access_grants', 'access_grants', 'owner_user_id'],
    ['push_subscriptions', 'push_subscriptions', 'user_id'],
    ['ai_request_audit', 'ai_request_audit', 'user_id'],
    ['security_audit_events', 'security_audit_events', 'user_id'],
  ];

  const results = await Promise.all(resources.map(async ([key, table, column]) => {
    const { data, error } = await db.from(table).select('*').eq(column, userId);
    if (error) throw new Error(`Export failed for ${key}: ${error.message}`);
    return [key, data ?? []] as const;
  }));

  const { data: incomingGrants, error: grantsError } = await db.from('access_grants')
    .select('*')
    .eq('grantee_user_id', userId);
  if (grantsError) throw grantsError;

  return {
    product: 'Wanger MedTrack',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    userId,
    notice: 'This JSON contains database records and document metadata. Original file bytes are not included.',
    records: Object.fromEntries(results),
    incomingAccessGrants: incomingGrants ?? [],
  };
}

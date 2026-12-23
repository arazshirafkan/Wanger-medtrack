type PagedQuery = {
  range(from: number, to: number): PromiseLike<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>;
};

async function fetchAllRows(query: PagedQuery): Promise<unknown[]> {
  const rows: unknown[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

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
    ['native_alarm_actions', 'native_alarm_actions', 'user_id'],
    ['reminder_preferences', 'reminder_preferences', 'user_id'],
    ['notification_jobs', 'notification_jobs', 'user_id'],
    ['notification_attempts', 'notification_attempts', 'user_id'],
    ['appointments', 'appointments', 'user_id'],
    ['health_measurements', 'health_measurements', 'user_id'],
    ['medical_documents', 'medical_documents', 'user_id'],
    ['medical_conditions', 'medical_conditions', 'user_id'],
    ['prescriptions', 'prescriptions', 'user_id'],
    ['owned_access_grants', 'access_grants', 'owner_user_id'],
    ['ai_request_audit', 'ai_request_audit', 'user_id'],
    ['security_audit_events', 'security_audit_events', 'user_id'],
  ];

  const results = await Promise.all(resources.map(async ([key, table, column]) => {
    try {
      const selection = table === 'medical_documents'
        ? 'id,file_name,media_type,byte_size,document_date,category,created_at'
        : '*';
      const data = await fetchAllRows(db.from(table).select(selection).eq(column, userId));
      return [key, data] as const;
    } catch (error) {
      throw new Error(`Export failed for ${key}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }));

  const incomingGrants = await fetchAllRows(db.from('access_grants')
    .select('*')
    .eq('grantee_user_id', userId));

  return {
    product: 'Wanger MedTrack',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    userId,
    notice: 'This JSON contains database records, native alarm action audit records, and document metadata. Original file bytes, active push-subscription credentials, Keychain session tokens, and on-device AlarmKit schedules are not included.',
    records: Object.fromEntries(results),
    incomingAccessGrants: incomingGrants,
  };
}

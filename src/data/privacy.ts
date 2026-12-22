import { supabase } from '../lib/supabase';

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function exportUserHealthData(userId: string): Promise<void> {
  const db = client();
  const tables = [
    ['profile', db.from('profiles').select('*').eq('id', userId)],
    ['preferences', db.from('user_preferences').select('*').eq('user_id', userId)],
    ['medications', db.from('medications').select('*').eq('user_id', userId)],
    ['medical_conditions', db.from('medical_conditions').select('*').eq('user_id', userId)],
    ['schedule_versions', db.from('medication_schedule_versions').select('*').eq('user_id', userId)],
    ['dose_occurrences', db.from('dose_occurrences').select('*').eq('user_id', userId)],
    ['dose_events', db.from('dose_events').select('*').eq('user_id', userId)],
    ['reminder_preferences', db.from('reminder_preferences').select('*').eq('user_id', userId)],
    ['notification_jobs', db.from('notification_jobs').select('*').eq('user_id', userId)],
    ['notification_attempts', db.from('notification_attempts').select('*').eq('user_id', userId)],
    ['appointments', db.from('appointments').select('*').eq('user_id', userId)],
    ['health_measurements', db.from('health_measurements').select('*').eq('user_id', userId)],
    ['medical_documents', db.from('medical_documents').select('id,file_name,media_type,byte_size,document_date,category,created_at').eq('user_id', userId)],
    ['access_grants', db.from('access_grants').select('*').eq('owner_user_id', userId)],
    ['ai_request_audit', db.from('ai_request_audit').select('*').eq('user_id', userId)],
    ['security_audit_events', db.from('security_audit_events').select('*').eq('user_id', userId)],
  ] as const;

  const results = await Promise.all(tables.map(async ([name, query]) => {
    const { data, error } = await query;
    if (error) throw new Error(`Export failed for ${name}: ${error.message}`);
    return [name, data ?? []] as const;
  }));

  const payload = {
    product: 'Wanger MedTrack',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    notice: 'This archive contains sensitive personal health information. Store and share it carefully. Document binaries and browser push credentials are not included; download documents individually from the private documents screen.',
    data: Object.fromEntries(results),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `wanger-medtrack-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function deleteMyAccount(): Promise<void> {
  const { data, error } = await client().functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  if (!data?.deleted) throw new Error('حذف حساب تأیید نشد.');
}

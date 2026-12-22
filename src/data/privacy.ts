import { supabase } from '../lib/supabase';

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

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function exportUserHealthData(userId: string): Promise<void> {
  const db = client();
  const tables = [
    ['profile', fetchAllRows(db.from('profiles').select('*').eq('id', userId))],
    ['preferences', fetchAllRows(db.from('user_preferences').select('*').eq('user_id', userId))],
    ['medications', fetchAllRows(db.from('medications').select('*').eq('user_id', userId).order('id'))],
    ['medical_conditions', fetchAllRows(db.from('medical_conditions').select('*').eq('user_id', userId).order('id'))],
    ['schedule_versions', fetchAllRows(db.from('medication_schedule_versions').select('*').eq('user_id', userId).order('id'))],
    ['dose_occurrences', fetchAllRows(db.from('dose_occurrences').select('*').eq('user_id', userId).order('id'))],
    ['dose_events', fetchAllRows(db.from('dose_events').select('*').eq('user_id', userId).order('id'))],
    ['reminder_preferences', fetchAllRows(db.from('reminder_preferences').select('*').eq('user_id', userId))],
    ['notification_jobs', fetchAllRows(db.from('notification_jobs').select('*').eq('user_id', userId).order('id'))],
    ['notification_attempts', fetchAllRows(db.from('notification_attempts').select('*').eq('user_id', userId).order('id'))],
    ['appointments', fetchAllRows(db.from('appointments').select('*').eq('user_id', userId).order('id'))],
    ['health_measurements', fetchAllRows(db.from('health_measurements').select('*').eq('user_id', userId).order('id'))],
    ['medical_documents', fetchAllRows(db.from('medical_documents').select('id,file_name,media_type,byte_size,document_date,category,created_at').eq('user_id', userId).order('id'))],
    ['access_grants', fetchAllRows(db.from('access_grants').select('*').eq('owner_user_id', userId).order('id'))],
    ['ai_request_audit', fetchAllRows(db.from('ai_request_audit').select('*').eq('user_id', userId).order('id'))],
    ['security_audit_events', fetchAllRows(db.from('security_audit_events').select('*').eq('user_id', userId).order('id'))],
  ] as const;

  const results = await Promise.all(tables.map(async ([name, query]) => {
    try {
      const data = await query;
      return [name, data] as const;
    } catch (error) {
      throw new Error(`Export failed for ${name}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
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

export async function deleteMyAccount(confirmEmail: string): Promise<void> {
  const { data, error } = await client().functions.invoke('delete-account', {
    method: 'POST',
    body: { confirmation: 'DELETE', confirmEmail },
  });
  if (error) throw error;
  if (!data?.deleted) throw new Error('حذف حساب تأیید نشد.');
}

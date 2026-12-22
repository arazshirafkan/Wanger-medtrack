import { supabase } from '../lib/supabase';

export interface MedicalCondition {
  id: string;
  displayName: string;
  clinicalCode: string;
  status: 'active' | 'resolved' | 'inactive';
  onsetDate: string | null;
  resolvedDate: string | null;
  notes: string;
  createdAt: string;
}

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function listMedicalConditions(userId: string): Promise<MedicalCondition[]> {
  const { data, error } = await client().from('medical_conditions')
    .select('id,display_name,clinical_code,status,onset_date,resolved_date,notes,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    displayName: row.display_name,
    clinicalCode: row.clinical_code ?? '',
    status: row.status,
    onsetDate: row.onset_date,
    resolvedDate: row.resolved_date,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  }));
}

export async function createMedicalCondition(userId: string, input: {
  displayName: string;
  clinicalCode: string;
  onsetDate: string;
  notes: string;
}): Promise<MedicalCondition> {
  const name = input.displayName.trim();
  if (!name || name.length > 200) throw new Error('عنوان باید بین ۱ تا ۲۰۰ نویسه باشد.');
  if (input.notes.length > 4000) throw new Error('یادداشت بیش از حد طولانی است.');
  const { data, error } = await client().from('medical_conditions').insert({
    user_id: userId,
    display_name: name,
    clinical_code: input.clinicalCode.trim() || null,
    onset_date: input.onsetDate || null,
    notes: input.notes.trim() || null,
    source: 'user_entered',
  }).select('id,display_name,clinical_code,status,onset_date,resolved_date,notes,created_at').single();
  if (error) throw error;
  return {
    id: data.id,
    displayName: data.display_name,
    clinicalCode: data.clinical_code ?? '',
    status: data.status,
    onsetDate: data.onset_date,
    resolvedDate: data.resolved_date,
    notes: data.notes ?? '',
    createdAt: data.created_at,
  };
}

export async function updateMedicalConditionStatus(userId: string, id: string, status: 'resolved' | 'inactive'): Promise<void> {
  const { error } = await client().from('medical_conditions').update({
    status,
    resolved_date: status === 'resolved' ? new Date().toISOString().slice(0, 10) : null,
    updated_at: new Date().toISOString(),
  }).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteMedicalCondition(userId: string, id: string): Promise<void> {
  const { error } = await client().from('medical_conditions').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

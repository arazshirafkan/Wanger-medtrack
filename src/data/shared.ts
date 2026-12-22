import { supabase } from '../lib/supabase';

export interface SharedHealthWorkspace {
  ownerId: string;
  ownerEmail: string | null;
  scopes: string[];
  medications: Array<{ id: string; name: string; strength: string | null; instructions: string | null }>;
  appointments: Array<{ id: string; title: string; clinician: string | null; startsAt: string }>;
  measurements: Array<{ id: string; kind: string; value: string; unit: string; measuredAt: string }>;
  doseEvents: Array<{ id: string; status: string; reportedAt: string }>;
}

export async function loadSharedHealthWorkspaces(granteeId: string): Promise<SharedHealthWorkspace[]> {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  const { data: grants, error } = await supabase.from('access_grants')
    .select('owner_user_id,grantee_email,scopes,expires_at,revoked_at')
    .eq('grantee_user_id', granteeId);
  if (error) throw error;

  const active = (grants ?? []).filter((grant) =>
    !grant.revoked_at && (!grant.expires_at || Date.parse(grant.expires_at) > Date.now()),
  );

  return Promise.all(active.map(async (grant) => {
    const [medications, appointments, measurements, occurrences] = await Promise.all([
      grant.scopes.includes('medications')
        ? supabase!.from('medications').select('id,display_name,strength,instructions').eq('user_id', grant.owner_user_id).eq('status', 'active')
        : Promise.resolve({ data: [], error: null }),
      grant.scopes.includes('appointments')
        ? supabase!.from('appointments').select('id,title,clinician,starts_at').eq('user_id', grant.owner_user_id).order('starts_at', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      grant.scopes.includes('measurements')
        ? supabase!.from('health_measurements').select('id,measurement_type,value,unit,measured_at').eq('user_id', grant.owner_user_id).order('measured_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      grant.scopes.includes('dose_history')
        ? supabase!.from('dose_events').select('id,event_type,reported_at').eq('user_id', grant.owner_user_id).order('reported_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [medications, appointments, measurements, occurrences]) {
      if (result.error) throw result.error;
    }
    return {
      ownerId: grant.owner_user_id,
      ownerEmail: grant.grantee_email,
      scopes: grant.scopes,
      medications: (medications.data ?? []).map((row: { id: string; display_name: string; strength: string | null; instructions: string | null }) => ({
        id: row.id, name: row.display_name, strength: row.strength, instructions: row.instructions,
      })),
      appointments: (appointments.data ?? []).map((row: { id: string; title: string; clinician: string | null; starts_at: string }) => ({
        id: row.id, title: row.title, clinician: row.clinician, startsAt: row.starts_at,
      })),
      measurements: (measurements.data ?? []).map((row: { id: string; measurement_type: string; value: number; unit: string; measured_at: string }) => ({
        id: row.id, kind: row.measurement_type, value: String(row.value), unit: row.unit, measuredAt: row.measured_at,
      })),
      doseEvents: (occurrences.data ?? []).map((row: { id: string; event_type: string; reported_at: string }) => ({
        id: row.id, status: row.event_type, reportedAt: row.reported_at,
      })),
    };
  }));
}

import { supabase } from '../lib/supabase';

export interface PendingSharedInvitation {
  grantId: string;
  ownerId: string;
  scopes: string[];
  expiresAt: string;
}

export interface SharedAccessSnapshot {
  grantId: string;
  ownerId: string;
  scopes: string[];
  expiresAt: string | null;
  medications: Array<{ id: string; name: string; strength: string | null; instructions: string | null }>;
  appointments: Array<{ id: string; title: string; clinician: string | null; startsAt: string }>;
  measurements: Array<{ id: string; kind: string; value: string; unit: string; measuredAt: string }>;
  conditions: Array<{ id: string; name: string; status: string; notes: string | null }>;
  documents: Array<{ id: string; fileName: string; mediaType: string; byteSize: number; createdAt: string }>;
  prescriptions: Array<{ id: string; medicationId: string; prescriber: string | null; pharmacy: string | null; prescribedOn: string | null; expiresOn: string | null }>;
  occurrences: Array<{ id: string; medicationId: string; scheduledFor: string; timezone: string }>;
  events: Array<{ id: string; occurrenceId: string; status: string; reportedAt: string }>;
}

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

export async function loadSharedAccess(userId: string): Promise<{ pendingInvitations: PendingSharedInvitation[]; snapshots: SharedAccessSnapshot[] }> {
  const db = client();
  const { data: grants, error: grantsError } = await db.from('access_grants')
    .select('id, owner_user_id, scopes, expires_at, accepted_at, declined_at, revoked_at')
    .eq('grantee_user_id', userId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });
  if (grantsError) throw grantsError;

  const activeGrants = (grants ?? []).filter((grant) => new Date(grant.expires_at).getTime() > Date.now());
  const pendingInvitations: PendingSharedInvitation[] = activeGrants
    .filter((grant) => !grant.accepted_at && !grant.declined_at)
    .map((grant) => ({
      grantId: grant.id,
      ownerId: grant.owner_user_id,
      scopes: grant.scopes as string[],
      expiresAt: grant.expires_at,
    }));

  const snapshots: SharedAccessSnapshot[] = [];
  for (const grant of activeGrants.filter((item) => Boolean(item.accepted_at) && !item.declined_at)) {
    const scopes = grant.scopes as string[];
    const snapshot: SharedAccessSnapshot = {
      grantId: grant.id,
      ownerId: grant.owner_user_id,
      scopes,
      expiresAt: grant.expires_at,
      medications: [],
      appointments: [],
      measurements: [],
      conditions: [],
      documents: [],
      prescriptions: [],
      occurrences: [],
      events: [],
    };

    if (scopes.includes('medications:read')) {
      const { data, error } = await db.from('medications')
        .select('id, display_name, strength, instructions')
        .eq('user_id', grant.owner_user_id)
        .eq('status', 'active');
      if (error) throw error;
      snapshot.medications = (data ?? []).map((row) => ({
        id: row.id, name: row.display_name, strength: row.strength, instructions: row.instructions,
      }));
    }

    if (scopes.includes('appointments:read')) {
      const { data, error } = await db.from('appointments')
        .select('id, title, clinician, starts_at')
        .eq('user_id', grant.owner_user_id)
        .order('starts_at', { ascending: true });
      if (error) throw error;
      snapshot.appointments = (data ?? []).map((row) => ({
        id: row.id, title: row.title, clinician: row.clinician, startsAt: row.starts_at,
      }));
    }

    if (scopes.includes('measurements:read')) {
      const { data, error } = await db.from('health_measurements')
        .select('id, measurement_type, value, unit, measured_at')
        .eq('user_id', grant.owner_user_id)
        .order('measured_at', { ascending: false });
      if (error) throw error;
      snapshot.measurements = (data ?? []).map((row) => ({
        id: row.id, kind: row.measurement_type, value: String(row.value), unit: row.unit, measuredAt: row.measured_at,
      }));
    }

    if (scopes.includes('conditions:read')) {
      const { data, error } = await db.from('medical_conditions')
        .select('id, display_name, status, notes')
        .eq('user_id', grant.owner_user_id);
      if (error) throw error;
      snapshot.conditions = (data ?? []).map((row) => ({
        id: row.id, name: row.display_name, status: row.status, notes: row.notes,
      }));
    }

    if (scopes.includes('documents:read')) {
      const { data, error } = await db.from('medical_documents')
        .select('id, file_name, media_type, byte_size, created_at')
        .eq('user_id', grant.owner_user_id);
      if (error) throw error;
      snapshot.documents = (data ?? []).map((row) => ({
        id: row.id, fileName: row.file_name, mediaType: row.media_type, byteSize: Number(row.byte_size), createdAt: row.created_at,
      }));
    }

    if (scopes.includes('prescriptions:read')) {
      const { data, error } = await db.from('prescriptions')
        .select('id, medication_id, prescriber, pharmacy, prescribed_on, expires_on')
        .eq('user_id', grant.owner_user_id);
      if (error) throw error;
      snapshot.prescriptions = (data ?? []).map((row) => ({
        id: row.id, medicationId: row.medication_id, prescriber: row.prescriber, pharmacy: row.pharmacy,
        prescribedOn: row.prescribed_on, expiresOn: row.expires_on,
      }));
    }

    if (scopes.includes('dose_history:read')) {
      const { data: occurrences, error: occurrenceError } = await db.from('dose_occurrences')
        .select('id, medication_id, scheduled_for, timezone')
        .eq('user_id', grant.owner_user_id)
        .order('scheduled_for', { ascending: false })
        .limit(100);
      if (occurrenceError) throw occurrenceError;
      snapshot.occurrences = (occurrences ?? []).map((row) => ({
        id: row.id, medicationId: row.medication_id, scheduledFor: row.scheduled_for, timezone: row.timezone,
      }));
      if (snapshot.occurrences.length) {
        const { data: events, error: eventError } = await db.from('dose_events')
          .select('id, occurrence_id, event_type, reported_at')
          .eq('user_id', grant.owner_user_id)
          .in('occurrence_id', snapshot.occurrences.map((row) => row.id))
          .order('reported_at', { ascending: false });
        if (eventError) throw eventError;
        snapshot.events = (events ?? []).map((row) => ({
          id: row.id, occurrenceId: row.occurrence_id, status: row.event_type, reportedAt: row.reported_at,
        }));
      }
    }

    snapshots.push(snapshot);
  }

  return { pendingInvitations, snapshots };
}

export async function acceptSharedInvitation(grantId: string): Promise<void> {
  const { error } = await client().rpc('accept_caregiver_access', { p_grant_id: grantId });
  if (error) throw error;
}

export async function declineSharedInvitation(grantId: string): Promise<void> {
  const { error } = await client().rpc('decline_caregiver_access', { p_grant_id: grantId });
  if (error) throw error;
}

export async function getSharedDocumentUrl(ownerId: string, documentId: string): Promise<string> {
  const db = client();
  const { data: document, error: documentError } = await db.from('medical_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('user_id', ownerId)
    .single();
  if (documentError) throw documentError;
  const { data, error } = await db.storage.from('medical-documents').createSignedUrl(document.storage_path, 30);
  if (error) throw error;
  return data.signedUrl;
}

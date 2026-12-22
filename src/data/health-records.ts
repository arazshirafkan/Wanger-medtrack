import { supabase } from '../lib/supabase';

export interface MedicalDocumentRecord {
  id: string;
  fileName: string;
  mediaType: string;
  byteSize: number;
  documentDate: string | null;
  category: string;
  createdAt: string;
}

export interface MedicalConditionRecord {
  id: string;
  displayName: string;
  clinicalCode: string;
  status: 'active' | 'resolved' | 'inactive';
  onsetDate: string | null;
  notes: string;
}

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const maxFileSize = 20 * 1024 * 1024;

export async function loadMedicalDocuments(userId: string): Promise<MedicalDocumentRecord[]> {
  const { data, error } = await client().from('medical_documents')
    .select('id, file_name, media_type, byte_size, document_date, category, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    fileName: row.file_name,
    mediaType: row.media_type,
    byteSize: Number(row.byte_size),
    documentDate: row.document_date,
    category: row.category,
    createdAt: row.created_at,
  }));
}

export async function uploadMedicalDocument(userId: string, file: File): Promise<MedicalDocumentRecord> {
  if (!allowedTypes.has(file.type)) throw new Error('فقط فایل PDF، JPG، PNG یا WebP مجاز است.');
  if (file.size <= 0 || file.size > maxFileSize) throw new Error('حجم فایل باید کمتر از ۲۰ مگابایت باشد.');

  const safeName = file.name.replace(/[^\p{L}\p{N}._() -]/gu, '_').slice(0, 180) || 'medical-document';
  const storagePath = `${userId}/${crypto.randomUUID()}/${safeName}`;
  const db = client();

  const { error: uploadError } = await db.storage.from('medical-documents').upload(storagePath, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const { data, error } = await db.from('medical_documents').insert({
    user_id: userId,
    storage_path: storagePath,
    file_name: file.name.slice(0, 255),
    media_type: file.type,
    byte_size: file.size,
    category: 'other',
  }).select('id, file_name, media_type, byte_size, document_date, category, created_at').single();

  if (error) {
    await db.storage.from('medical-documents').remove([storagePath]);
    throw error;
  }

  return {
    id: data.id,
    fileName: data.file_name,
    mediaType: data.media_type,
    byteSize: Number(data.byte_size),
    documentDate: data.document_date,
    category: data.category,
    createdAt: data.created_at,
  };
}

export async function getMedicalDocumentUrl(userId: string, documentId: string): Promise<string> {
  const { data: document, error: documentError } = await client().from('medical_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();
  if (documentError) throw documentError;

  const { data, error } = await client().storage.from('medical-documents')
    .createSignedUrl(document.storage_path, 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteMedicalDocument(userId: string, documentId: string): Promise<void> {
  const db = client();
  const { data: document, error: documentError } = await db.from('medical_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();
  if (documentError) throw documentError;

  const { error: storageError } = await db.storage.from('medical-documents').remove([document.storage_path]);
  if (storageError) throw storageError;

  const { error } = await db.from('medical_documents')
    .delete()
    .eq('id', documentId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function loadMedicalConditions(userId: string): Promise<MedicalConditionRecord[]> {
  const { data, error } = await client().from('medical_conditions')
    .select('id, display_name, clinical_code, status, onset_date, notes')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    displayName: row.display_name,
    clinicalCode: row.clinical_code ?? '',
    status: row.status,
    onsetDate: row.onset_date,
    notes: row.notes ?? '',
  }));
}

export async function saveMedicalCondition(
  userId: string,
  input: { displayName: string; clinicalCode: string; notes: string },
): Promise<MedicalConditionRecord> {
  const { data, error } = await client().from('medical_conditions').insert({
    user_id: userId,
    display_name: input.displayName.trim(),
    clinical_code: input.clinicalCode.trim() || null,
    notes: input.notes.trim() || null,
    source: 'user_entered',
  }).select('id, display_name, clinical_code, status, onset_date, notes').single();
  if (error) throw error;
  return {
    id: data.id,
    displayName: data.display_name,
    clinicalCode: data.clinical_code ?? '',
    status: data.status,
    onsetDate: data.onset_date,
    notes: data.notes ?? '',
  };
}

export async function resolveMedicalCondition(userId: string, conditionId: string): Promise<void> {
  const { error } = await client().from('medical_conditions')
    .update({ status: 'resolved', resolved_date: new Date().toISOString().slice(0, 10) })
    .eq('id', conditionId)
    .eq('user_id', userId);
  if (error) throw error;
}

export interface PrescriptionRecord {
  id: string;
  medicationId: string;
  medicationName: string;
  prescriber: string;
  pharmacy: string;
  prescribedOn: string | null;
  expiresOn: string | null;
  instructions: string;
}

export interface MedicationChoice {
  id: string;
  name: string;
}

export async function loadMedicationChoices(userId: string): Promise<MedicationChoice[]> {
  const { data, error } = await client().from('medications')
    .select('id, display_name')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('display_name');
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: row.id, name: row.display_name }));
}

export async function loadPrescriptionRecords(userId: string): Promise<PrescriptionRecord[]> {
  const db = client();
  const [prescriptions, medications] = await Promise.all([
    db.from('prescriptions')
      .select('id, medication_id, prescriber, pharmacy, prescribed_on, expires_on, instructions')
      .eq('user_id', userId)
      .order('prescribed_on', { ascending: false }),
    db.from('medications')
      .select('id, display_name')
      .eq('user_id', userId),
  ]);
  if (prescriptions.error) throw prescriptions.error;
  if (medications.error) throw medications.error;
  const names = new Map((medications.data ?? []).map((row) => [row.id, row.display_name]));
  return (prescriptions.data ?? []).map((row) => ({
    id: row.id,
    medicationId: row.medication_id,
    medicationName: names.get(row.medication_id) ?? 'دارو',
    prescriber: row.prescriber ?? '',
    pharmacy: row.pharmacy ?? '',
    prescribedOn: row.prescribed_on,
    expiresOn: row.expires_on,
    instructions: row.instructions ?? '',
  }));
}

export async function savePrescriptionRecord(
  userId: string,
  input: {
    medicationId: string;
    prescriber: string;
    pharmacy: string;
    prescribedOn: string;
    expiresOn: string;
    instructions: string;
  },
): Promise<void> {
  if (input.prescribedOn && input.expiresOn && input.expiresOn < input.prescribedOn) {
    throw new Error('تاریخ انقضای نسخه نمی‌تواند قبل از تاریخ صدور باشد.');
  }
  const { error } = await client().from('prescriptions').insert({
    user_id: userId,
    medication_id: input.medicationId,
    prescriber: input.prescriber.trim() || null,
    pharmacy: input.pharmacy.trim() || null,
    prescribed_on: input.prescribedOn || null,
    expires_on: input.expiresOn || null,
    instructions: input.instructions.trim() || null,
  });
  if (error) throw error;
}

export async function updatePrescriptionRecord(
  userId: string,
  prescriptionId: string,
  input: {
    medicationId: string;
    prescriber: string;
    pharmacy: string;
    prescribedOn: string;
    expiresOn: string;
    instructions: string;
  },
): Promise<void> {
  if (input.prescribedOn && input.expiresOn && input.expiresOn < input.prescribedOn) {
    throw new Error('تاریخ انقضای نسخه نمی‌تواند قبل از تاریخ صدور باشد.');
  }
  const { error } = await client().from('prescriptions').update({
    medication_id: input.medicationId,
    prescriber: input.prescriber.trim() || null,
    pharmacy: input.pharmacy.trim() || null,
    prescribed_on: input.prescribedOn || null,
    expires_on: input.expiresOn || null,
    instructions: input.instructions.trim() || null,
  }).eq('id', prescriptionId).eq('user_id', userId);
  if (error) throw error;
}

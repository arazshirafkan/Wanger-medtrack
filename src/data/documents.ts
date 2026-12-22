import { supabase } from '../lib/supabase';

export interface MedicalDocument {
  id: string;
  fileName: string;
  mediaType: string;
  byteSize: number;
  documentDate: string | null;
  category: string;
  createdAt: string;
}

const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 20 * 1024 * 1024;

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function listMedicalDocuments(userId: string): Promise<MedicalDocument[]> {
  const { data, error } = await client().from('medical_documents')
    .select('id,file_name,media_type,byte_size,document_date,category,created_at')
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

export async function uploadMedicalDocument(
  userId: string,
  file: File,
  category = 'other',
  documentDate?: string,
): Promise<MedicalDocument> {
  if (!ALLOWED_TYPES.has(file.type)) throw new Error('فقط PDF، JPEG، PNG و WebP مجاز هستند.');
  if (file.size <= 0 || file.size > MAX_BYTES) throw new Error('حجم فایل باید حداکثر ۲۰ مگابایت باشد.');

  const db = client();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120) || 'document';
  const storagePath = `${userId}/${crypto.randomUUID()}-${safeName}`;
  const upload = await db.storage.from('medical-documents').upload(storagePath, file, {
    contentType: file.type,
    cacheControl: 'private, max-age=0',
    upsert: false,
  });
  if (upload.error) throw upload.error;

  const { data, error } = await db.from('medical_documents').insert({
    user_id: userId,
    storage_path: storagePath,
    file_name: file.name.slice(0, 255),
    media_type: file.type,
    byte_size: file.size,
    category,
    document_date: documentDate || null,
  }).select('id,file_name,media_type,byte_size,document_date,category,created_at').single();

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

export async function createMedicalDocumentUrl(userId: string, documentId: string): Promise<string> {
  const db = client();
  const { data, error } = await db.from('medical_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();
  if (error) throw error;

  const signed = await db.storage.from('medical-documents').createSignedUrl(data.storage_path, 60);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}

export async function deleteMedicalDocument(userId: string, documentId: string): Promise<void> {
  const db = client();
  const { data, error } = await db.from('medical_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();
  if (error) throw error;

  const removed = await db.storage.from('medical-documents').remove([data.storage_path]);
  if (removed.error) throw removed.error;

  const deleted = await db.from('medical_documents').delete()
    .eq('id', documentId)
    .eq('user_id', userId);
  if (deleted.error) throw deleted.error;
}

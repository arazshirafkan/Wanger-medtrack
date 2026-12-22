import { useEffect, useState, type ChangeEvent } from 'react';
import { createMedicalDocumentUrl, deleteMedicalDocument, listMedicalDocuments, uploadMedicalDocument, type MedicalDocument } from '../data/documents';

export default function DocumentsPanel({ userId, configured }: { userId?: string; configured: boolean }) {
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!userId || !configured) return;
    let active = true;
    void listMedicalDocuments(userId).then((rows) => { if (active) setDocuments(rows); })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'بارگذاری مدارک انجام نشد.'); });
    return () => { active = false; };
  }, [userId, configured]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !userId) return;
    setBusy(true);
    setMessage('');
    try {
      const saved = await uploadMedicalDocument(userId, file);
      setDocuments((current) => [saved, ...current]);
      setMessage('فایل در فضای خصوصی حساب ذخیره شد.');
      event.target.value = '';
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'بارگذاری فایل انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpen(id: string) {
    if (!userId) return;
    setBusy(true);
    setMessage('');
    try {
      const url = await createMedicalDocumentUrl(userId, id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'دریافت لینک امن انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (!userId || !window.confirm('این مدرک و فایل خصوصی آن حذف شود؟')) return;
    setBusy(true);
    setMessage('');
    try {
      await deleteMedicalDocument(userId, id);
      setDocuments((current) => current.filter((item) => item.id !== id));
      setMessage('مدرک حذف شد.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف مدرک انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (!configured || !userId) {
    return <section className="panel full-panel"><h3>مدارک پزشکی</h3><div className="empty-state"><strong>فضای خصوصی هنوز متصل نیست</strong><p>برای جلوگیری از ذخیره ناامن، بارگذاری فایل در حالت پیش‌نمایش غیرفعال است.</p></div></section>;
  }

  return <section className="panel full-panel">
    <div className="panel-heading"><div><span className="eyebrow">فضای ذخیره‌سازی خصوصی</span><h3>مدارک پزشکی</h3><p className="muted">PDF و تصویر تا سقف ۲۰ مگابایت. لینک دانلود فقط ۶۰ ثانیه اعتبار دارد.</p></div>
      <label className="primary-button upload-button">{busy ? 'در حال انجام…' : '＋ بارگذاری مدرک'}<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} onChange={handleUpload} /></label>
    </div>
    {message && <p className="settings-feedback" role="status">{message}</p>}
    {documents.length === 0 ? <div className="empty-state"><strong>هنوز مدرکی ثبت نشده</strong><p>فایل‌ها در bucket خصوصی ذخیره می‌شوند و URL عمومی ندارند.</p></div> : documents.map((item) => <div className="list-row" key={item.id}><span className="list-icon">▤</span><div><strong>{item.fileName}</strong><small>{(item.byteSize / 1024 / 1024).toFixed(2)} MB · {new Date(item.createdAt).toLocaleDateString('fa-IR')}</small></div><button className="text-button" disabled={busy} onClick={() => void handleOpen(item.id)}>بازکردن امن</button><button className="text-button danger-text" disabled={busy} onClick={() => void handleDelete(item.id)}>حذف</button></div>)}
  </section>;
}

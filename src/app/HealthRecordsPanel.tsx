import { useEffect, useState, type FormEvent } from 'react';
import {
  deleteMedicalDocument,
  getMedicalDocumentUrl,
  loadMedicalConditions,
  loadMedicalDocuments,
  loadMedicationChoices,
  loadPrescriptionRecords,
  resolveMedicalCondition,
  saveMedicalCondition,
  savePrescriptionRecord,
  updatePrescriptionRecord,
  uploadMedicalDocument,
  type MedicalConditionRecord,
  type MedicalDocumentRecord,
  type MedicationChoice,
  type PrescriptionRecord,
} from '../data/health-records';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function HealthRecordsPanel({ userId }: { userId: string }) {
  const [documents, setDocuments] = useState<MedicalDocumentRecord[]>([]);
  const [conditions, setConditions] = useState<MedicalConditionRecord[]>([]);
  const [medicationChoices, setMedicationChoices] = useState<MedicationChoice[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);
  const [editingPrescriptionId, setEditingPrescriptionId] = useState<string | null>(null);
  const [prescriptionDraft, setPrescriptionDraft] = useState({ medicationId: '', prescriber: '', pharmacy: '', prescribedOn: '', expiresOn: '', instructions: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conditionDraft, setConditionDraft] = useState({ displayName: '', clinicalCode: '', notes: '' });
  const [showConditionForm, setShowConditionForm] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([loadMedicalDocuments(userId), loadMedicalConditions(userId), loadMedicationChoices(userId), loadPrescriptionRecords(userId)]).then(([nextDocuments, nextConditions, nextMedicationChoices, nextPrescriptions]) => {
      if (!active) return;
      setDocuments(nextDocuments);
      setConditions(nextConditions);
      setMedicationChoices(nextMedicationChoices);
      setPrescriptions(nextPrescriptions);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'بارگذاری سوابق سلامت انجام نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function addCondition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conditionDraft.displayName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const record = await saveMedicalCondition(userId, conditionDraft);
      setConditions((current) => [record, ...current]);
      setConditionDraft({ displayName: '', clinicalCode: '', notes: '' });
      setShowConditionForm(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت وضعیت سلامت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function savePrescription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prescriptionDraft.medicationId) return;
    setBusy(true);
    setError('');
    try {
      if (editingPrescriptionId) {
        await updatePrescriptionRecord(userId, editingPrescriptionId, prescriptionDraft);
      } else {
        await savePrescriptionRecord(userId, prescriptionDraft);
      }
      const next = await loadPrescriptionRecords(userId);
      setPrescriptions(next);
      setPrescriptionDraft({ medicationId: '', prescriber: '', pharmacy: '', prescribedOn: '', expiresOn: '', instructions: '' });
      setShowPrescriptionForm(false);
      setEditingPrescriptionId(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت نسخه انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const record = await uploadMedicalDocument(userId, file);
      setDocuments((current) => [record, ...current]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'آپلود فایل انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function openDocument(documentId: string) {
    setError('');
    try {
      const url = await getMedicalDocumentUrl(userId, documentId);
      window.location.assign(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ساخت لینک امن فایل انجام نشد.');
    }
  }

  async function removeDocument(document: MedicalDocumentRecord) {
    if (!window.confirm(`فایل «${document.fileName}» برای همیشه حذف شود؟`)) return;
    setBusy(true);
    setError('');
    try {
      await deleteMedicalDocument(userId, document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'حذف فایل انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function resolveCondition(conditionId: string) {
    setBusy(true);
    setError('');
    try {
      await resolveMedicalCondition(userId, conditionId);
      setConditions((current) => current.map((item) => item.id === conditionId ? { ...item, status: 'resolved' } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'به‌روزرسانی وضعیت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="health-records-grid">
      <section className="panel full-panel">
        <div className="panel-heading">
          <div><span className="eyebrow">اطلاعات ساختاریافته</span><h3>وضعیت‌های سلامت</h3></div>
          <button className="primary-button" onClick={() => setShowConditionForm((value) => !value)}>＋ ثبت مورد</button>
        </div>
        <p className="muted">این فهرست فقط سوابق واردشده توسط کاربر را نگه می‌دارد و تشخیص یا ارزیابی پزشکی انجام نمی‌دهد.</p>
        {showConditionForm && <form className="entry-form" onSubmit={addCondition}>
          <label>عنوان وضعیت<input required value={conditionDraft.displayName} onChange={(event) => setConditionDraft({ ...conditionDraft, displayName: event.target.value })} /></label>
          <label>کد بالینی اختیاری<input value={conditionDraft.clinicalCode} onChange={(event) => setConditionDraft({ ...conditionDraft, clinicalCode: event.target.value })} /></label>
          <label className="form-wide">یادداشت<input value={conditionDraft.notes} onChange={(event) => setConditionDraft({ ...conditionDraft, notes: event.target.value })} /></label>
          <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowConditionForm(false)}>انصراف</button><button className="primary-button" disabled={busy}>ذخیره سابقه</button></div>
        </form>}
        {conditions.length === 0 && !loading ? <div className="empty-state"><strong>وضعیت سلامتی ثبت نشده</strong><p>در صورت نیاز، سوابقی را که خودت می‌خواهی نگهداری کنی وارد کن.</p></div> : conditions.map((condition) => (
          <div className="list-row" key={condition.id}>
            <span className="list-icon">＋</span>
            <div><strong>{condition.displayName}</strong><small>{condition.clinicalCode || 'بدون کد بالینی'} · {condition.status === 'active' ? 'فعال' : condition.status === 'resolved' ? 'برطرف‌شده' : 'غیرفعال'}</small></div>
            {condition.status === 'active' && <button className="text-button" disabled={busy} onClick={() => void resolveCondition(condition.id)}>ثبت برطرف‌شدن</button>}
          </div>
        ))}
      </section>

      <section className="panel full-panel">
        <div className="panel-heading">
          <div><span className="eyebrow">اطلاعات نسخه</span><h3>نسخه‌های ثبت‌شده</h3></div>
          <button className="primary-button" disabled={medicationChoices.length === 0} onClick={() => { setShowPrescriptionForm((value) => !value); setEditingPrescriptionId(null); setPrescriptionDraft({ medicationId: '', prescriber: '', pharmacy: '', prescribedOn: '', expiresOn: '', instructions: '' }); }}>＋ ثبت نسخه</button>
        </div>
        <p className="muted">این بخش فقط اطلاعات نسخه‌ای را که خودت وارد می‌کنی نگهداری می‌کند و دستور مصرف را تفسیر یا تغییر نمی‌دهد.</p>
        {showPrescriptionForm && <form className="entry-form" onSubmit={savePrescription}>
          <label>داروی مرتبط<select required value={prescriptionDraft.medicationId} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, medicationId: event.target.value })}><option value="">انتخاب دارو</option>{medicationChoices.map((medication) => <option key={medication.id} value={medication.id}>{medication.name}</option>)}</select></label>
          <label>پزشک تجویزکننده<input value={prescriptionDraft.prescriber} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, prescriber: event.target.value })} /></label>
          <label>داروخانه<input value={prescriptionDraft.pharmacy} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, pharmacy: event.target.value })} /></label>
          <label>تاریخ صدور<input type="date" value={prescriptionDraft.prescribedOn} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, prescribedOn: event.target.value })} /></label>
          <label>تاریخ انقضا<input type="date" value={prescriptionDraft.expiresOn} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, expiresOn: event.target.value })} /></label>
          <label className="form-wide">دستور ثبت‌شده<input value={prescriptionDraft.instructions} onChange={(event) => setPrescriptionDraft({ ...prescriptionDraft, instructions: event.target.value })} /></label>
          <div className="form-actions"><button type="button" className="secondary-button" onClick={() => { setShowPrescriptionForm(false); setEditingPrescriptionId(null); setPrescriptionDraft({ medicationId: '', prescriber: '', pharmacy: '', prescribedOn: '', expiresOn: '', instructions: '' }); }}>انصراف</button><button className="primary-button" disabled={busy}>{editingPrescriptionId ? 'ذخیره تغییرات' : 'ذخیره نسخه'}</button></div>
        </form>}
        {prescriptions.length === 0 && !loading ? <div className="empty-state"><strong>نسخه‌ای ثبت نشده</strong><p>برای ثبت نسخه ابتدا یک دارو در فهرست داروها ایجاد کن.</p></div> : prescriptions.map((prescription) => <div className="list-row" key={prescription.id}><span className="list-icon">▤</span><div><strong>{prescription.medicationName}</strong><small>{prescription.prescriber || 'پزشک ثبت نشده'} · {prescription.pharmacy || 'داروخانه ثبت نشده'}</small><small>{prescription.prescribedOn || 'تاریخ صدور نامشخص'}{prescription.expiresOn ? ` · انقضا: ${prescription.expiresOn}` : ''}</small>{prescription.instructions && <small>{prescription.instructions}</small>}</div><button className="text-button" disabled={busy} onClick={() => { setPrescriptionDraft({ medicationId: prescription.medicationId, prescriber: prescription.prescriber, pharmacy: prescription.pharmacy, prescribedOn: prescription.prescribedOn ?? '', expiresOn: prescription.expiresOn ?? '', instructions: prescription.instructions }); setEditingPrescriptionId(prescription.id); setShowPrescriptionForm(true); }}>ویرایش</button></div>)}
      </section>
      <section className="panel full-panel">
        <div className="panel-heading">
          <div><span className="eyebrow">فضای ذخیره‌سازی خصوصی</span><h3>مدارک پزشکی</h3></div>
          <label className="primary-button upload-button">＋ افزودن فایل<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { void uploadFile(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label>
        </div>
        <p className="muted">PDF، JPG، PNG و WebP تا ۲۰ مگابایت. فایل‌ها خصوصی هستند و لینک دسترسی موقت دارند.</p>
        {documents.length === 0 && !loading ? <div className="empty-state"><strong>مدرکی بارگذاری نشده</strong><p>فایل‌ها فقط در فضای خصوصی حساب ذخیره می‌شوند.</p></div> : documents.map((document) => (
          <div className="list-row" key={document.id}>
            <span className="list-icon">▤</span>
            <div><strong>{document.fileName}</strong><small>{formatBytes(document.byteSize)} · {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(document.createdAt))}</small></div>
            <button className="text-button" disabled={busy} onClick={() => void openDocument(document.id)}>بازکردن</button>
            <button className="text-button danger-text" disabled={busy} onClick={() => void removeDocument(document)}>حذف</button>
          </div>
        ))}
      </section>
      {loading && <p className="loading-note" role="status">در حال بارگذاری سوابق…</p>}
      {busy && <p className="loading-note" role="status">در حال انجام عملیات…</p>}
      {error && <p className="data-error" role="alert">{error}</p>}
    </div>
  );
}

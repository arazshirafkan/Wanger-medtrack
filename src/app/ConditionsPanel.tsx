import { useEffect, useState, type FormEvent } from 'react';
import { createMedicalCondition, deleteMedicalCondition, listMedicalConditions, updateMedicalConditionStatus, type MedicalCondition } from '../data/conditions';

export default function ConditionsPanel({ userId, configured }: { userId?: string; configured: boolean }) {
  const [items, setItems] = useState<MedicalCondition[]>([]);
  const [draft, setDraft] = useState({ displayName: '', clinicalCode: '', onsetDate: '', notes: '' });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId || !configured) { setLoading(false); return; }
    let active = true;
    void listMedicalConditions(userId).then((rows) => { if (active) setItems(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'بارگذاری سوابق انجام نشد.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, configured]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !draft.displayName.trim()) return;
    setBusy(true); setError('');
    try {
      const item = await createMedicalCondition(userId, draft);
      setItems((current) => [item, ...current]);
      setDraft({ displayName: '', clinicalCode: '', onsetDate: '', notes: '' });
      setShowForm(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت سابقه انجام نشد.');
    } finally { setBusy(false); }
  }

  async function changeStatus(item: MedicalCondition, status: 'resolved' | 'inactive') {
    if (!userId) return;
    setBusy(true); setError('');
    try {
      await updateMedicalConditionStatus(userId, item.id, status);
      setItems((current) => current.map((row) => row.id === item.id ? {
        ...row,
        status,
        resolvedDate: status === 'resolved' ? new Date().toISOString().slice(0, 10) : null,
      } : row));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تغییر وضعیت انجام نشد.');
    } finally { setBusy(false); }
  }

  async function remove(item: MedicalCondition) {
    if (!userId || !window.confirm('این سابقه سلامت حذف شود؟')) return;
    setBusy(true); setError('');
    try {
      await deleteMedicalCondition(userId, item.id);
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'حذف سابقه انجام نشد.');
    } finally { setBusy(false); }
  }

  if (!configured || !userId) return <section className="panel full-panel"><h3>سوابق سلامت</h3><div className="empty-state"><strong>حساب امن لازم است</strong><p>برای حفاظت از اطلاعات سلامت، ثبت سوابق در حالت پیش‌نمایش غیرفعال است.</p></div></section>;

  return <section className="panel full-panel">
    <div className="panel-heading"><div><span className="eyebrow">تاریخچه واردشده توسط کاربر</span><h3>سوابق سلامت</h3></div><button className="primary-button" onClick={() => setShowForm((value) => !value)}>＋ ثبت سابقه</button></div>
    <div className="ai-safety-note"><strong>محدوده:</strong> این بخش فقط اطلاعاتی را که خودت وارد می‌کنی نگهداری می‌کند. عنوان یا کد واردشده به معنی تشخیص تأییدشده پزشکی نیست.</div>
    {showForm && <form className="entry-form" onSubmit={submit}>
      <label>عنوان سابقه<input required maxLength={200} value={draft.displayName} onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} /></label>
      <label>کد بالینی (اختیاری)<input maxLength={100} value={draft.clinicalCode} onChange={(event) => setDraft({ ...draft, clinicalCode: event.target.value })} /></label>
      <label>تاریخ شروع (اختیاری)<input type="date" value={draft.onsetDate} onChange={(event) => setDraft({ ...draft, onsetDate: event.target.value })} /></label>
      <label className="wide-field">یادداشت<textarea rows={3} maxLength={4000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
      <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>انصراف</button><button className="primary-button" disabled={busy}>ذخیره سابقه</button></div>
    </form>}
    {loading && <p className="loading-note" role="status">در حال بارگذاری…</p>}
    {error && <p className="data-error" role="alert">{error}</p>}
    {!loading && items.length === 0 && <div className="empty-state"><strong>سابقه‌ای ثبت نشده</strong><p>در صورت نیاز می‌توانی سوابقی را که خودت می‌خواهی نگهداری کنی ثبت کنی.</p></div>}
    {items.map((item) => <div className="list-row condition-row" key={item.id}>
      <span className="list-icon">＋</span>
      <div><strong>{item.displayName}</strong><small>{item.clinicalCode || 'بدون کد بالینی'} · {item.status === 'active' ? 'فعال' : item.status === 'resolved' ? 'برطرف‌شده' : 'غیرفعال'}</small>{item.notes && <small>{item.notes}</small>}</div>
      {item.status === 'active' && <><button className="text-button" disabled={busy} onClick={() => void changeStatus(item, 'resolved')}>برطرف‌شده</button><button className="text-button" disabled={busy} onClick={() => void changeStatus(item, 'inactive')}>غیرفعال</button></>}
      <button className="text-button danger-text" disabled={busy} onClick={() => void remove(item)}>حذف</button>
    </div>)}
  </section>;
}

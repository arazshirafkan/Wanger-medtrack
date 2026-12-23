import { useEffect, useState } from 'react';
import { loadDoseHistory, type DoseHistoryRecord } from '../data/dose-history';

function statusLabel(status: DoseHistoryRecord['status']) {
  return status === 'taken' ? 'مصرف گزارش شد' : status === 'skipped' ? 'مصرف نشد' : 'نامشخص';
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function DoseHistoryPanel({ userId }: { userId: string }) {
  const [records, setRecords] = useState<DoseHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void loadDoseHistory(userId).then((rows) => {
      if (active) setRecords(rows);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'بارگذاری سوابق مصرف انجام نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  return <section className="panel full-panel">
    <div className="panel-heading"><div><span className="eyebrow">دفتر ثبت تغییرناپذیر</span><h3>سوابق کامل مصرف</h3><p className="muted">این فهرست تمام رویدادهای ثبت‌شده را مستقل از بازه نمایش نوبت‌های آینده بارگذاری می‌کند.</p></div></div>
    <p className="muted">وضعیت‌ها گزارش خود کاربر هستند، نه اثبات مصرف دارو. اصلاحات به‌صورت رویداد جداگانه نگهداری می‌شوند.</p>
    {loading && <p className="loading-note" role="status">در حال بارگذاری همه سوابق…</p>}
    {error && <p className="data-error" role="alert">{error}</p>}
    {!loading && !error && records.length === 0 && <div className="empty-state"><strong>هنوز رویدادی ثبت نشده</strong><p>پس از ثبت وضعیت نوبت‌های دارویی، تاریخچه اینجا نمایش داده می‌شود.</p></div>}
    {records.map((record) => <article className="list-row" key={record.id}>
      <span className="list-icon">✓</span>
      <div><strong>{record.medicationName}</strong><small>{statusLabel(record.status)} · ثبت: {formatDate(record.reportedAt)}</small><small>نوبت برنامه‌ریزی‌شده: {formatDate(record.scheduledFor)}</small>{record.correctionOf && <small>این رویداد اصلاح رویداد قبلی است.</small>}</div>
    </article>)}
    {!loading && records.length > 0 && <p className="muted">تعداد رویدادهای بارگذاری‌شده: {records.length.toLocaleString('fa-IR')}</p>}
  </section>;
}

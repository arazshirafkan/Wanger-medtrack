import { useEffect, useState } from 'react';
import { getSharedDocumentUrl, loadSharedAccess, type SharedAccessSnapshot } from '../data/sharing';

const scopeLabels: Record<string, string> = {
  'medications:read': 'داروها',
  'dose_history:read': 'سوابق نوبت‌ها',
  'appointments:read': 'قرارها',
  'measurements:read': 'اندازه‌گیری‌ها',
  'conditions:read': 'وضعیت‌های سلامت',
  'documents:read': 'مدارک',
  'prescriptions:read': 'نسخه‌ها',
};

export default function SharedWithMePanel({ userId }: { userId: string }) {
  const [snapshots, setSnapshots] = useState<SharedAccessSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void loadSharedAccess(userId).then((data) => {
      if (active) setSnapshots(data);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'دسترسی‌های اشتراکی بارگذاری نشدند.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function openDocument(ownerId: string, documentId: string) {
    setError('');
    try {
      const url = await getSharedDocumentUrl(ownerId, documentId);
      window.location.assign(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دسترسی به فایل انجام نشد.');
    }
  }

  return (
    <div className="shared-access-stack">
      <section className="panel full-panel">
        <span className="eyebrow">دسترسی‌های دریافتی</span>
        <h3>اطلاعاتی که با تو به اشتراک گذاشته شده</h3>
        <p className="muted">این اطلاعات فقط خواندنی هستند. دامنه و اعتبار هر دسترسی را صاحب حساب تعیین می‌کند و ممکن است هر لحظه آن را لغو کند.</p>
        {loading && <p className="loading-note" role="status">در حال بارگذاری…</p>}
        {!loading && snapshots.length === 0 && <div className="empty-state"><strong>دسترسی اشتراکی فعالی نداری</strong><p>اگر کسی اطلاعاتی را با تو به اشتراک بگذارد، اینجا نمایش داده می‌شود.</p></div>}
      </section>

      {snapshots.map((snapshot) => (
        <section className="panel full-panel shared-owner-panel" key={snapshot.grantId}>
          <div className="panel-heading">
            <div><span className="eyebrow">حساب صاحب اطلاعات</span><h3>شناسه {snapshot.ownerId.slice(0, 8)}</h3></div>
            <span className="badge-neutral">فقط خواندنی</span>
          </div>
          <p className="muted">دسترسی‌ها: {snapshot.scopes.map((scope) => scopeLabels[scope] ?? scope).join('، ')}</p>
          {snapshot.expiresAt && <p className="muted">انقضا: {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(snapshot.expiresAt))}</p>}

          {snapshot.medications.length > 0 && <div className="shared-section"><strong>داروها</strong>{snapshot.medications.map((item) => <div className="list-row" key={item.id}><span className="list-icon">＋</span><div><strong>{item.name}</strong><small>{[item.strength, item.instructions].filter(Boolean).join(' · ') || 'جزئیات ثبت نشده'}</small></div></div>)}</div>}

          {snapshot.prescriptions.length > 0 && <div className="shared-section"><strong>نسخه‌ها</strong>{snapshot.prescriptions.map((item) => <div className="list-row" key={item.id}><span className="list-icon">▤</span><div><strong>{snapshot.medications.find((medication) => medication.id === item.medicationId)?.name ?? 'نسخه'}</strong><small>{item.prescriber || 'پزشک ثبت نشده'} · {item.pharmacy || 'داروخانه ثبت نشده'}</small></div></div>)}</div>}

          {snapshot.appointments.length > 0 && <div className="shared-section"><strong>قرارها</strong>{snapshot.appointments.map((item) => <div className="list-row" key={item.id}><span className="list-icon">◷</span><div><strong>{item.title}</strong><small>{item.clinician || 'پزشک ثبت نشده'} · {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.startsAt))}</small></div></div>)}</div>}

          {snapshot.measurements.length > 0 && <div className="shared-section"><strong>اندازه‌گیری‌ها</strong>{snapshot.measurements.map((item) => <div className="list-row" key={item.id}><span className="list-icon">⌁</span><div><strong>{item.kind}: {item.value} {item.unit}</strong><small>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(item.measuredAt))}</small></div></div>)}</div>}

          {snapshot.conditions.length > 0 && <div className="shared-section"><strong>وضعیت‌های سلامت</strong>{snapshot.conditions.map((item) => <div className="list-row" key={item.id}><span className="list-icon">＋</span><div><strong>{item.name}</strong><small>{item.status === 'active' ? 'فعال' : item.status === 'resolved' ? 'برطرف‌شده' : 'غیرفعال'}{item.notes ? ` · ${item.notes}` : ''}</small></div></div>)}</div>}

          {snapshot.documents.length > 0 && <div className="shared-section"><strong>مدارک خصوصی</strong>{snapshot.documents.map((item) => <div className="list-row" key={item.id}><span className="list-icon">▤</span><div><strong>{item.fileName}</strong><small>{Math.round(item.byteSize / 1024).toLocaleString('fa-IR')} KB</small></div><button className="text-button" onClick={() => void openDocument(snapshot.ownerId, item.id)}>بازکردن موقت</button></div>)}</div>}

          {snapshot.events.length > 0 && <div className="shared-section"><strong>رویدادهای گزارش‌شده</strong>{snapshot.events.slice(0, 20).map((item) => <div className="list-row" key={item.id}><span className="list-icon">✓</span><div><strong>{item.status === 'taken' ? 'گزارش مصرف شد' : item.status === 'skipped' ? 'گزارش مصرف نشد' : 'گزارش نامشخص'}</strong><small>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.reportedAt))}</small></div></div>)}</div>}
        </section>
      ))}
      {error && <p className="data-error" role="alert">{error}</p>}
    </div>
  );
}

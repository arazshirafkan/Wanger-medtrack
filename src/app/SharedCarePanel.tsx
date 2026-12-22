import { useEffect, useState } from 'react';
import { loadSharedHealthWorkspaces, type SharedHealthWorkspace } from '../data/shared';

export default function SharedCarePanel({ userId, configured }: { userId?: string; configured: boolean }) {
  const [workspaces, setWorkspaces] = useState<SharedHealthWorkspace[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !configured) { setLoading(false); return; }
    let active = true;
    void loadSharedHealthWorkspaces(userId).then((rows) => { if (active) setWorkspaces(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'بارگذاری داده‌های اشتراکی انجام نشد.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, configured]);

  if (!configured || !userId) return <section className="panel full-panel"><h3>فضاهای اشتراکی</h3><div className="empty-state"><strong>حساب امن لازم است</strong><p>برای مشاهده دسترسی‌های مراقب باید وارد حساب شوی.</p></div></section>;

  return <section className="panel full-panel"><span className="eyebrow">فقط مشاهده</span><h3>فضاهای سلامت اشتراکی</h3><p className="muted">داده‌های این بخش متعلق به حساب‌های دیگر است. امکان ویرایش یا ثبت رویداد از طرف مالک وجود ندارد.</p>
    {loading && <p className="muted">در حال بارگذاری…</p>}
    {error && <p className="data-error" role="alert">{error}</p>}
    {!loading && workspaces.length === 0 && <div className="empty-state"><strong>دسترسی فعالی نداری</strong><p>اگر مالک حسابی دسترسی را برای ایمیل تأییدشده‌ات فعال کند، اطلاعات انتخاب‌شده اینجا نمایش داده می‌شوند.</p></div>}
    {workspaces.map((workspace) => <article className="shared-workspace" key={workspace.ownerId}>
      <div className="shared-heading"><strong>فضای سلامت اشتراکی</strong><small>شناسه مالک: {workspace.ownerId.slice(0, 8)}…</small></div>
      {workspace.scopes.includes('medications') && <div className="settings-group"><strong>داروها</strong>{workspace.medications.length ? workspace.medications.map((item) => <p key={item.id}>{item.name} {item.strength ?? ''} {item.instructions ?? ''}</p>) : <p>دارویی ثبت نشده است.</p>}</div>}
      {workspace.scopes.includes('appointments') && <div className="settings-group"><strong>قرارها</strong>{workspace.appointments.length ? workspace.appointments.map((item) => <p key={item.id}>{item.title} · {item.clinician ?? ''} · {new Date(item.startsAt).toLocaleString('fa-IR')}</p>) : <p>قراری ثبت نشده است.</p>}</div>}
      {workspace.scopes.includes('measurements') && <div className="settings-group"><strong>اندازه‌گیری‌ها</strong>{workspace.measurements.length ? workspace.measurements.map((item) => <p key={item.id}>{item.kind}: {item.value} {item.unit} · {new Date(item.measuredAt).toLocaleDateString('fa-IR')}</p>) : <p>اندازه‌گیری‌ای ثبت نشده است.</p>}</div>}
      {workspace.scopes.includes('dose_history') && <div className="settings-group"><strong>رویدادهای گزارش مصرف</strong>{workspace.doseEvents.length ? workspace.doseEvents.map((item) => <p key={item.id}>{item.status} · {new Date(item.reportedAt).toLocaleString('fa-IR')}</p>) : <p>رویدادی ثبت نشده است.</p>}</div>}
    </article>)}
  </section>;
}

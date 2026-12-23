import { useEffect, useState } from 'react';
import { loadDoseReport, type DoseReport } from '../data/reports';
import { buildHealthInsights } from '../domain/health-insights';

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function statusText(status: string): string {
  return ({
    taken: 'گزارش مصرف شد',
    skipped: 'گزارش مصرف نشد',
    uncertain: 'گزارش نامشخص',
    not_recorded: 'بدون گزارش',
  } as Record<string, string>)[status] ?? status;
}

export default function ReportsPanel({ userId }: { userId: string }) {
  const [report, setReport] = useState<DoseReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void loadDoseReport(userId, 30).then((value) => {
      if (active) setReport(value);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'گزارش بارگذاری نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  function exportCsv() {
    if (!report) return;
    const rows = [
      ['زمان برنامه‌ریزی‌شده', 'منطقه زمانی', 'دارو', 'وضعیت گزارش‌شده', 'زمان گزارش'],
      ...report.rows.map((row) => [
        row.scheduledFor,
        row.timezone,
        row.medicationName,
        statusText(row.status),
        row.reportedAt ?? '',
      ]),
    ];
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `wanger-medtrack-dose-report-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <p className="loading-note" role="status">در حال آماده‌سازی گزارش…</p>;
  if (error) return <p className="data-error" role="alert">{error}</p>;
  if (!report) return null;

  const percent = report.total ? Math.round((report.taken / report.total) * 100) : 0;
  const insights = buildHealthInsights(report);
  const counts = [
    { label: 'گزارش مصرف شد', value: report.taken, className: 'report-taken' },
    { label: 'گزارش مصرف نشد', value: report.skipped, className: 'report-skipped' },
    { label: 'نامشخص', value: report.uncertain, className: 'report-uncertain' },
    { label: 'بدون گزارش', value: report.notRecorded, className: 'report-unrecorded' },
  ];

  return (
    <div className="reports-stack">
      <section className="panel full-panel report-summary">
        <div className="panel-heading">
          <div><span className="eyebrow">۳۰ روز اخیر</span><h3>گزارش رویدادهای برنامه دارویی</h3></div>
          <div className="report-actions"><button className="secondary-button" onClick={exportCsv}>خروجی CSV</button><button className="secondary-button" onClick={() => window.print()}>چاپ / PDF</button></div>
        </div>
        <p className="muted">این آمار فقط وضعیت‌هایی را نشان می‌دهد که کاربر گزارش کرده است. گزارش «مصرف شد» اثبات مصرف واقعی یا شاخص پزشکی نیست.</p>
        <div className="report-stats">
          <article><span>نوبت‌های برنامه‌ریزی‌شده</span><strong>{report.total.toLocaleString('fa-IR')}</strong></article>
          <article><span>دارای گزارش کاربر</span><strong>{report.reported.toLocaleString('fa-IR')}</strong></article>
          <article><span>گزارش‌شده به‌عنوان مصرف</span><strong>{percent.toLocaleString('fa-IR')}٪</strong></article>
        </div>
        <div className="report-bars">
          {counts.map((item) => <div className="report-bar-row" key={item.className}>
            <div><span>{item.label}</span><strong>{item.value.toLocaleString('fa-IR')}</strong></div>
            <div className="report-track"><i className={item.className} style={{ width: `${report.total ? (item.value / report.total) * 100 : 0}%` }} /></div>
          </div>)}
        </div>
      </section>
      <section className="panel full-panel health-insights-panel" aria-labelledby="health-insights-heading">
        <div className="panel-heading"><div><span className="eyebrow">تحلیل توصیفی و هشدارهای ایمن</span><h3 id="health-insights-heading">نکته‌های حاصل از سوابق ثبت‌شده</h3></div></div>
        <p className="muted">این نکته‌ها فقط از رویدادهایی ساخته می‌شوند که خودت ثبت کرده‌ای. هیچ تشخیص، ارزیابی بالینی یا توصیه‌ای برای تغییر دارو انجام نمی‌شود.</p>
        {insights.length === 0 ? <div className="empty-state"><strong>هنوز داده کافی وجود ندارد</strong><p>پس از ثبت نوبت‌ها، خلاصه توصیفی و هشدارهای مرتبط در این بخش نمایش داده می‌شوند.</p></div> : (
          <div className="health-insights-list">
            {insights.map((insight) => <article className={`health-insight ${insight.severity === 'attention' ? 'health-insight-attention' : 'health-insight-info'}`} key={insight.id}>
              <strong>{insight.title}</strong>
              <p>{insight.description}</p>
            </article>)}
          </div>
        )}
      </section>
      <section className="panel full-panel">
        <div className="panel-heading"><div><span className="eyebrow">جزئیات</span><h3>نوبت‌های ثبت‌شده در بازه</h3></div></div>
        {report.rows.length === 0 ? <div className="empty-state"><strong>داده‌ای برای این بازه وجود ندارد</strong><p>گزارش فقط نوبت‌هایی را نمایش می‌دهد که قبلاً در سیستم برنامه‌ریزی شده‌اند.</p></div> : report.rows.map((row) => (
          <div className="list-row" key={row.occurrenceId}>
            <span className="list-icon">▥</span>
            <div><strong>{row.medicationName}</strong><small>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: row.timezone }).format(new Date(row.scheduledFor))} · {statusText(row.status)}</small></div>
          </div>
        ))}
      </section>
    </div>
  );
}

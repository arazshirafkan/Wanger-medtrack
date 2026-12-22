import { getDoseStatus, type DoseEvent, type DoseOccurrence } from '../domain/dose';

interface MedicationSummary { id: string; name: string; }
interface MeasurementSummary { id: string; kind: string; value: string; unit: string; measuredAt: string; }

function downloadCsv(filename: string, rows: string[][]) {
  const csv = ['\uFEFF' + rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')].join('');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function ReportsPanel({ medications, occurrences, events, measurements }: {
  medications: MedicationSummary[];
  occurrences: DoseOccurrence[];
  events: DoseEvent[];
  measurements: MeasurementSummary[];
}) {
  const statuses = occurrences.map((occurrence) => ({
    occurrence,
    status: getDoseStatus(events.filter((event) => event.occurrenceId === occurrence.id)),
  }));
  const counts = {
    taken: statuses.filter((item) => item.status === 'taken').length,
    skipped: statuses.filter((item) => item.status === 'skipped').length,
    uncertain: statuses.filter((item) => item.status === 'uncertain').length,
    not_recorded: statuses.filter((item) => item.status === 'not_recorded').length,
  };
  const total = statuses.length || 1;
  const labels = { taken: 'گزارش مصرف شد', skipped: 'گزارش مصرف نشد', uncertain: 'نامشخص', not_recorded: 'بدون گزارش' };

  function exportDoseCsv() {
    downloadCsv('wanger-medtrack-dose-events.csv', [
      ['occurrence_id', 'medication', 'scheduled_for', 'timezone', 'reported_status', 'reported_at'],
      ...statuses.map(({ occurrence, status }) => [
        occurrence.id,
        medications.find((medication) => medication.id === occurrence.medicationId)?.name ?? '',
        occurrence.scheduledFor,
        occurrence.timezone,
        status,
        [...events].filter((event) => event.occurrenceId === occurrence.id).sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))[0]?.reportedAt ?? '',
      ]),
    ]);
  }

  function exportMeasurementCsv() {
    downloadCsv('wanger-medtrack-measurements.csv', [
      ['measurement', 'value', 'unit', 'measured_at'],
      ...measurements.map((item) => [item.kind, item.value, item.unit, item.measuredAt]),
    ]);
  }

  return <section className="panel full-panel">
    <span className="eyebrow">خلاصه توصیفی ۱۴ روز گذشته و آینده</span>
    <h3>گزارش‌ها و روندها</h3>
    <p className="muted">این آمار فقط رویدادهای ثبت‌شده و برنامه‌های زمانی را توصیف می‌کند؛ شاخص تشخیصی یا ارزیابی کیفیت درمان نیست.</p>
    <div className="report-stats">
      {Object.entries(counts).map(([key, value]) => <div className="report-stat" key={key}><span>{labels[key as keyof typeof labels]}</span><strong>{value.toLocaleString('fa-IR')}</strong><div className="report-track"><i style={{ width: `${value / total * 100}%` }} /></div></div>)}
    </div>
    <div className="settings-group"><strong>رویدادهای برنامه دارویی</strong><p>«گزارش مصرف شد» به معنی گزارش کاربر است و به‌تنهایی مصرف واقعی را اثبات نمی‌کند.</p><button className="secondary-button" disabled={occurrences.length === 0} onClick={exportDoseCsv}>خروجی CSV سوابق برنامه</button></div>
    <div className="settings-group"><strong>اندازه‌گیری‌ها</strong><p>{measurements.length.toLocaleString('fa-IR')} رکورد ثبت شده است. تفسیر پزشکی یا پیش‌بینی از این داده‌ها انجام نمی‌شود.</p><button className="secondary-button" disabled={measurements.length === 0} onClick={exportMeasurementCsv}>خروجی CSV اندازه‌گیری‌ها</button></div>
  </section>;
}

type InsightDoseStatus = 'taken' | 'skipped' | 'uncertain' | 'not_recorded';

interface InsightDoseRow {
  scheduledFor: string;
  status: InsightDoseStatus;
}

interface InsightReport {
  from: string;
  to: string;
  total: number;
  rows: readonly InsightDoseRow[];
}

export type HealthInsightSeverity = 'info' | 'attention';

export interface HealthInsight {
  id: string;
  severity: HealthInsightSeverity;
  title: string;
  description: string;
}

function isReported(row: InsightDoseRow): boolean {
  return row.status !== 'not_recorded';
}

function reportedTakenShare(rows: readonly InsightDoseRow[]): number | null {
  const reported = rows.filter(isReported);
  if (reported.length < 3) return null;
  return reported.filter((row) => row.status === 'taken').length / reported.length;
}

/**
 * Produces descriptive, non-clinical observations from user-reported dose events.
 * It never interprets missing records as missed doses or recommends treatment changes.
 */
export function buildHealthInsights(report: InsightReport): HealthInsight[] {
  if (report.total === 0) return [];

  const insights: HealthInsight[] = [];
  const taken = report.rows.filter((row) => row.status === 'taken').length;
  const skipped = report.rows.filter((row) => row.status === 'skipped').length;
  const uncertain = report.rows.filter((row) => row.status === 'uncertain').length;
  const notRecorded = report.rows.filter((row) => row.status === 'not_recorded').length;
  const reported = taken + skipped + uncertain;
  const reportedPercent = Math.round((reported / report.total) * 100);

  insights.push({
    id: 'report-coverage',
    severity: 'info',
    title: 'پوشش ثبت اطلاعات',
    description: `برای ${reported.toLocaleString('fa-IR')} مورد از ${report.total.toLocaleString('fa-IR')} نوبت برنامه‌ریزی‌شده وضعیت ثبت شده است (${reportedPercent.toLocaleString('fa-IR')}٪). موارد بدون ثبت، به معنی مصرف‌نشدن دارو نیستند.`,
  });

  if (notRecorded > 0) {
    insights.push({
      id: 'unrecorded',
      severity: 'info',
      title: 'چند نوبت هنوز ثبت نشده‌اند',
      description: `${notRecorded.toLocaleString('fa-IR')} نوبت وضعیت ثبت‌شده ندارند. این موارد به معنی مصرف‌نشدن دارو نیستند. اگر می‌خواهی سوابق دقیق بمانند، وضعیت هر مورد را در برنامه ثبت کن؛ این سامانه درباره مصرف واقعی حدس نمی‌زند.`,
    });
  }

  if (skipped > 0) {
    insights.push({
      id: 'reported-skipped',
      severity: 'attention',
      title: 'موارد گزارش‌شده به‌عنوان مصرف‌نشده',
      description: `${skipped.toLocaleString('fa-IR')} نوبت با وضعیت «مصرف نشد» ثبت شده است. این فقط بازتاب گزارش توست و توصیه‌ای درباره جبران یا تغییر دوز نیست. برای تصمیم دارویی با پزشک یا داروساز تماس بگیر.`,
    });
  }

  if (uncertain > 0) {
    insights.push({
      id: 'reported-uncertain',
      severity: 'attention',
      title: 'گزارش‌های نامشخص',
      description: `${uncertain.toLocaleString('fa-IR')} نوبت با وضعیت نامشخص ثبت شده است. برنامه درباره مصرف واقعی نتیجه‌گیری نمی‌کند؛ برای هر تصمیم درباره دوز یا نوبت نامشخص از پزشک یا داروساز راهنمایی بگیر.`,
    });
  }

  const midpoint = (Date.parse(report.from) + Date.parse(report.to)) / 2;
  const firstPeriod = report.rows.filter((row) => Date.parse(row.scheduledFor) < midpoint);
  const secondPeriod = report.rows.filter((row) => Date.parse(row.scheduledFor) >= midpoint);
  const firstShare = reportedTakenShare(firstPeriod);
  const secondShare = reportedTakenShare(secondPeriod);

  if (firstShare !== null && secondShare !== null) {
    const difference = Math.round((secondShare - firstShare) * 100);
    if (Math.abs(difference) >= 15) {
      insights.push({
        id: 'reported-pattern',
        severity: 'info',
        title: 'تغییر در الگوی گزارش‌ها',
        description: `سهم نوبت‌هایی که در میان گزارش‌های ثبت‌شده «مصرف شد» علامت خورده‌اند، در نیمه دوم بازه ${Math.abs(difference).toLocaleString('fa-IR')} واحد درصد ${difference > 0 ? 'بیشتر' : 'کمتر'} از نیمه اول بوده است. این مقایسه توصیفی است و ممکن است از کامل نبودن ثبت‌ها تأثیر بگیرد؛ ارزیابی پزشکی محسوب نمی‌شود.`,
      });
    }
  }

  return insights;
}

import { describe, expect, it } from 'vitest';
import { buildHealthInsights } from './health-insights';
import type { DoseReport, DoseReportRow } from '../data/reports';

function row(id: string, day: number, status: DoseReportRow['status']): DoseReportRow {
  return {
    occurrenceId: id,
    medicationName: 'نمونه',
    scheduledFor: `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`,
    timezone: 'UTC',
    status,
    reportedAt: status === 'not_recorded' ? null : `2026-12-${String(day).padStart(2, '0')}T08:10:00.000Z`,
  };
}

function report(rows: DoseReportRow[]): DoseReport {
  const taken = rows.filter((item) => item.status === 'taken').length;
  const skipped = rows.filter((item) => item.status === 'skipped').length;
  const uncertain = rows.filter((item) => item.status === 'uncertain').length;
  const notRecorded = rows.filter((item) => item.status === 'not_recorded').length;
  return {
    from: '2026-12-01T00:00:00.000Z',
    to: '2026-12-31T00:00:00.000Z',
    rows,
    total: rows.length,
    taken,
    skipped,
    uncertain,
    notRecorded,
    reported: taken + skipped + uncertain,
  };
}

describe('safe health insights', () => {
  it('returns no insights when there are no scheduled occurrences', () => {
    expect(buildHealthInsights(report([]))).toEqual([]);
  });

  it('does not describe unrecorded occurrences as missed doses', () => {
    const insights = buildHealthInsights(report([row('a', 2, 'not_recorded')]));
    const unrecorded = insights.find((item) => item.id === 'unrecorded');
    expect(unrecorded?.description).toContain('به معنی مصرف‌نشدن دارو نیست');
  });

  it('labels skipped and uncertain entries as user reports and avoids dose advice', () => {
    const insights = buildHealthInsights(report([
      row('a', 2, 'skipped'),
      row('b', 3, 'uncertain'),
      row('c', 4, 'taken'),
    ]));
    expect(insights.find((item) => item.id === 'reported-skipped')?.description).toContain('بازتاب گزارش توست');
    expect(insights.find((item) => item.id === 'reported-uncertain')?.description).toContain('پزشک یا داروساز');
  });

  it('only reports a descriptive trend when both periods have enough observations', () => {
    const insights = buildHealthInsights(report([
      row('a', 2, 'skipped'),
      row('b', 4, 'skipped'),
      row('c', 6, 'taken'),
      row('d', 20, 'taken'),
      row('e', 22, 'taken'),
      row('f', 24, 'taken'),
    ]));
    expect(insights.find((item) => item.id === 'reported-pattern')?.description).toContain('توصیفی است');
  });

  it('does not calculate a trend from too few reports', () => {
    const insights = buildHealthInsights(report([
      row('a', 2, 'skipped'),
      row('b', 20, 'taken'),
      row('c', 22, 'taken'),
    ]));
    expect(insights.some((item) => item.id === 'reported-pattern')).toBe(false);
  });
});

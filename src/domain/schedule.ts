export interface DailyScheduleRule {
  local_time: string;
  days_of_week: number[];
}

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function parseDailyTimes(input: string): string[] {
  const values = input.split(',').map((value) => value.trim()).filter(Boolean);
  if (values.length === 0) return [];
  if (values.some((value) => !TIME_PATTERN.test(value))) {
    throw new Error('زمان‌بندی باید به شکل ساعت ۲۴ ساعته و جداشده با ویرگول باشد؛ مانند 08:00, 20:00.');
  }

  const unique = [...new Set(values)];
  if (unique.length !== values.length) {
    throw new Error('زمان تکراری در برنامه دارویی وجود دارد.');
  }

  return unique.sort();
}

export function toDailyScheduleRules(times: readonly string[]): DailyScheduleRule[] {
  if (times.some((time) => !TIME_PATTERN.test(time))) {
    throw new Error('A schedule rule contains an invalid local time.');
  }

  return times.map((local_time) => ({
    local_time,
    days_of_week: [0, 1, 2, 3, 4, 5, 6],
  }));
}

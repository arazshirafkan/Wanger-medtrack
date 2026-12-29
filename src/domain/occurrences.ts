export interface ScheduledOccurrence {
  scheduledFor: string;
}

export function getUpcomingOccurrences<T extends ScheduledOccurrence>(
  occurrences: readonly T[],
  now: number,
  limit = 3,
): T[] {
  if (!Number.isFinite(now) || !Number.isInteger(limit) || limit <= 0) return [];

  return occurrences
    .filter((occurrence) => {
      const scheduledAt = Date.parse(occurrence.scheduledFor);
      return Number.isFinite(scheduledAt) && scheduledAt >= now;
    })
    .slice()
    .sort((left, right) => Date.parse(left.scheduledFor) - Date.parse(right.scheduledFor))
    .slice(0, limit);
}

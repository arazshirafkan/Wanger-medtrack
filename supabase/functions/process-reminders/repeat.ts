export const REMINDER_REPEAT_INTERVAL_MS = 5 * 60_000;

/** Schedule the next alarm-like push five minutes after the later of its due time and delivery attempt. */
export function nextRepeatReminderAt(scheduledFor: string, now = Date.now()): string {
  const scheduledAt = Date.parse(scheduledFor);
  if (!Number.isFinite(scheduledAt) || !Number.isFinite(now)) {
    throw new Error("A valid scheduled time and current timestamp are required.");
  }
  return new Date(Math.max(scheduledAt, now) + REMINDER_REPEAT_INTERVAL_MS).toISOString();
}

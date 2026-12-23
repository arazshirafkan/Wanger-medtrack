import { nextRepeatReminderAt, REMINDER_REPEAT_INTERVAL_MS } from "./repeat.ts";

Deno.test("repeats five minutes after a delayed delivery attempt", () => {
  const now = Date.parse("2026-12-23T12:10:00.000Z");
  if (nextRepeatReminderAt("2026-12-23T12:00:00.000Z", now) !== "2026-12-23T12:15:00.000Z") {
    throw new Error("Delayed follow-up must be five minutes after the worker attempt.");
  }
});

Deno.test("uses a future scheduled time when the worker runs early", () => {
  const now = Date.parse("2026-12-23T12:00:00.000Z");
  if (nextRepeatReminderAt("2026-12-23T12:02:00.000Z", now) !== "2026-12-23T12:07:00.000Z") {
    throw new Error("Future scheduled time must be the repeat base.");
  }
});

Deno.test("uses a five-minute interval", () => {
  if (REMINDER_REPEAT_INTERVAL_MS !== 300_000) throw new Error("Repeat interval changed unexpectedly.");
});

Deno.test("rejects invalid timestamps", () => {
  let rejected = false;
  try { nextRepeatReminderAt("not-a-date", 0); } catch { rejected = true; }
  if (!rejected) throw new Error("Invalid timestamps must be rejected.");
});

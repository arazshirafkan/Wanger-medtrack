import { describe, expect, it } from "vitest";
import { nextRepeatReminderAt, REMINDER_REPEAT_INTERVAL_MS } from "./repeat";

describe("repeating web medication reminders", () => {
  it("schedules five minutes after a delayed delivery attempt", () => {
    const now = Date.parse("2026-12-23T12:10:00.000Z");
    expect(nextRepeatReminderAt("2026-12-23T12:00:00.000Z", now))
      .toBe("2026-12-23T12:15:00.000Z");
  });

  it("keeps a future due time as the base when the worker runs early", () => {
    const now = Date.parse("2026-12-23T12:00:00.000Z");
    expect(nextRepeatReminderAt("2026-12-23T12:02:00.000Z", now))
      .toBe("2026-12-23T12:07:00.000Z");
  });

  it("uses the documented five-minute interval", () => {
    expect(REMINDER_REPEAT_INTERVAL_MS).toBe(300_000);
  });

  it("rejects invalid timestamps instead of queuing malformed jobs", () => {
    expect(() => nextRepeatReminderAt("not-a-date", 0)).toThrow();
  });
});

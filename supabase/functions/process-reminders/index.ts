/* global Deno */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { isAllowedPushEndpoint } from "./policy.ts";
import { nextRepeatReminderAt, shouldScheduleReminderRepeat } from "./repeat.ts";

type ReminderJob = {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  scheduled_for: string;
  next_attempt_at: string;
  attempts: number;
};

type ReminderPreference = {
  enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function minutesOfDay(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

function localMinutes(timezone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

function isQuietNow(preferences: ReminderPreference, instant: Date): boolean {
  const start = preferences.quiet_hours_start;
  const end = preferences.quiet_hours_end;
  if (!start || !end) return false;
  const current = localMinutes(preferences.timezone || "UTC", instant);
  const quietStart = minutesOfDay(start);
  const quietEnd = minutesOfDay(end);
  if (quietStart === quietEnd) return true;
  return quietStart < quietEnd
    ? current >= quietStart && current < quietEnd
    : current >= quietStart || current < quietEnd;
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function recordAttempt(job: ReminderJob, outcome: "accepted" | "rejected" | "expired" | "error", providerCode: string) {
  const { error } = await db.from("notification_attempts").insert({
    job_id: job.id,
    user_id: job.user_id,
    outcome,
    provider_code: providerCode,
  });
  if (error) throw error;
}

async function retryOrFail(job: ReminderJob, attemptNumber: number, now: Date) {
  const backoffMinutes = Math.min(2 ** attemptNumber, 60);
  await db.from("notification_jobs").update({
    status: attemptNumber >= 5 ? "failed" : "pending",
    attempts: attemptNumber,
    processing_started_at: null,
    next_attempt_at: new Date(now.getTime() + backoffMinutes * 60_000).toISOString(),
  }).eq("id", job.id).eq("status", "processing");
}

async function retryRepeatQueue(job: ReminderJob, attemptNumber: number) {
  const backoffMinutes = Math.min(2 ** attemptNumber, 60);
  await db.from("notification_jobs").update({
    status: "pending",
    attempts: attemptNumber,
    processing_started_at: null,
    next_attempt_at: new Date(Date.now() + backoffMinutes * 60_000).toISOString(),
  }).eq("id", job.id).eq("status", "sent");
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return response({ error: "Method not allowed" }, 405);
  if (!supabaseUrl || !serviceRoleKey) {
    return response({ error: "Reminder delivery is not configured" }, 503);
  }

  const { data: workerConfig, error: configError } = await db.rpc("get_reminder_worker_config");
  const config = workerConfig as {
    worker_secret?: string | null;
    vapid_public_key?: string | null;
    vapid_private_key?: string | null;
    vapid_subject?: string | null;
  } | null;

  if (configError || !config?.worker_secret || !config.vapid_public_key || !config.vapid_private_key || !config.vapid_subject) {
    return response({ error: "Reminder worker secrets are not configured in Vault" }, 503);
  }
  if (request.headers.get("authorization") !== `Bearer ${config.worker_secret}`) {
    return response({ error: "Unauthorized" }, 401);
  }

  webpush.setVapidDetails(config.vapid_subject, config.vapid_public_key, config.vapid_private_key);

  const now = new Date();
  const staleBefore = new Date(now.getTime() - 30 * 60_000).toISOString();
  await db.from("notification_jobs").update({
    status: "failed",
    processing_started_at: null,
  }).eq("status", "processing").gte("attempts", 5).lt("processing_started_at", staleBefore);

  await db.from("notification_jobs").update({
    status: "pending",
    processing_started_at: null,
    next_attempt_at: now.toISOString(),
  }).eq("status", "processing").lt("attempts", 5).lt("processing_started_at", staleBefore);

  const { data: jobs, error: jobsError } = await db
    .from("notification_jobs")
    .select("id,user_id,occurrence_id,scheduled_for,next_attempt_at,attempts")
    .eq("status", "pending")
    .lte("scheduled_for", now.toISOString())
    .lte("next_attempt_at", now.toISOString())
    .lt("attempts", 5)
    .order("scheduled_for", { ascending: true })
    .limit(25);

  if (jobsError) return response({ error: "Could not load reminder queue" }, 500);

  let sent = 0;
  let deferred = 0;
  let failed = 0;
  let cancelled = 0;
  let skipped = 0;

  for (const job of (jobs ?? []) as ReminderJob[]) {
    const attemptNumber = job.attempts + 1;
    const { data: claim, error: claimError } = await db.from("notification_jobs")
      .update({ status: "processing", processing_started_at: now.toISOString(), attempts: attemptNumber })
      .eq("id", job.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claimError || !claim) {
      skipped += 1;
      continue;
    }

    if (job.occurrence_id) {
      const { data: reportedEvents, error: eventError } = await db.from("dose_events")
        .select("id")
        .eq("occurrence_id", job.occurrence_id)
        .limit(1);
      if (eventError) {
        await recordAttempt(job, "error", "dose_event_lookup_failed");
        await retryOrFail(job, attemptNumber, now);
        failed += 1;
        continue;
      }
      if (reportedEvents?.length) {
        await db.from("notification_jobs").update({
          status: "cancelled",
          processing_started_at: null,
        }).eq("id", job.id).eq("status", "processing");
        cancelled += 1;
        continue;
      }
    }

    const { data: preferences, error: preferenceError } = await db
      .from("reminder_preferences")
      .select("enabled,quiet_hours_start,quiet_hours_end,timezone")
      .eq("user_id", job.user_id)
      .maybeSingle();

    if (preferenceError) {
      await recordAttempt(job, "error", "preference_lookup_failed");
      await retryOrFail(job, attemptNumber, now);
      failed += 1;
      continue;
    }

    const settings: ReminderPreference = preferences ?? {
      enabled: false,
      quiet_hours_start: null,
      quiet_hours_end: null,
      timezone: "UTC",
    };

    if (!settings.enabled) {
      await db.from("notification_jobs").update({
        status: "cancelled",
        processing_started_at: null,
        attempts: attemptNumber,
      }).eq("id", job.id).eq("status", "processing");
      cancelled += 1;
      continue;
    }

    if (isQuietNow(settings, now)) {
      await db.from("notification_jobs").update({
        status: "pending",
        processing_started_at: null,
        attempts: attemptNumber - 1,
        next_attempt_at: new Date(now.getTime() + 15 * 60_000).toISOString(),
      }).eq("id", job.id).eq("status", "processing");
      deferred += 1;
      continue;
    }

    const { data: subscriptions, error: subscriptionError } = await db
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth_secret")
      .eq("user_id", job.user_id);

    if (subscriptionError) {
      await recordAttempt(job, "error", "subscription_lookup_failed");
      await retryOrFail(job, attemptNumber, now);
      failed += 1;
      continue;
    }

    if (!subscriptions?.length) {
      await recordAttempt(job, "rejected", "no_active_subscription");
      await db.from("notification_jobs").update({
        status: "cancelled",
        processing_started_at: null,
        attempts: attemptNumber,
      }).eq("id", job.id).eq("status", "processing");
      cancelled += 1;
      continue;
    }

    const validSubscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth_secret: string }> = [];
    for (const subscription of subscriptions) {
      if (isAllowedPushEndpoint(subscription.endpoint)) {
        validSubscriptions.push(subscription);
      } else {
        await recordAttempt(job, "error", "invalid_push_endpoint");
        await db.from("push_subscriptions").delete()
          .eq("id", subscription.id).eq("user_id", job.user_id);
      }
    }

    if (validSubscriptions.length === 0) {
      await db.from("notification_jobs").update({
        status: "cancelled",
        processing_started_at: null,
        attempts: attemptNumber,
      }).eq("id", job.id).eq("status", "processing");
      cancelled += 1;
      continue;
    }

    let accepted = false;
    for (const subscription of validSubscriptions) {
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
        }, JSON.stringify({
          title: "وقت دارو",
          body: "زمان نوبت دارو رسیده است. تا ثبت وضعیت این نوبت، هر ۵ دقیقه یادآوری تکرار می‌شود.",
          url: Deno.env.get("APP_BASE_URL") ?? "https://arazshirafkan.github.io/wanger-medtrack/",
          occurrence_id: job.occurrence_id,
          tag: "medtrack-" + (job.occurrence_id ?? job.id),
          timestamp: Date.parse(job.scheduled_for),
        }), { TTL: 300, urgency: "high" });

        accepted = true;
        await recordAttempt(job, "accepted", "web_push_accepted");
        // Refresh the subscription's retention clock only after the push
        // provider accepted delivery; stale subscriptions can then expire safely.
        const { error: seenError } = await db.from("push_subscriptions")
          .update({ last_seen_at: now.toISOString() })
          .eq("id", subscription.id)
          .eq("user_id", job.user_id);
        if (seenError) {
          await recordAttempt(job, "error", "subscription_last_seen_update_failed");
        }
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
        const expired = statusCode === 404 || statusCode === 410;
        await recordAttempt(job, expired ? "expired" : "error", expired ? "subscription_expired" : `web_push_${statusCode || "error"}`);
        if (expired) {
          await db.from("push_subscriptions").delete()
            .eq("id", subscription.id).eq("user_id", job.user_id);
        }
      }
    }

    if (accepted) {
      const { error: sentError } = await db.from("notification_jobs").update({
        status: "sent",
        attempts: attemptNumber,
        processing_started_at: null,
      }).eq("id", job.id).eq("status", "processing");
      if (sentError) {
        await retryOrFail(job, attemptNumber, now);
        failed += 1;
        continue;
      }
      sent += 1;

      // Web Push is a notification, not an OS-owned alarm. Keep one five-minute
      // follow-up queued until the user records any status for this occurrence.
      // The worker re-checks dose_events before every delivery, so completion
      // between this send and the next tick cancels the follow-up.
      if (job.occurrence_id) {
        const { data: latestEvents, error: latestEventError } = await db.from("dose_events")
          .select("id")
          .eq("occurrence_id", job.occurrence_id)
          .limit(1);

        if (latestEventError) {
          await recordAttempt(job, "error", "repeat_dose_event_lookup_failed");
          await retryRepeatQueue(job, attemptNumber);
          failed += 1;
        } else if (shouldScheduleReminderRepeat(Boolean(latestEvents?.length))) {
          const repeatAt = nextRepeatReminderAt(job.scheduled_for);
          const { error: repeatError } = await db.from("notification_jobs").upsert({
            user_id: job.user_id,
            occurrence_id: job.occurrence_id,
            scheduled_for: repeatAt,
            status: "pending",
            attempts: 0,
            next_attempt_at: repeatAt,
          }, {
            onConflict: "user_id,occurrence_id,scheduled_for",
            ignoreDuplicates: true,
          });

          if (repeatError) {
            await recordAttempt(job, "error", "repeat_reminder_enqueue_failed");
            // Retry this delivery path after backoff. The stable notification tag
            // coalesces a duplicate at the client if the original push was accepted.
            await retryRepeatQueue(job, attemptNumber);
            failed += 1;
          }
        }
      }
    } else {
      await retryOrFail(job, attemptNumber, now);
      failed += 1;
    }
  }

  return response({ processed: (jobs ?? []).length, sent, deferred, failed, cancelled, skipped });
});

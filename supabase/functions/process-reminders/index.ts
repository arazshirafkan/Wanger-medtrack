/* global Deno */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type ReminderJob = {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  scheduled_for: string;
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
const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "";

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

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return response({ error: "Method not allowed" }, 405);
  if (!serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return response({ error: "Reminder delivery is not configured" }, 503);
  }
  if (request.headers.get("authorization") !== `Bearer ${serviceRoleKey}`) {
    return response({ error: "Unauthorized" }, 401);
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const now = new Date();
  const { data: jobs, error: jobsError } = await db
    .from("notification_jobs")
    .select("id,user_id,occurrence_id,scheduled_for,attempts")
    .eq("status", "pending")
    .lte("scheduled_for", now.toISOString())
    .lt("attempts", 5)
    .order("scheduled_for", { ascending: true })
    .limit(100);

  if (jobsError) return response({ error: "Could not load reminder queue" }, 500);

  let sent = 0;
  let deferred = 0;
  let failed = 0;
  let cancelled = 0;

  for (const job of (jobs ?? []) as ReminderJob[]) {
    const { data: preferences } = await db
      .from("reminder_preferences")
      .select("enabled,quiet_hours_start,quiet_hours_end,timezone")
      .eq("user_id", job.user_id)
      .maybeSingle();

    const settings: ReminderPreference = preferences ?? {
      enabled: false,
      quiet_hours_start: null,
      quiet_hours_end: null,
      timezone: "UTC",
    };

    if (!settings.enabled) {
      await db.from("notification_jobs").update({ status: "cancelled" }).eq("id", job.id);
      cancelled += 1;
      continue;
    }

    if (job.occurrence_id) {
      const { data: existingEvent } = await db.from("dose_events")
        .select("id")
        .eq("user_id", job.user_id)
        .eq("occurrence_id", job.occurrence_id)
        .limit(1)
        .maybeSingle();
      if (existingEvent) {
        await db.from("notification_jobs").update({ status: "cancelled" }).eq("id", job.id);
        cancelled += 1;
        continue;
      }
    }

    if (isQuietNow(settings, now)) {
      const nextCheck = new Date(now.getTime() + 15 * 60 * 1000);
      await db.from("notification_jobs").update({ scheduled_for: nextCheck.toISOString() }).eq("id", job.id);
      deferred += 1;
      continue;
    }

    const { data: subscriptions, error: subscriptionError } = await db
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth_secret")
      .eq("user_id", job.user_id);

    if (subscriptionError || !subscriptions?.length) {
      const nextAttempts = job.attempts + 1;
      await db.from("notification_attempts").insert({
        job_id: job.id,
        user_id: job.user_id,
        outcome: "error",
        provider_code: subscriptionError ? "subscription_lookup_failed" : "no_active_subscription",
      });
      await db.from("notification_jobs").update({
        attempts: nextAttempts,
        status: "failed",
      }).eq("id", job.id);
      failed += 1;
      continue;
    }

    let accepted = false;
    const attemptRows = [];

    for (const subscription of subscriptions) {
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
        }, JSON.stringify({
          title: "یادآوری Wanger MedTrack",
          body: "زمان یک رویداد ثبت‌شده در برنامه سلامت توست.",
          url: "./",
          tag: "medtrack-" + (job.occurrence_id ?? job.id),
        }), { TTL: 300, urgency: "normal" });

        accepted = true;
        attemptRows.push({
          job_id: job.id,
          user_id: job.user_id,
          outcome: "accepted",
          provider_code: "web_push_accepted",
        });
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
        const expired = statusCode === 404 || statusCode === 410;
        attemptRows.push({
          job_id: job.id,
          user_id: job.user_id,
          outcome: expired ? "expired" : "error",
          provider_code: expired ? "subscription_expired" : `web_push_${statusCode || "error"}`,
        });
        if (expired) {
          await db.from("push_subscriptions").delete().eq("id", subscription.id).eq("user_id", job.user_id);
        }
      }
    }

    if (attemptRows.length) {
      await db.from("notification_attempts").insert(attemptRows);
    }

    if (accepted) {
      await db.from("notification_jobs").update({
        status: "sent",
        attempts: job.attempts + 1,
      }).eq("id", job.id);
      sent += 1;
    } else {
      const nextAttempts = job.attempts + 1;
      const backoffMinutes = Math.min(2 ** nextAttempts, 60);
      await db.from("notification_jobs").update({
        attempts: nextAttempts,
        status: nextAttempts >= 5 ? "failed" : "pending",
        scheduled_for: new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString(),
      }).eq("id", job.id);
      failed += 1;
    }
  }

  return response({ processed: (jobs ?? []).length, sent, deferred, failed, cancelled });
});

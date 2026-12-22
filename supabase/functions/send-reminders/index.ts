import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { isAllowedPushEndpoint } from "./policy.ts";

type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cronSecret = Deno.env.get("REMINDER_WORKER_SECRET")!;
const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY")!;
const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY")!;
const vapidSubject = Deno.env.get("VAPID_SUBJECT")!;

const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

function appBaseUrl(): string | undefined {
  return Deno.env.get("APP_BASE_URL");
}

function currentLocalMinute(timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

function parseClock(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function isQuietNow(now: number, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const from = parseClock(start);
  const until = parseClock(end);
  return from <= until ? now >= from && now < until : now >= from || now < until;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const now = new Date();
  const staleBefore = new Date(now.getTime() - 5 * 60_000).toISOString();
  await db.from("notification_jobs")
    .update({ status: "failed", processing_started_at: null })
    .eq("status", "processing")
    .lt("processing_started_at", staleBefore)
    .gte("attempts", 5);
  await db.from("notification_jobs")
    .update({ status: "pending", processing_started_at: null, next_attempt_at: now.toISOString() })
    .eq("status", "processing")
    .lt("processing_started_at", staleBefore)
    .lt("attempts", 5);

  const due = await db.from("notification_jobs")
    .select("id,user_id,occurrence_id,scheduled_for,attempts")
    .eq("status", "pending")
    .lte("scheduled_for", now.toISOString())
    .or(`next_attempt_at.is.null,next_attempt_at.lte.${now.toISOString()}`)
    .lt("attempts", 5)
    .order("scheduled_for", { ascending: true })
    .limit(20);

  if (due.error) return Response.json({ error: "Could not load due jobs" }, { status: 500 });

  let sent = 0;
  let deferred = 0;
  let failed = 0;
  let cancelled = 0;

  for (const job of due.data ?? []) {
    const claim = await db.from("notification_jobs")
       .update({ status: "processing", attempts: job.attempts + 1, processing_started_at: now.toISOString() })
      .eq("id", job.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claim.error || !claim.data) continue;

    const [prefsResult, subsResult] = await Promise.all([
      db.from("reminder_preferences")
        .select("enabled,quiet_hours_start,quiet_hours_end,timezone")
        .eq("user_id", job.user_id)
        .maybeSingle(),
      db.from("push_subscriptions")
        .select("id,endpoint,p256dh,auth_secret")
        .eq("user_id", job.user_id),
    ]);

    if (prefsResult.error || subsResult.error) {
      await db.from("notification_jobs").update({
        status: job.attempts + 1 >= 5 ? "failed" : "pending",
        next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** job.attempts) * 60_000).toISOString(),
        processing_started_at: null,
      }).eq("id", job.id).eq("status", "processing");
      failed++;
      continue;
    }

    const prefs = prefsResult.data;
    if (prefs?.enabled === false) {
      await db.from("notification_jobs").update({ status: "cancelled", next_attempt_at: null, processing_started_at: null }).eq("id", job.id).eq("status", "processing");
      cancelled++;
      continue;
    }

    const zone = prefs?.timezone || "UTC";
    if (isQuietNow(currentLocalMinute(zone), prefs?.quiet_hours_start ?? null, prefs?.quiet_hours_end ?? null)) {
      await db.from("notification_jobs").update({
        status: "pending",
        next_attempt_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        processing_started_at: null,
      }).eq("id", job.id).eq("status", "processing");
      deferred++;
      continue;
    }

    const subscriptions = (subsResult.data ?? []) as SubscriptionRow[];
    if (subscriptions.length === 0) {
      await db.from("notification_jobs").update({ status: "cancelled", next_attempt_at: null, processing_started_at: null }).eq("id", job.id).eq("status", "processing");
      cancelled++;
      continue;
    }

    let accepted = 0;
    let transientFailure = false;
    for (const subscription of subscriptions) {
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        await db.from("notification_attempts").insert({
          job_id: job.id,
          user_id: job.user_id,
          outcome: "error",
          provider_code: "invalid_push_endpoint",
        });
        await db.from("push_subscriptions").delete().eq("id", subscription.id);
        continue;
      }
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
        }, JSON.stringify({
          title: "یادآور Wanger MedTrack",
          body: "برای بررسی برنامه ثبت‌شده‌ات، برنامه را باز کن.",
          url: appBaseUrl(),
      tag: `medtrack-${job.occurrence_id ?? job.id}`,
          tag: `medtrack-${job.id}`,
        }));
        accepted++;
        await db.from("notification_attempts").insert({
          job_id: job.id,
          user_id: job.user_id,
          outcome: "accepted",
        });
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
        const expired = statusCode === 404 || statusCode === 410;
        transientFailure ||= !expired;
        await db.from("notification_attempts").insert({
          job_id: job.id,
          user_id: job.user_id,
          outcome: expired ? "expired" : "error",
          provider_code: statusCode ? String(statusCode) : "unknown",
        });
        if (expired) {
          await db.from("push_subscriptions").delete().eq("id", subscription.id);
        }
      }
    }

    if (accepted > 0) {
      await db.from("notification_jobs").update({ status: "sent", next_attempt_at: null, processing_started_at: null }).eq("id", job.id).eq("status", "processing");
      sent++;
    } else if (transientFailure && job.attempts + 1 < 5) {
      await db.from("notification_jobs").update({
        status: "pending",
        next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** job.attempts) * 60_000).toISOString(),
        processing_started_at: null,
      }).eq("id", job.id).eq("status", "processing");
      deferred++;
    } else {
      await db.from("notification_jobs").update({ status: "failed", next_attempt_at: null, processing_started_at: null }).eq("id", job.id).eq("status", "processing");
      failed++;
    }
  }

  return Response.json({ processed: (due.data ?? []).length, sent, deferred, failed, cancelled });
});

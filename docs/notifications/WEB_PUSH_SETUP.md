# Web Push and Reminder Worker Setup

This repository contains the client subscription flow and the server-side `process-reminders` Edge Function. Notifications are opt-in and intentionally contain no medication names or health details.

## Required configuration

### Browser build variables
- `VITE_VAPID_PUBLIC_KEY`: VAPID public key only.
- `VITE_SUPABASE_URL`: dedicated MedTrack Supabase URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: public publishable key.

Add these as GitHub repository variables for the Pages build. They are public browser configuration, not secrets.

### Supabase Edge Function secrets
Set these through Supabase Function Secrets, never in Git:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REMINDER_WORKER_SECRET` (a separate high-entropy secret, not the service-role key)
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (a mailto: contact or HTTPS origin)
- `APP_BASE_URL` (the exact deployed app URL, including its repository subpath)
- `REMINDER_WORKER_SECRET` (a separate high-entropy cron secret)

Generate a VAPID key pair with a trusted Web Push tooling installation. The public key may be used by the browser; the private key must remain server-side.

## Deploy and schedule

1. Apply all SQL migrations to the dedicated MedTrack project.
2. Deploy `supabase/functions/process-reminders/index.ts` as an Edge Function named `process-reminders` with JWT verification disabled and the separate worker-secret check enabled.
3. Set the five Edge Function secrets listed above.
4. Configure a trusted scheduler (Supabase Cron/pg_cron or an external scheduler) to POST to the function every minute.
5. The scheduler must send `Authorization: Bearer <REMINDER_WORKER_SECRET>`. Do not reuse the Supabase service-role key as the scheduler credential, and never put either secret in GitHub Pages variables or browser code.
6. Confirm the function returns counts for processed, sent, deferred, failed, and cancelled jobs.

## Delivery semantics and privacy

- The queue is generated from planned dose occurrences, not from evidence of ingestion.
- Delivery is best effort. A provider accepting a push request does not prove that the browser displayed or the person read it.
- Push content is generic and excludes medicine names, dose details, diagnoses, and other health information.
- Quiet hours are checked in the user's IANA timezone. While quiet, jobs are deferred in 15-minute increments; the scheduler should run at least every minute.
- Expired endpoints (HTTP 404/410) are removed. Transient errors use bounded retries and then become failed jobs.
- Disabling reminders removes the browser subscription and sets reminder preferences off.
- The worker uses a server-only service-role key, a separate scheduler secret, and the VAPID private key. Neither may enter a Vite `VITE_*` variable.

## Not yet live-verified

The dedicated MedTrack Supabase project is provisioned and active, but live push delivery is not yet activated. VAPID keys, the required Edge Function secrets, the deployed reminder worker, a recurring scheduler, and end-to-end browser/device delivery acceptance still need to be completed. Do not treat the presence of the subscription UI or worker source code as proof that reminders are being delivered.

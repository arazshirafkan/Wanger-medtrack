# Web Push and Reminder Worker Setup

This repository contains the client subscription flow and the server-side `process-reminders` Edge Function. Medication reminders are opt-in. The lock-screen notification intentionally omits medication names and health details; the signed-in app can show the relevant medication after the user opens the alert.

## Live infrastructure status

- The dedicated Supabase project has the `pg_cron` and `pg_net` extensions enabled.
- An active Cron job named `wanger-medtrack-reminder-worker` invokes the Edge Function every 30 seconds.
- The worker is deployed as Edge Function version 3 with gateway JWT verification disabled and its own Vault-backed bearer check.
- VAPID public/private keys, the worker bearer token, VAPID subject, and project URL are stored in Supabase Vault.
- `get_reminder_worker_config()` is executable only by `service_role`; its ACL was checked. The function returns secrets to the server-side worker only.
- A live scheduled invocation returned HTTP 200 with zero jobs processed, confirming the scheduler-to-function path. This does not yet prove delivery to a real browser/device.

## Browser configuration

- `VITE_VAPID_PUBLIC_KEY` is an optional public-key override. The production public VAPID key is already configured as a browser-safe fallback in `src/data/notifications.ts`.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` may be overridden for other deployments.
- Never put a VAPID private key, worker bearer token, or service-role key in browser code or GitHub Pages variables.

## Server and scheduling architecture

The Edge Function uses the built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` runtime values to call `get_reminder_worker_config()`. The function is in the exposed `public` schema but has execution revoked from `public`, `anon`, and `authenticated`; only `service_role` can execute it.

The encrypted Vault entries are named:
- `wanger_medtrack_project_url`
- `wanger_medtrack_worker_secret`
- `wanger_medtrack_vapid_public`
- `wanger_medtrack_vapid_private`
- `wanger_medtrack_vapid_subject`

The Cron job sends `Authorization: Bearer <worker-secret-from-Vault>` every 30 seconds. The Edge Function requires an exact match for the bearer token before processing jobs. Do not reuse the Supabase service-role key as the scheduler credential.

To rotate the worker token or VAPID keys, update the corresponding Vault entries and keep the client public key synchronized. Do not store secret values in migrations or repository files.

## Medication alarm interaction

Each due dose reminder is sent as a persistent notification with exactly two actions:
- **خوردم / الان می‌خورم** — records a user-reported `taken` event.
- **۵ دقیقه دیگر** — does not record a dose event; it queues a new reminder for five minutes later.

The snooze RPC validates the signed-in owner, confirms that no dose event already exists, checks that reminders and a push subscription are active, and makes repeated taps idempotent while a five-minute reminder is already queued. A normal notification-body tap opens an in-app response panel with the same two choices.

Browser and operating-system support varies. The implementation requests persistent interaction and vibration where supported, but Web Push cannot guarantee a full-screen native alarm, a custom alarm tone, bypassing Do Not Disturb, or that all two action buttons appear on every device. Device settings and browser capabilities control sound and action count. A successful provider response is not proof the alert was displayed or heard.

## Delivery semantics and privacy

- The queue is generated from planned dose occurrences, not from evidence of ingestion.
- Delivery is best effort. A provider accepting a push request does not prove that the browser displayed or the person read it.
- Push content is generic and excludes medicine names, dose details, diagnoses, and other health information. The occurrence identifier is an opaque internal ID used only to route the user's response.
- Quiet hours are checked in the user's IANA timezone. While quiet, jobs are deferred in 15-minute increments; the scheduler runs every 30 seconds.
- Expired endpoints (HTTP 404/410) are removed. Transient errors use bounded retries and then become failed jobs.
- Disabling reminders removes the browser subscription and sets reminder preferences off.
- The worker uses a server-only service-role key, a Vault-backed scheduler token, and the VAPID private key. None may enter a Vite `VITE_*` variable.

## Browser permission and owner acceptance

The settings screen reads the browser's current Notification permission (default, granted, or denied) and separately checks whether this device's PushSubscription is registered to the signed-in account. It refreshes both values when the page regains focus or becomes visible. A denied permission is never treated as a transient app error: the user must change the site permission in browser settings and reload.

The backend scheduler and worker path are active. The owner still needs to grant notification permission and enable reminders on a supported browser/device, then verify subscription, a real test alarm, both requested actions, the five-minute re-alert, and opt-out/revocation. Until that acceptance is complete, do not claim end-to-end delivery to the owner's device.

### Owner test checklist

1. Open the published app in a supported browser over HTTPS and sign in.
2. Open Settings → Notifications. Confirm the permission state is visible separately from server subscription state.
3. Select **فعال‌کردن روی این دستگاه** and accept the browser permission prompt.
4. Reload the page and return to Settings. Confirm permission is **مجاز** and this device's server subscription is **ثبت‌شده**.
5. Create or use a test medication schedule due soon. Confirm the generic notification appears on this device.
6. Test **خوردم / الان می‌خورم** and confirm exactly one user-reported taken event appears in the dose log.
7. Test **۵ دقیقه دیگر** and confirm no taken event is written and a new reminder is queued for five minutes later.
8. Test clicking the notification body when action buttons are unavailable; confirm the in-app response panel opens.
9. Disable Web Push on this device and confirm its server subscription is removed. Re-enable and confirm the same browser subscription can be registered again.
10. If permission is denied, verify the settings screen explains how to restore it through browser site settings; the app must not claim it can override the browser decision.

Browser vendors and operating systems can suppress action buttons, sound, vibration, or background delivery. Record the browser name/version, OS, and observed behavior during acceptance.

## Native iOS alarms

See [Native medication alarms](NATIVE_ALARMS.md). The native iOS app is a separate SwiftUI host with an AlarmKit bridge and WidgetKit extension. On iOS 26.1+, the system Stop control opens the app for explicit confirmation; the app then shows the two requested Persian choices. The lock-screen secondary action snoozes natively for five minutes. The native path removes only the server-side row for the subscription visible inside its own WKWebView after native alarms are scheduled successfully. The local PushManager subscription remains available for fallback; other registered devices are unaffected. Safari's separately installed PWA has a separate service-worker store; if the same user also enabled push there, that subscription must be disabled from Safari to avoid duplicate alerts.

The native app requires a signed physical-device build and an owner-supplied Supabase redirect allow-list entry before Google OAuth can be tested on-device. Xcode simulator CI does not prove physical alarm delivery.


## Repeating reminder behavior

For Web Push devices, a successfully delivered dose reminder queues exactly one follow-up five minutes later. The worker repeats this cycle while the dose occurrence has no recorded status. Before each delivery it checks `dose_events`; recording **taken**, **skipped**, or **uncertain** stops further reminders for that occurrence. Turning reminders off, entering quiet hours, or removing the device subscription also prevents delivery. The browser notification itself is still controlled by the operating system and is not a native full-screen alarm.

On supported iPhones running iOS 26.1+, the installed native app uses AlarmKit. Stopping an alarm without recording a dose automatically schedules a five-minute safety re-alert; the in-app **خوردم / الان می‌خورم** action records completion and the app reconciles/cancels the alarm. The native app and AlarmKit authorization are required for that system-level behavior.

# Operational Activation Phases 1–4 — Closure and Handoff Record

Updated: 2026-12-23

This document tracks the operational activation sequence agreed for Wanger MedTrack. It is separate from the product-development roadmap phases in `docs/ROADMAP.md`.

## Phase 1 — Accounts and access

**Status: completed for project provisioning and baseline access controls.**

Verified against the connected Supabase project:
- Project `wanger-medtrack` (`qjuqhticwgpmpcibtxam`) is active in `eu-central-1`.
- All 9 repository migrations are present in the live migration history.
- All 18 application tables in the `public` schema have RLS enabled.
- The `medical-documents` Storage bucket exists, is private, and limits uploads to 20 MiB and PDF/JPEG/PNG/WebP.
- The seven application SECURITY DEFINER RPCs reviewed for this phase have explicit `auth.uid()` checks and the observed ACL grants execution to `authenticated` and `service_role`, not `anon`. They remain in the broader security-audit backlog because the Supabase advisor flags authenticated execution.

**Scope limitation:** this is not a production-security certification. Remaining security findings, backup/restore validation, and two-user live RLS acceptance remain release gates. Do not enter real health information yet.

## Phase 2 — Publication and domain

**Status: closed for Pages configuration and automated deployment.**

- The repository owner confirmed GitHub Pages **Source = GitHub Actions**.
- Build, production-artifact checks, Pages artifact upload, and deploy jobs passed.
- The production build uses the `/wanger-medtrack/` base path and emits the manifest and favicon.
- The deployed app was opened and used by the owner for the live authentication acceptance test recorded in Phase 3 below.

## Phase 3 — Authentication

**Status: CLOSED — live production browser acceptance passed on 2026-12-23.**

Implementation and configuration:
- Supabase Auth with Google OAuth and PKCE is enabled.
- The callback handler manually exchanges the authorization code, handles errors, and avoids duplicate exchange under React StrictMode.
- The production redirect is the GitHub Pages app URL; local development uses the same local origin that created the PKCE verifier.
- The Google OAuth consent-screen Branding configuration was completed sufficiently for the owner to enable publishing; the owner confirmed that the Publish action was no longer disabled.

The owner completed and explicitly confirmed all four acceptance checks on the published site:
1. Google sign-in succeeds.
2. The signed-in session remains active after a full page refresh.
3. The visible **Sign out** action successfully signs the user out.
4. After another refresh, the user remains signed out and is not silently authenticated again.

The Sign out action was added to the responsive page header so it is available on mobile as well as desktop. Changes were committed in `bf973d7fc98bb24a8589abd3af83ac7809dc1e06` and `b4142b2e6ab87d79f6e0f31663ead998e906f316`.

**Closure decision:** the operational authentication phase is complete for the tested Google sign-in/session persistence/sign-out flow. This does not certify every OAuth edge case, account recovery, multi-account switching, or the full security of the application.

## Phase 4 — Notifications

**Status: IN PROGRESS — backend delivery infrastructure active; device acceptance remains.**

The product implements exactly two medication reminder actions:
- **خوردم / الان می‌خورم** records a user-reported `taken` event.
- **۵ دقیقه دیگر** does not mark the dose as taken; it creates a follow-up reminder five minutes later.

The service worker requests persistent notification interaction and vibration where supported. It offers exactly two action buttons; if the operating system hides them, tapping the notification opens an in-app response panel with the same two choices. Push content intentionally omits medicine names and health details from the lock screen.

Live backend activation completed:
- The secure `snooze_reminder` RPC is applied to the live database. It checks user ownership, prevents snoozing an already-reported dose, requires active reminder preferences and a push subscription, and is idempotent for repeated taps.
- Regression tests for five-minute timing, duplicate taps, already-reported doses, and cross-user access passed against the live database inside a rollback transaction.
- `pg_cron` and `pg_net` are enabled. The active `wanger-medtrack-reminder-worker` job runs every 30 seconds.
- VAPID keys, worker bearer token, project URL, and VAPID subject are stored encrypted in Supabase Vault.
- The `get_reminder_worker_config()` function is executable only by `service_role`; its ACL was checked.
- The `process-reminders` Edge Function is deployed as version 3 with gateway JWT verification disabled and its own Vault-backed bearer-token validation.
- A live Cron invocation reached the Edge Function and returned HTTP 200 with zero jobs processed. This verifies scheduler-to-worker connectivity, not delivery to a real device.

**Remaining owner acceptance:**
1. Open the published app in a supported browser/device and sign in.
2. In Settings, enable browser notifications and grant the operating-system permission.
3. Verify that the device subscription is stored.
4. Trigger a controlled test reminder and check that it appears.
5. Test **خوردم** and **الان می‌خورم**; each must mark the matching dose occurrence as reported.
6. Test **۵ دقیقه دیگر**; it must not mark the dose and must produce another alarm about five minutes later.
7. Disable reminders and verify no later alerts arrive.

Web Push cannot guarantee a native full-screen alarm, a custom alarm tone, bypassing Do Not Disturb, or three visible buttons on every platform. Device settings and browser support determine sound and action display. A provider acceptance response is not proof the person saw or heard the alert.

## Current release gates

- Live two-user RLS and Storage acceptance.
- Backup/restore drill.
- Broader security and privacy review.
- End-to-end reminder delivery and failure/retry testing on real devices.
- AI provider configuration and safety/privacy review.
- Export/deletion acceptance and accessibility review.

The application remains unsuitable for real health data until the applicable production-readiness gates are completed.

## Evidence

- Sign-out UI implementation: https://github.com/arazshirafkan/wanger-medtrack/commit/b4142b2e6ab87d79f6e0f31663ead998e906f316
- Latest reminder snooze migration: `20261223112028_reminder_snooze_and_alarm_actions`
- Vault-backed worker/scheduler migration: `20261223112426_vault_backed_reminder_worker_schedule`
- `process-reminders` Edge Function version: 3 (active)
- Cron job: `wanger-medtrack-reminder-worker` (`* * * * *`)
- Supabase project: `qjuqhticwgpmpcibtxam`


Native iOS AlarmKit implementation is tracked separately in [NATIVE_ALARMS.md](../notifications/NATIVE_ALARMS.md). The native source scaffold is not yet a signed or device-tested app, and its actions still require Supabase reconciliation.

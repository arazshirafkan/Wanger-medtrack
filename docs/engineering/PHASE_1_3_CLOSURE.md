# Operational Activation Phases 1–4 — Closure and Handoff Record

Updated: 2026-12-23

This document tracks the operational activation sequence agreed for Wanger MedTrack. It is separate from the product-development roadmap phases in `docs/ROADMAP.md`.

## Phase 1 — Accounts and access

**Status: completed for project provisioning and baseline access controls.**

Verified against the connected Supabase project:
- Project `wanger-medtrack` (`qjuqhticwgpmpcibtxam`) is active in `eu-central-1`.
- All 14 repository migrations are present in the live migration history.
- All 19 application tables in the `public` schema have RLS enabled.
- The `medical-documents` Storage bucket exists, is private, and limits uploads to 20 MiB and PDF/JPEG/PNG/WebP.
- The seven application SECURITY DEFINER RPCs reviewed for baseline provisioning have explicit `auth.uid()` checks. The native action RPCs `record_native_alarm_snooze` and `record_native_alarm_taken` are also SECURITY DEFINER, have explicit owner checks, and were verified to deny `anon` while granting `authenticated` execution. They remain in the broader security-audit backlog because the Supabase advisor flags authenticated execution.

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

**Status: CLOSED for the Web Push/PWA notification scope. Native AlarmKit delivery is tracked separately as deferred native iOS work.**

The web and native reminder paths both preserve exactly two user choices:
- **خوردم / الان می‌خورم** explicitly records a user-reported taken event.
- **۵ دقیقه دیگر** schedules another reminder five minutes later without marking the dose as taken.

### Web Push
- The service worker displays exactly two action buttons where supported.
- If the operating system hides the buttons, tapping the notification opens the in-app response panel with the same two choices.
- Push content omits medication names and health details from the lock screen.
- The owner confirmed that Web Push notifications arrive on iPhone Safari/PWA. This is a browser notification, not an AlarmKit full-screen alarm.
- If the user does not press an action, dismisses the notification, or opens it without recording a dose status, the server queues one follow-up five minutes after the accepted delivery. The worker checks for a recorded dose event before every repeat.
- Recording **taken**, **skipped**, or **uncertain** stops the repeat chain. The explicit five-minute snooze reuses an already queued follow-up when one exists, avoiding a second reminder for the same occurrence.
- Deterministic Deno tests cover ignored notifications, the five-minute interval, delayed worker execution, invalid timestamps, and stopping after a recorded status.

### Native iOS AlarmKit
- A standalone SwiftUI + WKWebView iOS app and WidgetKit Live Activity extension are implemented under `native/ios`.
- AlarmKit schedules active dose occurrences in a rolling 30-day window on iOS 26.1+.
- The system-owned Stop label cannot be customized. It opens MedTrack's in-app response panel and does not itself record a dose.
- The response panel offers the two exact Persian choices. The taken choice calls `record_native_alarm_taken`; the snooze choice replaces the safety re-alert with a new native alarm five minutes later and calls `record_native_alarm_snooze`.
- The AlarmKit secondary **۵ دقیقه دیگر** action repeats in five minutes; WidgetKit renders the countdown/paused state.
- If the system alarm is stopped but no response is selected, a safety re-alert is scheduled five minutes later.
- Supabase access/refresh tokens are stored in Keychain. App Intents refresh sessions and queue actions locally if offline; the app retries on foreground and network recovery.
- Native alarm IDs are reconciled against dose completion, medication status, and schedule-version validity.
- The current device's Web Push subscription is removed only after native scheduling succeeds. If scheduling or AlarmKit permission fails, the existing Web Push subscription remains active as the fallback.

### Live backend activation
- Four native-alarm migrations are applied to the live database: `native_alarm_actions`, `guard_native_alarm_schedule`, `native_alarm_taken_action`, and `record_dose_event_conflict_compat`.
- Live migration history contains 14 migrations; all 19 public application tables have RLS enabled.
- Live ACL verification confirmed `record_native_alarm_snooze` and `record_native_alarm_taken` are SECURITY DEFINER, deny `anon`, and allow `authenticated`.
- Regression tests cover snooze timing/idempotency, completed-dose rejection, archived schedule rejection, cross-user access, and taken-action idempotency.

### Deferred native iOS acceptance (not a blocker for closing Web Push Phase 4)
1. Add `wanger-medtrack://auth-callback` to Supabase Authentication → URL Configuration → Redirect URLs. Google's authorized redirect URI remains unchanged.
2. Build and sign the native iOS app with the owner's Apple Developer Team.
3. Test on a physical iPhone running iOS 26.1+: lock-screen AlarmKit presentation, Stop-to-app prompt, both Persian choices, repeated five-minute snooze, Silent/Focus, force-quit, reboot, token refresh, offline retry, schedule edits, timezone changes, and permission revocation.
4. Verify the 30-day scheduling window is replenished when the app is opened.
5. Keep Web Push as fallback on devices that do not use the native app.

The Web Push/PWA Phase 4 is closed. Native AlarmKit is explicitly deferred and must not be described as tested or available through Safari/PWA.

The Web Push/PWA notification phase is closed to its defined scope. Native iOS simulator compilation, signing, and physical-device AlarmKit acceptance remain separate deferred release gates. A syntax check is not a substitute for an Xcode build, and a simulator build is not proof of real-device alarm delivery.

## Current release gates

- Live two-user RLS and Storage acceptance.
- Backup/restore drill.
- Broader security and privacy review.
- A manual five-minute wait-and-ignore check on iPhone Safari/PWA remains useful confirmation of the already-tested server repeat chain.
- Native iOS AlarmKit signed-build and physical-device acceptance remain deferred release gates.
- AI provider configuration and safety/privacy review.
- Export/deletion acceptance and accessibility review.

The application remains unsuitable for real health data until the applicable production-readiness gates are completed.

## Evidence

- Sign-out UI implementation: https://github.com/arazshirafkan/wanger-medtrack/commit/b4142b2e6ab87d79f6e0f31663ead998e906f316
- Latest reminder snooze migration: `20261223112028_reminder_snooze_and_alarm_actions`
- Vault-backed worker/scheduler migration: `20261223112426_vault_backed_reminder_worker_schedule`
- `process-reminders` Edge Function version: 6 (active)
- Cron job: `wanger-medtrack-reminder-worker` (every 30 seconds)
- Supabase project: `qjuqhticwgpmpcibtxam`


Native iOS AlarmKit implementation is tracked separately in [NATIVE_ALARMS.md](../notifications/NATIVE_ALARMS.md). The native iOS app source and action reconciliation are implemented; Xcode simulator build, signing, custom-scheme OAuth configuration, and physical-device acceptance remain open.

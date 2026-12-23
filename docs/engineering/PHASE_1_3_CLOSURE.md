# Operational Activation Phases 1–4 — Closure and Handoff Record

Updated: 2026-12-23

This document tracks the operational activation sequence agreed for Wanger MedTrack. It is separate from the product-development roadmap phases in `docs/ROADMAP.md`.

## Phase 1 — Accounts and access

**Status: completed for project provisioning and baseline access controls.**

Verified against the connected Supabase project:
- Project `wanger-medtrack` (`qjuqhticwgpmpcibtxam`) is active in `eu-central-1`.
- All 7 repository migrations are present in the live migration history.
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

**Status: IN PROGRESS — medication alarm interaction and secure snooze backend implemented; live delivery activation remains.**

The repository now contains the Web Push subscription UI, reminder queue schema/trigger, a live `snooze_reminder` RPC, actionable service-worker notifications, a five-minute follow-up queue, and app-side handling for alarm actions. The three intended choices are «خوردم», «الان می‌خورم», and «۵ دقیقه دیگر». The first two record a user-reported taken event with distinct audit notes; snooze does not mark the dose as taken.

The live database migration for snooze was applied and the RPC ACL was checked. To activate delivery, the project still needs:
- VAPID public/private key pair and server-side secrets (the connected tools do not expose secret-management controls).
- The public VAPID key in the GitHub Pages build configuration.
- Required Edge Function secrets and deployment verification.
- A trusted recurring scheduler using the separate `REMINDER_WORKER_SECRET`.
- Owner acceptance on a supported browser/device: grant permission, subscribe, verify stored subscription, receive a test reminder, exercise all three actions, verify the five-minute re-alert, and verify opt-out/revocation.

Web Push cannot guarantee a native full-screen alarm, custom sound, bypassing Do Not Disturb, or three visible buttons on every platform. The in-app response panel is the fallback when the operating system hides notification actions.

Do not place VAPID private keys, service-role keys, or scheduler secrets in browser variables or Git. Notifications must remain opt-in and must not expose medication names or health details.

## Current release gates

- Live two-user RLS and Storage acceptance.
- Backup/restore drill.
- Broader security and privacy review.
- Live reminder delivery and failure/retry testing.
- AI provider configuration and safety/privacy review.
- Export/deletion acceptance and accessibility review.

The application remains unsuitable for real health data until the applicable production-readiness gates are completed.

## Evidence

- Latest CI: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51317410187
- Latest database security tests: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51317410199
- Latest Pages deployment: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51317410263
- Sign-out UI implementation commit: https://github.com/arazshirafkan/wanger-medtrack/commit/b4142b2e6ab87d79f6e0f31663ead998e906f316
- Supabase project: `qjuqhticwgpmpcibtxam`

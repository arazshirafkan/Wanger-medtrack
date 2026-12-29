# Production Readiness Runbook

## Provisioned infrastructure
- Dedicated Supabase project: `wanger-medtrack` (`qjuqhticwgpmpcibtxam`), active in `eu-central-1`.
- Nine committed database migrations are applied.
- All 18 application tables in `public` have RLS enabled.
- Private `medical-documents` Storage bucket is provisioned with a 20 MiB limit and PDF/JPEG/PNG/WebP allowlist.
- Google OAuth provider is enabled.
- GitHub Pages is owner-confirmed to use GitHub Actions; the latest deployment passed.
- Google sign-in, session persistence after refresh, sign-out, and remaining signed out after refresh were confirmed by the owner on the published site on 2026-12-23.
- The reminder worker is active as Edge Function version 3. Supabase Cron invokes it every 30 seconds through `pg_net`.
- Worker bearer token and VAPID private/public keys are stored in Supabase Vault. The configuration RPC is restricted to `service_role`.
- A live Cron-to-Edge-Function request returned HTTP 200.
- See [Operational Phase 1–4 Record](PHASE_1_3_CLOSURE.md) for phase evidence and notification device acceptance.

## Remaining account-level configuration
- Confirm Google OAuth consent-screen publishing status remains **In production** and keep branding/contact details current.
- Verify Supabase Auth URL Configuration contains the production Site URL and exact production redirect allowlist; keep localhost only for local development.
- The production VAPID public key is already available in the frontend source as a browser-safe fallback. `VITE_VAPID_PUBLIC_KEY` remains an optional override for rotation.
- Keep the VAPID private key and worker token only in Vault. Do not copy them into GitHub variables, browser code, or repository files.
- Keep the Supabase service-role key server-side. The Edge Function uses the platform-provided `SUPABASE_SERVICE_ROLE_KEY` runtime variable to read the restricted Vault configuration RPC.
- Do not disable the `wanger-medtrack-reminder-worker` Cron job; it is required for due reminders and five-minute snoozes.

## Backup and recovery
Follow [Encrypted Off-site Backup and Restore](../operations/BACKUP_AND_RESTORE.md). The scheduled workflow is configured for the private Cloudflare R2 bucket and bucket-scoped GitHub Actions credentials. It remains disabled (`BACKUP_ENABLED=false`) until CI passes, an encrypted upload is verified, retention and SSL settings are reviewed, and a staging-only restore drill succeeds. This workflow authenticates to R2 with bucket-scoped S3 credentials, not AWS OIDC.

## Notification acceptance
1. Sign in to the published app on a supported browser/device.
2. In Settings, enable browser notifications and grant the operating-system permission.
3. Verify the push subscription is stored for the authenticated user and cannot be read by another user.
4. Trigger a controlled test reminder and verify it appears while the app is in the background.
5. Test the **خوردم** and **الان می‌خورم** actions; each should mark the corresponding dose occurrence as user-reported taken.
6. Test **۵ دقیقه دیگر**; it must not record a dose event and should create another alarm about five minutes later.
7. Test quiet-hours deferral, transient retries, expired endpoint cleanup, and opt-out/revocation.
8. Remember that Web Push cannot guarantee full-screen native alarms, custom tones, bypassing Do Not Disturb, or the same action-button count across platforms.

## Pre-launch validation
1. Run user A/user B isolation checks against the live database.
2. Verify private storage paths, signed URL expiry, deletion, and caregiver document scope.
3. Verify schedule revision, DST boundaries, duplicate occurrence prevention, append-only dose events, and corrections.
4. Verify push opt-in/out, quiet hours, retries, expired endpoints, and generic notification payloads.
5. Verify AI consent, prohibited request blocking, no automatic record retrieval, rate limiting, and provider error handling.
6. Verify export completeness and account deletion, including recursive private-file cleanup.
7. Complete backup/restore drill, monitoring, incident response, and data retention review.
8. Complete independent security, accessibility, and privacy/legal reviews.

## Release gate
Do not invite users to enter real health information until the live two-user RLS and Storage acceptance tests pass, end-to-end notification delivery is verified on real devices, backup/restore is tested, and the production privacy/legal review is complete.

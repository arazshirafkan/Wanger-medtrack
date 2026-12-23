# Production Readiness Runbook

## Provisioned infrastructure
- Dedicated Supabase project: `wanger-medtrack` (`qjuqhticwgpmpcibtxam`), active in `eu-central-1`.
- Seven committed database migrations are applied.
- All 18 application tables in `public` have RLS enabled.
- Private `medical-documents` Storage bucket is provisioned with a 20 MiB limit and PDF/JPEG/PNG/WebP allowlist.
- Google OAuth provider is enabled.
- GitHub Pages is owner-confirmed to use GitHub Actions; the latest deployment passed.
- Google sign-in, session persistence after refresh, sign-out, and remaining signed out after refresh were all confirmed by the owner on the published site on 2026-12-23.
- See [Operational Phase 1–4 Record](PHASE_1_3_CLOSURE.md) for phase evidence and notification handoff.

## Remaining account-level configuration
- Confirm Google OAuth consent-screen publishing status remains **In production** and keep branding/contact details current.
- Verify Supabase Auth URL Configuration contains the production Site URL and exact production redirect allowlist; keep localhost only for local development.
- Add GitHub repository variable `VITE_VAPID_PUBLIC_KEY` for the Pages build. The VAPID public key is browser-visible; its private counterpart is server-only.
- Set Supabase Edge Function secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `REMINDER_WORKER_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `APP_ORIGIN`, and `APP_BASE_URL`.
- Deploy `process-reminders` with gateway JWT verification disabled only because it validates the separate `REMINDER_WORKER_SECRET` itself.
- Configure a trusted scheduler to invoke `process-reminders` every minute with `Authorization: Bearer <REMINDER_WORKER_SECRET>`. Do not reuse the Supabase service-role key as the scheduler credential.

## Notification acceptance
1. Generate a VAPID key pair using a trusted Web Push tool.
2. Store the private key and worker secret only in Supabase Edge Function secrets.
3. Add the public VAPID key to the GitHub Pages build environment and redeploy.
4. Deploy the reminder worker and configure the recurring scheduler.
5. On a supported browser/device, grant notification permission and subscribe.
6. Verify the subscription is stored for the authenticated user and cannot be read by another user.
7. Trigger a controlled test reminder and verify delivery, retry behavior, quiet-hours deferral, and expired-endpoint cleanup.
8. Disable reminders and verify subscription removal and that no further reminders are sent.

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
Do not invite users to enter real health information until the live two-user RLS and Storage acceptance tests pass, notification delivery is verified, backup/restore is tested, and the production privacy/legal review is complete.

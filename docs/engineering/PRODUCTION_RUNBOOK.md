# Production Readiness Runbook

## Provisioned infrastructure
- Dedicated Supabase project: `wanger-medtrack` (`qjuqhticwgpmpcibtxam`), active in `eu-central-1`.
- Seven committed database migrations are applied.
- All 18 application tables in `public` have RLS enabled.
- Private `medical-documents` Storage bucket is provisioned with a 20 MiB limit and PDF/JPEG/PNG/WebP allowlist.
- Google OAuth provider is enabled; Google identity records exist in the live Auth database.
- GitHub Pages is owner-confirmed to use GitHub Actions; latest deployment passed.
- See [Operational Phase 1–3 Closure Record](PHASE_1_3_CLOSURE.md) for remaining OAuth and browser acceptance checks.

## Remaining account-level configuration
- Confirm Google OAuth consent-screen publishing status is **In production**. The last recorded state was **Testing**, which restricts sign-in to configured test users.
- Verify Supabase Auth URL Configuration: production Site URL and exact production redirect allowlist; keep localhost only for local development.
- Confirm GitHub repository variables for `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_VAPID_PUBLIC_KEY`. The app currently has safe public Supabase URL/key fallbacks; VAPID public key is still needed for push.
- Set Supabase Edge Function secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `REMINDER_WORKER_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `APP_ORIGIN`, `APP_BASE_URL`.
- Deploy `ai-assistant` and `delete-account` with JWT verification enabled. Deploy `process-reminders` with gateway JWT verification disabled because it validates a separate `REMINDER_WORKER_SECRET` itself.
- Configure a trusted scheduler to invoke `process-reminders` every minute with `Authorization: Bearer <REMINDER_WORKER_SECRET>`. Do not reuse the Supabase service-role key as the scheduler credential.

## Pre-launch validation
1. Test Google sign-in, sign-out, session refresh, and redirect handling on the actual Pages origin.
2. Run user A/user B isolation checks against the live database.
3. Verify private storage paths, signed URL expiry, deletion, and caregiver document scope.
4. Verify schedule revision, DST boundaries, duplicate occurrence prevention, append-only dose events, and corrections.
5. Verify push opt-in/out, quiet hours, retries, expired endpoints, and generic notification payloads.
6. Verify AI consent, prohibited request blocking, no automatic record retrieval, rate limiting, and provider error handling.
7. Verify export completeness and account deletion, including recursive private-file cleanup.
8. Complete backup/restore drill, monitoring, incident response, and data retention review.
9. Complete independent security, accessibility, and privacy/legal reviews.

## Release gate
Do not invite users to enter real health information until the live two-user RLS and Storage acceptance tests pass, Google OAuth is public and verified in a browser, backup/restore is tested, and the production privacy/legal review is complete.

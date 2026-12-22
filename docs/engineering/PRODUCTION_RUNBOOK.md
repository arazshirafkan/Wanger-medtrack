# Production Readiness Runbook

## Required account-level configuration
- Dedicated Supabase project in an organization explicitly selected by the account owner.
- Confirm current recurring project cost before provisioning.
- Apply all migrations in order and run the live RLS acceptance suite with two independent users.
- Configure Google OAuth client ID/secret in Google Cloud and Supabase Auth; exact redirect allowlist only.
- The Pages workflow requests enablement through `configure-pages`. GitHub may deny site creation to the workflow token with `Resource not accessible by integration`. If that happens, an owner must open [Repository Settings → Pages](https://github.com/arazshirafkan/wanger-medtrack/settings/pages), set **Build and deployment → Source** to **GitHub Actions**, and save. Then rerun the failed **Deploy GitHub Pages** workflow and verify the HTTPS URL.
- Set repository variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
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
Do not invite users to enter real health information until the dedicated Supabase project is live, migrations are applied, OAuth and RLS are verified, private Storage is verified, backup/restore is tested, and the production privacy/legal review is complete.

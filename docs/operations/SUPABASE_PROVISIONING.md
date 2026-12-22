# Supabase Provisioning and Operations

## Dedicated project

Create a separate Supabase project for Wanger MedTrack. Do not reuse another Wanger product's database. Confirm organization, region, backup/retention options, and any recurring cost before provisioning.

## GitHub deployment secrets

Add these repository or production-environment secrets:
- `SUPABASE_ACCESS_TOKEN`: Supabase personal access token used by the CLI.
- `SUPABASE_PROJECT_ID`: project reference for the dedicated MedTrack project.
- `SUPABASE_DB_PASSWORD`: database password.

Then run the **Deploy Supabase Backend** workflow manually. Review the migration list before applying it to production. Never put these values in Vite variables or source files.

## Supabase Edge Function secrets

Configure these in Supabase Dashboard → Edge Functions → Secrets:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REMINDER_WORKER_SECRET`: a long random secret used only by the reminder scheduler.
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`: a mailto or HTTPS contact URI.
- `APP_BASE_URL`: exact deployed app URL, including `/wanger-medtrack/`.
- `APP_ORIGIN`: exact browser origin, without a path.
- `AI_BASE_URL`: trusted OpenAI-compatible provider base URL.
- `AI_API_KEY`: provider key, server-side only.
- `AI_MODEL`: model identifier configured by the operator.
- `AI_PROVIDER`: non-secret provider label for audit metadata.

The service-role key and VAPID private key must remain server-side.

## Google OAuth

Follow [Google OAuth setup](GOOGLE_OAUTH_SETUP.md). Configure the Google provider in the dedicated Supabase project and add the exact GitHub Pages callback and site URLs. The Google client secret stays in Supabase.

## Web Push

Generate a VAPID key pair using a trusted Web Push tool or `web-push generate-vapid-keys`. Set the public key as the GitHub Actions repository variable `VITE_VAPID_PUBLIC_KEY` and both keys in Supabase Edge Function secrets.

Use Supabase Cron or another trusted scheduler to POST to:
`https://<PROJECT_REF>.supabase.co/functions/v1/send-reminders`

Send the header `Authorization: Bearer <REMINDER_WORKER_SECRET>` and JSON body `{}`. Run once per minute. Do not put the worker secret in GitHub Pages or browser code.

The worker sends generic reminders only. A provider acceptance is recorded as `sent`; it does not prove that the browser displayed or the user saw the notification.

## GitHub Pages

Set repository Settings → Pages → Build and deployment → Source to **GitHub Actions**. Add the public repository variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_VAPID_PUBLIC_KEY`

These values are browser-visible. Their safety depends on strict RLS and least-privilege database grants.

## Production gate

Before enabling real health-data entry:
1. Apply migrations to the dedicated project.
2. Run `supabase/tests/rls_isolation.sql` against a disposable test database and expand it for every table.
3. Verify two-user isolation and append-only event behavior.
4. Configure OAuth and verify sign-in, callback, sign-out, and account deletion.
5. Verify private document upload, signed URL expiry, and deletion.
6. Verify reminder generation, quiet hours, retries, expired subscriptions, and timezone/DST behavior.
7. Confirm backup and restore, privacy notice, retention policy, and legal review.

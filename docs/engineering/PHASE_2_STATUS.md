# Phase 2 — Identity and Security Foundation

## Implemented and provisioned
- Dedicated Supabase project `wanger-medtrack` (`qjuqhticwgpmpcibtxam`) is active and healthy in `eu-central-1`.
- All 7 committed SQL migrations are applied to the live project.
- All 18 application tables in the `public` schema have RLS enabled.
- Private `medical-documents` Storage bucket is provisioned with a 20 MiB limit and PDF/JPEG/PNG/WebP allowlist.
- Supabase browser SDK uses a publishable key, PKCE, automatic token refresh, and persisted browser sessions.
- Google OAuth provider is enabled; the live Auth database contains Google identity records.
- No service-role key or provider secret is present in browser code.
- Signed-in persistence adapters exist for medication, appointment, and measurement records.

## Validation state
- Frontend CI and the synthetic PostgreSQL security suite pass on the current main baseline.
- Live project migration history contains all 7 expected migrations.
- Live table inventory confirms RLS is enabled on all 18 application tables.
- Live Storage inventory confirms the medical-document bucket is private.
- Live Auth aggregation confirms Google identities exist; no email addresses or identity tokens were read for this check.

## Remaining acceptance checks
1. Run cross-tenant read/write acceptance with two independently controlled users against the live project.
2. Verify private Storage access and signed-URL expiry against the live project.
3. Complete the broader Supabase security audit. The current advisor reports 7 authenticated-callable SECURITY DEFINER functions and leaked-password protection disabled. The seven RPCs were inspected: each checks `auth.uid()`, and observed ACLs grant execution to `authenticated` and `service_role`, not `anon`; retain them only while their intended RPC behavior and tests remain valid.
4. Complete backup/restore validation before any real health data is entered.

## Security acceptance
1. Anonymous users cannot access user data.
2. User A cannot read or write User B's rows.
3. Composite ownership keys prevent cross-owner medication and schedule references.
4. Dose event history is append-only for browser clients.
5. Notification queues are server-owned and read-only to browser clients.
6. Private storage objects are scoped to the authenticated user's UUID folder.

The synthetic PostgreSQL suite passing is not a substitute for live two-user acceptance. Do not enter real health information until all production release gates pass.

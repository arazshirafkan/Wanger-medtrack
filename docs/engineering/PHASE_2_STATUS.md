# Phase 2 — Identity and Security Foundation

## Implemented
- Supabase browser SDK with PKCE and sessionStorage-backed session handling.
- Google OAuth sign-in screen and signed-out application gate.
- Owner-scoped initial PostgreSQL model and RLS policies for all user data tables.
- Private medical-document Storage bucket with per-user folder policies and a 20 MB limit.
- No service-role key or provider secret in browser code.
- Signed-in persistence adapters for medication, appointment, and measurement records.

## Validation state
- Frontend CI has passed on the merged baseline.
- All database migrations and the synthetic RLS/security suite pass in a dedicated PostgreSQL 16 CI workflow using a minimal Supabase-compatible auth/storage bootstrap.
- The connected account currently has only unrelated Wanger Couples projects. No dedicated MedTrack Supabase project has been provisioned.
- Google OAuth credentials and redirect allowlists have not been configured.
- The SQL migrations have not yet been applied to a live MedTrack project.
- GitHub Pages settings and a successful deployment URL remain unverified.

## Security acceptance
1. Anonymous users cannot access user data.
2. User A cannot read or write User B's rows.
3. Composite ownership keys prevent cross-owner medication and schedule references.
4. Dose event history is append-only for browser clients.
5. Notification queues are server-owned and read-only to browser clients.
6. Private storage objects are scoped to the authenticated user's UUID folder.

## Provisioning dependency
A dedicated Supabase project must be created in the user's selected organization after its exact recurring cost is disclosed and approved. Do not reuse Wanger Couples projects. Google OAuth credentials must be entered by the account owner in Supabase and Google Cloud; never commit them to GitHub.

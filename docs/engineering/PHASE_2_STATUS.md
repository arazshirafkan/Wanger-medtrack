# Phase 2 — Identity and Security Foundation

## Implemented in this branch
- Initial PostgreSQL health-data model for profiles, preferences, medications, schedule versions, dose occurrences/events, reminders, notifications, appointments, measurements, document metadata, access grants, and audit records.
- RLS enabled for every exposed application table with owner-scoped policies based on `auth.uid()`.
- Composite foreign keys prevent cross-owner medication and schedule references.
- Dose event history is append-only for browser clients.
- Private medical-document Storage bucket with per-user folder policies and a 20 MB file limit.
- Supabase JavaScript SDK pinned to 2.121.0; committed npm lockfile.
- Google OAuth sign-in using Supabase Auth PKCE, with sessionStorage-backed browser session and a signed-out gate.
- Signed-in persistence adapters for medication, appointment, and measurement records.
- Eight pure dose-domain tests and six schedule-validation tests, plus application-shell and auth-gate rendering checks.
- Medication archive is a soft status transition; hard deletion is blocked so medication history remains auditable.
- Basic daily schedule rules are validated as 24-hour local times and stored with an IANA timezone.
- A synthetic cross-tenant RLS integration script is committed at `supabase/tests/rls_isolation.sql`.

## Not yet implemented or verified
- A dedicated Supabase project has not been selected or provisioned for MedTrack.
- The migration has not been applied to a live database.
- Google OAuth provider credentials and redirect allowlists have not been configured.
- GitHub Pages environment variables are not configured.
- Cross-user RLS integration tests against two authenticated users have not run.
- Dose event persistence is intentionally not wired until Phase 5 creates schedule occurrences and enforces the append-only event workflow.
- Private Storage upload/download flows and deletion/export flows are not yet wired into the UI.
- Caregiver sharing remains disabled.

## Required acceptance tests
1. Anonymous users cannot read or write any application table.
2. User A cannot select, insert, update, or delete User B's rows.
3. A schedule version cannot be linked across owners, even if a caller supplies another user's UUID.
4. Dose events cannot be updated or deleted by authenticated clients.
5. A dose occurrence with no event remains `not_recorded`; no job or query infers ingestion.
6. Notification queue and attempt rows are read-only to browser clients.
7. Revoking a future caregiver grant removes all shared access before sharing is enabled.

## Provisioning dependency
A dedicated Supabase project must be selected for Wanger MedTrack. Existing unrelated projects must not be reused. Before creating a project, confirm the target organization and any quoted recurring cost. Google OAuth credentials must be configured by the account owner in Supabase and Google Cloud; never commit them to GitHub.

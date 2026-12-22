# Phase 2 — Identity and Security Foundation

## Implemented in this branch
- Initial PostgreSQL data model for profiles, preferences, medications, schedule versions, dose occurrences/events, reminders, notifications, appointments, measurements, document metadata, access grants, and audit records.
- Row Level Security enabled for every exposed application table.
- Owner-isolation policies use `auth.uid()`; caregiver sharing is deliberately not enabled in the baseline.
- Dose events are append-only for client roles. A dose status is user-reported; absence of an event remains `not_recorded`.
- Composite foreign keys prevent a user from attaching another user's medication or schedule version to their own occurrence.
- Pure TypeScript dose-domain rules and tests cover missing status, latest event, deterministic ordering, validation, stable occurrence keys, and correction ownership.

## Not yet implemented or verified
- A dedicated Supabase project has not been selected or provisioned for MedTrack.
- The migration has not been applied to a live database.
- Google OAuth provider credentials and redirect allowlists have not been configured.
- Supabase client SDK integration and real session lifecycle are not yet wired into the React app.
- RLS integration tests against two authenticated users have not run.
- Private Storage bucket and document upload policy are not yet provisioned.
- Production secrets and deployment environment variables are not configured.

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

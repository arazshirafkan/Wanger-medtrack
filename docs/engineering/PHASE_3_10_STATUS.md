# Phase 3–10 Implementation Status

This record distinguishes repository implementation from live-service activation. All database migrations and the synthetic PostgreSQL security suite run in GitHub Actions; they have not been applied to a dedicated production Supabase project.

## Phase 3 — Design System and App Shell
**Implemented**
- Persian RTL application shell with responsive desktop sidebar and mobile bottom navigation.
- Hybrid visual system, reusable panels, forms, status/error/loading states.
- Keyboard focus visibility, semantic navigation landmarks, reduced-motion support, print styles.
- UI rendering tests and responsive CSS breakpoints.

**Still required**
- Browser-based device matrix and automated axe/WCAG review.
- Human accessibility review, especially screen readers and keyboard-only use.

## Phase 4 — Medication Core
**Implemented**
- Create, update, and archive medication records.
- Daily local-time schedule input with validation and IANA timezone capture.
- Atomic schedule revision RPC and immutable version history.
- Database constraint permits one current schedule version per medication.

**Still required**
- Live Supabase acceptance using real authenticated accounts.
- Prescription document linking UI and medication catalog enrichment.

## Phase 5 — Dose Tracking
**Implemented**
- Bounded server-side occurrence generation over a maximum 31-day window.
- Unique occurrence identity and idempotent user-reported dose-event RPC.
- Append-only event history and same-user/same-occurrence correction checks.
- Current status derived from user-reported events; no status is inferred when no event exists.
- PostgreSQL tests cover occurrence generation, idempotency, corrections, ownership, and DST behavior.

**Safety boundary**
- A user-reported status is not proof of ingestion.
- No catch-up, double-dose, dose-change, or treatment advice is generated.

## Phase 6 — Notification Engine
**Implemented**
- Explicit opt-in Web Push subscription UI and private subscription table.
- Occurrence-to-reminder queue trigger.
- Server-side Edge Function for Web Push, retries, expired endpoint cleanup, and quiet-hours deferral.
- Generic notification content contains no medicine name or health detail.
- Quiet-hours preferences are stored in the user's IANA timezone.

**Not live**
- VAPID key pair, Edge Function secrets, function deployment, and recurring scheduler are not configured.
- A push provider accepting a request is not proof that the user saw the notification.

## Phase 7 — Health Records
**Implemented**
- Structured medical-condition records with status.
- Prescription records linked to medication ownership, including prescriber, pharmacy, dates, and user-entered instructions.
- Private medical-document bucket, metadata, per-user storage paths, and short-lived signed URLs.
- File validation for PDF/JPEG/PNG/WebP and 20 MB maximum.
- User-owned upload, open, and delete flows.
- Existing appointment and measurement records remain available.

**Still required**
- Prescription creation and editing UI.
- End-to-end upload/download tests against a live Supabase Storage project.
- Export and account deletion workflow verification against the live project.

## Phase 8 — AI Foundation and Assistant
**Implemented**
- Server-side AI gateway with user-session validation and explicit `ai_enabled` consent.
- OpenAI Responses API adapter behind an internal provider interface.
- `store: false`, metadata-only application audit, request/context size limits, and 15/hour per-user rate limit.
- No automatic health-record retrieval; only message and context explicitly entered by the user are sent.
- Three allowed task categories: terminology explanation, selected-context summary, and clinician-question preparation.
- Deterministic blocked-request and output checks for dose decisions, diagnosis-like requests, emergencies, and self-harm content.

**Not live**
- OpenAI API key/model, Supabase function secrets, and exact browser origin are not configured.
- Safety tests are defense-in-depth, not a medical guarantee. Clinical, privacy, and legal review is still required.

## Phase 9 — Analytics and Reports
**Implemented**
- 30-day descriptive report based on existing planned occurrences and user-reported events.
- Breakdown into taken-reported, skipped-reported, uncertain, and not-recorded states.
- CSV export and print/PDF browser workflow.

**Safety boundary**
- Reports do not claim adherence, clinical effectiveness, or proof of medication ingestion.

## Phase 10 — Sharing and Care
**Implemented**
- Explicit email-based sharing to an existing account.
- Granular read-only scopes for medication, dose history, appointments, measurements, conditions, documents, and prescriptions.
- A separate read-only “shared with me” view for incoming grants.
- Expiry limited to 365 days and immediate revocation for subsequent database/storage authorization checks.
- RLS checks active grants on every shared record read; caregiver write access is not granted.
- Synthetic PostgreSQL tests verify scope isolation, document storage access, read-only access, and revocation.

**Limitations**
- The recipient must already have a MedTrack account; email invitation and acceptance workflow is not implemented.
- Previously issued signed document URLs remain usable until their short 60-second expiry, even after grant revocation.
- No caregiver can access AI conversations or reminder settings.

## Phase 11 — Production Readiness
**Partially implemented**
- User-owned JSON export and confirmed account deletion Edge Function with recent-authentication check and private document cleanup are implemented.
- Production runbook and release gates are documented.
**Not complete**
- Dedicated Supabase project provisioning and live migrations.
- Google OAuth provider setup and redirect allowlist.
- GitHub Pages configuration and successful deployment verification.
- VAPID secrets and recurring reminder scheduler.
- OpenAI provider configuration and privacy review.
- Backup/restore drill, operational monitoring, incident response, data export/deletion acceptance.
- Independent security review, legal/privacy review, and full accessibility audit.

## Automated validation
The current GitHub Actions quality workflow has passed:
- `npm ci`
- high-severity dependency audit
- ESLint
- TypeScript typecheck
- Vitest
- Vite production build
- Deno typecheck for Supabase Edge Functions

The PostgreSQL 16 workflow has passed:
- all SQL migrations in order
- cross-tenant RLS checks
- append-only event checks
- schedule versioning and idempotency
- push subscription isolation
- private document and condition isolation
- caregiver scopes and revocation
- PostgreSQL timezone/DST behavior tests

These are synthetic test-environment results, not live-project certification.

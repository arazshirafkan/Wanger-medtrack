# Development Roadmap

Every phase requires implementation, automated tests, documentation, and a phase report. Code existing is not sufficient for completion.

## Phase 0 — Product and Architecture Definition
- Product requirements, system architecture, database design, security model, AI architecture, roadmap, acceptance criteria.
- Exit: documents reviewed for consistency; major risks and non-goals explicit.

## Phase 1 — Engineering Foundation
- React/TypeScript/Vite workspace, lint/typecheck/test/build scripts, CI, environment strategy, GitHub Pages deployment, contribution guide.
- Exit: clean install, all checks pass, preview deployment works, no secrets committed.

## Phase 2 — Identity and Security Foundation
- Supabase integration, Google OAuth, profiles, RLS baseline, session handling, privacy settings.
- Exit: automated cross-user isolation tests pass; no privileged keys in client bundle.

## Phase 3 — Design System and App Shell
- Hybrid visual system, accessible components, responsive navigation, localization framework, empty/loading/error states.
- Implementation: Persian RTL shell, responsive desktop/mobile navigation, keyboard focus visibility, reduced-motion support, responsive panels and forms.
- Exit: WCAG-oriented automated accessibility checks and browser responsive smoke tests pass.

## Phase 4 — Medication Core
- Medication records, prescribed instructions, schedule versioning, validation, archive.
- Implementation: create/update/archive medication, validated daily local-time rules, timezone capture, immutable version history and atomic schedule replacement RPC.
- Exit: schedule edits preserve history; ownership and validation tests pass against a live Supabase project.

## Phase 5 — Dose Tracking
- Occurrence generation, taken/skipped/uncertain/not-recorded states, event ledger, idempotency.
- Implementation: server-side date-range occurrence generation, timezone-aware local-time conversion, user-reported event RPC, idempotency keys, correction ownership checks and append-only history.
- Exit: PostgreSQL migration and cross-tenant integration tests pass in CI; DST boundary tests and live Supabase validation remain required.

## Phase 6 — Notification Engine
- User preferences, Web Push subscription lifecycle, server-side scheduling, delivery attempts, time-zone and DST handling.
- Exit: tests cover DST, retries, expired subscriptions, duplicates, and truthful delivery status.

## Phase 7 — Health Records
- Conditions, measurements, appointments, private documents, authorized exports.
- Exit: private storage and authorization tests pass.

## Phase 8 — AI Foundation and Assistant
- Provider-neutral gateway, consent, context minimization, retrieval, safety filters, evaluation suite.
- Exit: prohibited medical tasks are blocked; privacy and prompt-injection evaluations pass.

## Phase 9 — Analytics and Reports
- Descriptive adherence analytics, charts, PDF/CSV export.
- Exit: metrics are defined and reconcile with source events.

## Phase 10 — Sharing and Care
- Explicit scoped access grants, caregiver view, revocation, access audit.
- Exit: authorization matrix and revocation tests pass.

## Phase 11 — Production Readiness
- Performance, accessibility, security review, backups/restore, privacy/legal review, operational runbooks.
- Exit: all launch blockers closed and release checklist approved.

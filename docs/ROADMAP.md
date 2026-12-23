# Development Roadmap

Every phase requires implementation, automated tests, documentation, and a phase report. Code existing is not sufficient for completion. Operational activation phases 1–3 are tracked separately in [PHASE_1_3_CLOSURE.md](engineering/PHASE_1_3_CLOSURE.md).

## Phase 0 — Product and Architecture Definition
- Product requirements, system architecture, database design, security model, AI architecture, roadmap, acceptance criteria.
- Status: documentation created. Final legal/privacy review remains part of production readiness.

## Phase 1 — Engineering Foundation
- React/TypeScript/Vite workspace, lint/typecheck/test/build scripts, CI, environment strategy, GitHub Pages deployment, contribution guide.
- Status: implemented. Clean install, dependency audit, lint, typecheck, unit tests, production build, and production artifact verification pass in CI.
- Pages source is owner-confirmed as GitHub Actions; the latest production deployment succeeded. Fresh browser smoke testing remains an external acceptance check.

## Phase 2 — Identity and Security Foundation
- Supabase integration, Google OAuth, profiles, RLS baseline, session handling, privacy settings.
- Status: dedicated live Supabase project provisioned; all 7 migrations applied; all 18 app tables have RLS enabled; private medical-document bucket provisioned; Google OAuth identity records exist.
- Remaining: live two-user isolation and Storage acceptance, broader security audit, backup/restore validation. Do not enter real health data until production release gates pass.

## Phase 3 — Design System and App Shell
- Persian RTL shell, hybrid visual system, accessible components, responsive navigation, loading/error/empty states, reduced-motion support.
- Status: implemented with rendering tests and responsive CSS.
- Remaining: full browser/device matrix, screen-reader review, and automated WCAG audit.

## Phase 4 — Medication Core
- Medication create/update/archive, prescribed instructions, daily schedule validation, timezone capture, immutable version history.
- Status: implemented with atomic schedule revision RPC and PostgreSQL migration tests.
- Blocker: live Supabase acceptance.

## Phase 5 — Dose Tracking
- Bounded occurrence generation, taken/skipped/uncertain/not-recorded states, append-only event ledger, corrections, idempotency.
- Status: implemented with PostgreSQL tests for ownership, corrections, idempotency, and timezone behavior.
- Safety: no inferred ingestion or dose advice.

## Phase 6 — Notification Engine
- Opt-in Web Push subscriptions, reminder queue, delivery attempts, retries, expired endpoint cleanup, quiet hours.
- Status: client UI, schema, queue trigger, and server Edge Function implemented.
- Blocker: VAPID keys, Edge Function secrets/deployment, and recurring scheduler are not configured.

## Phase 7 — Health Records
- Conditions, measurements, appointments, private documents, authorized exports.
- Status: conditions, prescription records, and private document upload/open/delete UI implemented; appointments and measurements persist.
- Blocker: export/deletion and live Storage acceptance.

## Phase 8 — AI Foundation and Assistant
- Provider abstraction, explicit consent, context minimization, safety filters, metadata audit, evaluation suite.
- Status: consent-gated OpenAI Responses adapter and bounded assistant UI implemented; safety/domain tests pass.
- Blocker: provider secrets/model, live Edge Function deployment, and clinical/privacy/legal review.

## Phase 9 — Analytics and Reports
- Descriptive reports, charts, CSV export, print/PDF.
- Status: 30-day descriptive dose report and CSV/print export implemented.
- Safety: reports are based on user-reported events, not proof of ingestion.

## Phase 10 — Sharing and Care
- Explicit scoped access grants, caregiver view, expiry, revocation, access audit.
- Status: read-only scope grants, incoming caregiver view, expiry, RLS checks, revocation, and synthetic tests implemented.
- Limitation: recipient must already have an account; invitation/acceptance is not implemented.

## Phase 11 — Production Readiness
- Performance, accessibility, security review, backups/restore, privacy/legal review, operational runbooks.
- Status: user-owned JSON export, confirmed account deletion, and production runbook are implemented. Notifications, AI provider configuration, backups/restore, live export/deletion verification, and independent reviews remain launch blockers.

## Phase 12 — Native iOS Delivery (Deferred)

- Native SwiftUI/WKWebView host, narrow native bridge, AlarmKit scheduling, App Intents, and WidgetKit Live Activity source are present.
- Credential-free CI compiles generic iPhone-device and iOS Simulator targets and validates the app/widget bundle metadata.
- Status: **foundation documented; signed distribution and device acceptance are deferred**.
- Remaining: Apple Developer team and App Store Connect setup, verified capabilities/entitlements, protected signing workflow, signed archive/export, TestFlight upload, and physical iPhone acceptance.
- Acceptance criteria and release prerequisites: [IOS_NATIVE_DELIVERY.md](IOS_NATIVE_DELIVERY.md).
- Until phase 12 is completed, the deployed GitHub Pages/PWA experience uses Web Push. Do not describe it as an AlarmKit alarm.

# Development Roadmap

Every phase requires implementation, automated tests, documentation, and a phase report. Operational activation phases 1–3 are tracked separately in [PHASE_1_3_CLOSURE.md](engineering/PHASE_1_3_CLOSURE.md).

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
- Status: implementation complete; this foundation is included in the Phase 5 product acceptance boundary.

## Phase 5 — Product Completion
- Medication records and schedules; planned occurrences and dose status capture; complete dose history and corrections.
- Health conditions and prescription records; private medical documents; appointments; user-entered measurements.
- Status: implementation merged to `main` in [PR #29](https://github.com/arazshirafkan/wanger-medtrack/pull/29). Web CI, PostgreSQL migration/RLS suite, and GitHub Pages deployment succeeded. Complete paginated dose history and appointment/measurement update/delete are included.
- External acceptance still required: two-account live isolation and real private Storage upload/open/delete, plus owner device/reload checks. No real medical data should be entered until these are verified.
- Safety: statuses are user reports, not proof of ingestion; no dose advice or diagnosis.

## Phase 6 — Smart Capabilities
- Descriptive analysis of user-reported dose history, coverage, skipped/uncertain events, and cautious period-over-period patterns.
- Safe, non-clinical in-app alerts that distinguish unrecorded events from reported skipped doses and never recommend dose changes.
- Consent-gated bilingual AI assistant for terminology, selected-context summaries/analysis, and clinician-question preparation.
- API consumption controls: atomic per-user hourly/daily quotas, a global daily ceiling, input/output limits, and metadata-only token usage audit.
- Status: implementation merged to `main` in [PR #30](https://github.com/arazshirafkan/wanger-medtrack/pull/30). The Phase 6 database migration is applied (version `20261223212519`); `ai-assistant` Edge Function is active at version 2 with JWT verification enabled. CI quality and PostgreSQL migration/quota suites passed. Existing Web Push delivery and five-minute reminder repeats remain active as a separate notification foundation.
- Safety boundary: the assistant does not diagnose, prescribe, calculate doses, triage emergencies, or automatically retrieve health records. Provider spend remains subject to a separate account-level monetary budget.
- Acceptance record: [Phase 6 Smart Capabilities](engineering/PHASE_6_SMART_CAPABILITIES.md).

## Phase 7 — Sharing and Care
- Explicit caregiver invitations, recipient acceptance/decline, least-privilege read-only scopes, expiry, revocation, and access audit.
- Status: merged in [PR #31](https://github.com/arazshirafkan/wanger-medtrack/pull/31) and hardened in [PR #32](https://github.com/arazshirafkan/wanger-medtrack/pull/32). Migrations `20261223214030` and `20261223214353` are applied. Pending invitations expose no records; only a confirmed recipient who accepts receives the selected scopes. Expiry is mandatory and capped at 365 days. Database RLS and private Storage policies enforce access independently of the UI. CI, PostgreSQL security tests, and a hosted synthetic transaction test passed.
- Limitation: invitations are delivered in-app to an existing confirmed account; outbound email delivery is not implemented. Previously issued private-document links remain usable only for their short 30-second lifetime.

## Phase 8 — Security and Privacy
- Shared RLS and cross-tenant isolation, least-privilege API/database grants, encryption controls, access review, and data-retention policy.
- Status: merged in [PR #33](https://github.com/arazshirafkan/wanger-medtrack/pull/33); migration `20261223215509` is applied and the daily operational-retention cron job is active. PostgreSQL CI and hosted least-privilege checks passed. Remaining release gates: enable leaked-password protection, verify SSL/backup settings, complete live two-account acceptance, and close legal/privacy review. The application is not end-to-end encrypted. See [Phase 8 Security and Privacy](engineering/PHASE_8_SECURITY_AND_PRIVACY.md).

## Phase 9 — Health Records Extensions
- Authorized export, richer document metadata, record interoperability, and additional health-record workflows beyond the Phase 5 core.
- Status: ready to start after Phase 8 deployment verification. Export/deletion verification remains a production acceptance gate; richer interoperability work is not started.

## Phase 10 — Advanced AI and External Knowledge
- Future scope: source-attributed external medical references, additional reviewed providers, richer user-controlled context selection, and expanded AI evaluation tooling.
- Status: not started. Any external medical content requires source freshness, attribution, privacy, and clinical safety review.

## Phase 11 — Analytics and Reports
- Descriptive reports, charts, CSV export, print/PDF.
- Status: 30-day descriptive dose report and CSV/print export implemented; Phase 6 adds cautious local insights to this report.
- Safety: reports are based on user-reported events, not proof of ingestion.

## Phase 12 — Production Readiness
- Performance, accessibility, security review, backups/restore, privacy/legal review, operational runbooks.
- Status: user-owned JSON export, confirmed account deletion, and production runbook are implemented. Notifications, AI provider configuration, backups/restore, live export/deletion verification, and independent reviews remain launch blockers.

## Phase 12 — Native iOS Delivery (Deferred)

- Native SwiftUI/WKWebView host, narrow native bridge, AlarmKit scheduling, App Intents, and WidgetKit Live Activity source are present.
- Credential-free CI compiles generic iPhone-device and iOS Simulator targets and validates the app/widget bundle metadata.
- Status: **foundation documented; signed distribution and device acceptance are deferred**.
- Remaining: Apple Developer team and App Store Connect setup, verified capabilities/entitlements, protected signing workflow, signed archive/export, TestFlight upload, and physical iPhone acceptance.
- Acceptance criteria and release prerequisites: [IOS_NATIVE_DELIVERY.md](IOS_NATIVE_DELIVERY.md).
- Until phase 12 is completed, the deployed GitHub Pages/PWA experience uses Web Push. Do not describe it as an AlarmKit alarm.

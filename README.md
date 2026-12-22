# Wanger MedTrack

Personal Health Management Platform for medication routines, personal health records, reminders, reports, and carefully bounded AI assistance.

## Product principles
- User-owned health data with strict tenant isolation.
- Medication schedules represent clinician-directed plans, not medical advice.
- Uncertain dose status is explicit; the system never guesses whether a dose was taken.
- AI explains and organizes information but does not diagnose, prescribe, or change treatment.
- Privacy, accessibility, portability, and auditability are foundational.

## Current status
- Phases 0–10: core code, SQL migrations, and synthetic tests implemented in the current development branch.
- Phase 11: production readiness is not complete.
- CI currently validates npm install/audit/lint/typecheck/tests/build, Edge Function typechecking, PostgreSQL migrations, RLS isolation, dose-event immutability/idempotency, timezone behavior, private document isolation, and caregiver scope/revocation tests.
- A dedicated MedTrack Supabase project has not been provisioned. Google OAuth, GitHub Pages site settings, VAPID secrets/scheduler, and AI provider secrets are not configured. The Pages workflow is intentionally gated until `PAGES_ENABLED=true`.
- The app runs in preview-only in-memory mode without Supabase environment variables. Do not enter real health information in preview mode.

## Implemented capabilities
- Persian RTL responsive app shell and accessible UI foundations.
- Google OAuth PKCE client integration.
- Medication create/edit/archive and versioned daily schedules.
- Planned dose occurrences and append-only user-reported dose events.
- Opt-in Web Push client and server-side reminder worker.
- Health conditions and private medical-document storage.
- Consent-gated AI assistant for limited informational tasks.
- Descriptive 30-day reports with CSV and print/PDF output.
- Scoped read-only caregiver access with expiry, incoming shared-data view, and immediate revocation for new access checks.
- User-owned JSON export and confirmed account deletion controls.

## Documentation
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/database/DATABASE_DESIGN.md)
- [Security and privacy model](docs/security/SECURITY_MODEL.md)
- [Google OAuth setup](docs/security/GOOGLE_OAUTH_SETUP.md)
- [AI architecture](docs/ai/AI_ARCHITECTURE.md)
- [AI safety and privacy](docs/ai/AI_SAFETY_AND_PRIVACY.md)
- [Web Push setup](docs/notifications/WEB_PUSH_SETUP.md)
- [Data export and account deletion](docs/privacy/EXPORT_AND_DELETION.md)
- [Production runbook](docs/engineering/PRODUCTION_RUNBOOK.md)
- [Roadmap](docs/ROADMAP.md)
- [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Phase 1 validation](docs/engineering/PHASE_1_VALIDATION.md)
- [Phase 2 status](docs/engineering/PHASE_2_STATUS.md)
- [Phase 3–10 status](docs/engineering/PHASE_3_10_STATUS.md)
- [Database bootstrap tests](supabase/tests/bootstrap.sql)
- [RLS integration tests](supabase/tests/rls_isolation.sql)

## Local configuration
Copy `.env.example` to `.env.local`. Browser variables may contain only the public Supabase URL, publishable key, and VAPID public key. Google OAuth client secrets, Supabase service-role keys, VAPID private keys, and AI provider keys must remain in their respective server-side dashboards.

## Important
Wanger MedTrack is an organizational and informational tool, not a medical device or substitute for professional care. It must not recommend catch-up doses, dose changes, or treatment decisions. Users should follow their clinician's and medicine leaflet's instructions and seek professional advice when a dose is uncertain.

## License
No license has been selected yet. All rights reserved by default until a license is explicitly added.


## Production hardening status
Reminder delivery is opt-in and uses a separate scheduler secret, endpoint allowlisting, atomic queue claims, bounded retries, and immutable scheduled times. AI safety checks cover English and Persian prohibited dose-decision requests. CI runs database isolation, DST, AI safety, and push endpoint regression tests. Live service provisioning remains a separate release gate.

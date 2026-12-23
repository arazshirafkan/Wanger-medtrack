# Wanger MedTrack

Personal Health Management Platform for medication routines, personal health records, reminders, reports, and carefully bounded AI assistance.

## Product principles
- User-owned health data with strict tenant isolation.
- Medication schedules represent clinician-directed plans, not medical advice.
- Uncertain dose status is explicit; the system never guesses whether a dose was taken.
- AI explains and organizes information but does not diagnose, prescribe, or change treatment.
- Privacy, accessibility, portability, and auditability are foundational.

## Current status
- Dedicated Supabase project is provisioned and active in `eu-central-1`.
- All 7 committed database migrations are applied to the live project; all 18 application tables have RLS enabled.
- Google OAuth is enabled. The owner confirmed successful Google sign-in, session persistence after refresh, sign-out, and remaining signed out after refresh on the published site on 2026-12-23.
- GitHub Pages is configured by the repository owner to use GitHub Actions; the latest production deployment completed successfully.
- CI, database security tests, and Pages deployment all pass on the current main commit.
- Operational phases 0–3 are closed to their defined scope; operational phase 4 (notifications) is in progress.
- Production readiness is not complete. Do not enter real health information until the remaining security findings, live two-user isolation checks, Storage acceptance, backup/restore drill, and privacy/accessibility reviews are complete.

See [Operational Phase 1–4 Record](docs/engineering/PHASE_1_3_CLOSURE.md) for verified evidence and current notification tasks.

## Implemented capabilities
- Persian RTL responsive app shell and accessible UI foundations.
- Google OAuth PKCE sign-in, persistent session restoration, and explicit sign-out.
- Medication create/edit/archive and versioned daily schedules.
- Planned dose occurrences and append-only user-reported dose events.
- Opt-in Web Push client and server-side reminder worker (live delivery setup remains).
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
- [Public privacy policy (English and Persian)](https://arazshirafkan.github.io/wanger-medtrack/privacy.html)
- [Data export and account deletion](docs/privacy/EXPORT_AND_DELETION.md)
- [Production runbook](docs/engineering/PRODUCTION_RUNBOOK.md)
- [Roadmap](docs/ROADMAP.md)
- [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Operational phase 1–4 closure](docs/engineering/PHASE_1_3_CLOSURE.md)
- [Phase 1 engineering validation](docs/engineering/PHASE_1_VALIDATION.md)
- [Phase 2 identity/security status](docs/engineering/PHASE_2_STATUS.md)
- [Phase 3–10 product implementation status](docs/engineering/PHASE_3_10_STATUS.md)
- [Database bootstrap tests](supabase/tests/bootstrap.sql)
- [RLS integration tests](supabase/tests/rls_isolation.sql)

## Local configuration
Copy `.env.example` to `.env.local`. Browser variables may contain only the public Supabase URL, publishable key, and VAPID public key. Google OAuth client secrets, Supabase service-role keys, VAPID private keys, and AI provider keys must remain in their respective server-side dashboards.

## Important
Wanger MedTrack is an organizational and informational tool, not a medical device or substitute for professional care. It must not recommend catch-up doses, dose changes, or treatment decisions. Users should follow their clinician's and medicine leaflet's instructions and seek professional advice when a dose is uncertain.

## License
No license has been selected yet. All rights reserved by default until a license is explicitly added.

## Production hardening status
Reminder delivery is opt-in and uses a separate scheduler secret, endpoint allowlisting, atomic queue claims, bounded retries, and immutable scheduled times. AI safety tests cover English and Persian prohibited dose-decision requests. CI runs database isolation, DST, AI safety, and push endpoint regression tests. Live reminder scheduling, AI provider credentials, backup/restore validation, and independent production reviews remain release gates.

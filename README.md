# Wanger MedTrack

A personal health organization platform for medication schedules, user-reported dose history, appointments, measurements, user-entered health history, private medical documents, descriptive reports, optional AI information support, and scoped caregiver access.

## Product principles
- User-owned health data with strict tenant isolation.
- Medication schedules represent clinician-directed plans, not medical advice.
- Uncertain dose status is explicit; the system never guesses whether a dose was taken.
- AI explains and organizes information but does not diagnose, prescribe, or change treatment.
- Caregiver access is read-only, scoped, revocable, and time-bounded.
- Privacy, accessibility, portability, and auditability are foundational.

## Current implementation
- React 19, TypeScript, Vite, Supabase Auth/PostgreSQL/Storage/Edge Functions.
- Persian RTL responsive application shell and PWA assets.
- Medication create/edit/archive and versioned daily schedules.
- Idempotent dose occurrence generation and append-only user-reported event ledger.
- Web Push subscription and server-side reminder queue/worker.
- Appointments, measurements, private document storage, signed links, export, and account deletion.
- Consent-gated AI assistant behind a server-side provider gateway.
- Descriptive reports and CSV/JSON export.
- Verified-email caregiver grants with read-only scope enforcement.

## Repository status
- Phase 0 product and architecture documents created.
- Phase 1 and 2 foundation is merged into main.
- Phases 3–10 implementation is under review in [PR #14](https://github.com/arazshirafkan/wanger-medtrack/pull/14).
- The current implementation is not production-ready. The migration, RLS isolation, caregiver scope, account deletion cascade, schedule validation, notification preference, and DST SQL tests pass in a disposable PostgreSQL CI harness. A dedicated Supabase project has not been provisioned, so live OAuth, Storage, Push, AI provider, and caregiver integration tests remain outstanding.
- Without Supabase browser configuration, the app runs in preview-only in-memory mode. Do not enter real health information in preview mode.

## Documentation
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/database/DATABASE_DESIGN.md)
- [Security and privacy model](docs/security/SECURITY_MODEL.md)
- [Google OAuth setup](docs/security/GOOGLE_OAUTH_SETUP.md)
- [AI architecture and safety](docs/ai/AI_ARCHITECTURE.md)
- [AI safety and privacy review](docs/ai/AI_SAFETY_AND_PRIVACY.md)
- [Web Push setup](docs/notifications/WEB_PUSH_SETUP.md)
- [Export and account deletion](docs/privacy/EXPORT_AND_DELETION.md)
- [Production runbook](docs/operations/PRODUCTION_RUNBOOK.md)
- [Development roadmap](docs/ROADMAP.md)
- [Phase 1 validation](docs/engineering/PHASE_1_VALIDATION.md)
- [Phase 2 status](docs/engineering/PHASE_2_STATUS.md)
- [Phases 3–10 progress](docs/engineering/PHASE_3_TO_10_STATUS.md)
- [Supabase provisioning](docs/operations/SUPABASE_PROVISIONING.md)
- [Accessibility audit checklist](docs/engineering/ACCESSIBILITY_AUDIT.md)
- [Test strategy](docs/engineering/TEST_STRATEGY.md)
- [Privacy notice template](docs/legal/PRIVACY_NOTICE_TEMPLATE.md)
- [Data retention decisions](docs/legal/DATA_RETENTION_POLICY.md)
- [Backup and restore runbook](docs/operations/BACKUP_RESTORE.md)
- [Incident response](docs/operations/INCIDENT_RESPONSE.md)
- [Release checklist](docs/operations/RELEASE_CHECKLIST.md)
- [Security policy](SECURITY.md)
- [RLS integration test](supabase/tests/rls_isolation.sql)
- [DST behavior test](supabase/tests/schedule_dst.sql)

## Local configuration
Copy `.env.example` to `.env.local` and supply only the public Supabase URL, publishable key, and public VAPID key after a dedicated project is provisioned. Never place Google OAuth client secrets, Supabase secret keys, service-role keys, or VAPID private keys in browser environment variables.

## Medical boundary
Wanger MedTrack is an organizational and informational tool, not a medical device or substitute for professional care. It must not recommend catch-up doses, dose changes, or treatment decisions. Users should follow their clinician's and medicine leaflet's instructions and seek professional advice when a dose is uncertain.

## License
No license has been selected yet. All rights reserved by default until a license is explicitly added.

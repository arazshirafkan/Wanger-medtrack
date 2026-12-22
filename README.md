# Wanger MedTrack

Personal Health Management Platform for medication routines, personal health records, reminders, reports, and carefully bounded AI assistance.

## Product principles
- User-owned health data with strict tenant isolation.
- Medication schedules represent clinician-directed plans, not medical advice.
- Uncertain dose status is explicit; the system never guesses whether a dose was taken.
- AI explains and organizes information but does not diagnose, prescribe, or change treatment.
- Privacy, accessibility, portability, and auditability are foundational.

## Current status
- Phase 0: product and architecture documents created.
- Phase 1: React/TypeScript/Vite foundation, locked dependencies, CI, and Pages workflow implemented. GitHub Pages settings and a successful public deployment still need verification.
- Phase 2: Supabase Auth client, Google OAuth PKCE flow, owner-scoped data model, RLS policies, and basic signed-in persistence adapters are implemented in the current draft PR. A dedicated Supabase project has not yet been provisioned; the migration and cross-user RLS tests are not live-verified.
- Phase 3: Persian RTL responsive application shell and initial design system are implemented.
- Medication, appointment, and measurement records can be persisted after backend configuration. Dose-event persistence, notifications, documents, reports, caregiver sharing, and AI remain in later phases.
- Without Supabase environment variables, the app runs in a preview-only in-memory mode. Do not enter real health information in preview mode.

## Documentation
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/database/DATABASE_DESIGN.md)
- [Security and privacy model](docs/security/SECURITY_MODEL.md)
- [Google OAuth setup](docs/security/GOOGLE_OAUTH_SETUP.md)
- [AI architecture and safety](docs/ai/AI_ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Phase 1 validation](docs/engineering/PHASE_1_VALIDATION.md)
- [Phase 2 status](docs/engineering/PHASE_2_STATUS.md)
- [RLS integration test](supabase/tests/rls_isolation.sql)

## Local configuration
Copy `.env.example` to `.env.local` and supply only the public Supabase URL and publishable key after a dedicated project is provisioned. Never place Google OAuth client secrets, Supabase secret keys, or service-role keys in browser environment variables.

## Important
Wanger MedTrack is an organizational and informational tool, not a medical device or substitute for professional care. It must not recommend catch-up doses, dose changes, or treatment decisions. Users should follow their clinician's and medicine leaflet's instructions and seek professional advice when a dose is uncertain.

## License
No license has been selected yet. All rights reserved by default until a license is explicitly added.

# Development Roadmap

Every phase requires implementation, automated tests, documentation, and a phase report. Code existing is not sufficient for completion.

| Phase | Scope | Current status |
|---|---|---|
| 0 | Product and architecture definition | Documents created; final consistency review pending |
| 1 | Engineering foundation | CI and locked build pass; Pages deployment/settings not verified |
| 2 | Identity and security foundation | Code merged; live Supabase provisioning and RLS verification pending |
| 3 | Design system and app shell | Implemented; formal accessibility and English localization pending |
| 4 | Medication core | Implemented in PR #14; live DB acceptance pending |
| 5 | Dose tracking | Implemented in PR #14; live DB, concurrency, and DST acceptance pending |
| 6 | Notification engine | Implemented in PR #14; VAPID secrets and scheduler setup pending |
| 7 | Health records | Implemented in PR #14; live Storage and deletion acceptance pending |
| 8 | AI foundation and assistant | Implemented in PR #14; provider configuration and safety review pending |
| 9 | Analytics and reports | Descriptive reports and CSV exports implemented; PDF and reconciliation pending |
| 10 | Sharing and care | Scoped read-only access implemented; live two-account RLS tests pending |
| 11 | Production readiness | Not complete; public launch blocked |

## Phase 11 exit criteria
- All migrations applied to a dedicated project and reproducible from source.
- RLS isolation, append-only event, caregiver scope, and Storage authorization tests pass against a disposable database.
- Google OAuth, account deletion, notification delivery, and AI consent flows verified in deployed environments.
- WCAG 2.2 AA and mobile browser audits completed.
- Performance, backup/restore, monitoring, retention, privacy/legal review, and incident response approved.

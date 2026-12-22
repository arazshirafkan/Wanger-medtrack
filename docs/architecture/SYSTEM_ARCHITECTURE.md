# System Architecture

## Architecture decision
Use a modular monolith with clear domain boundaries. Do not introduce microservices until scale or operational needs justify extraction.

## Deployment shape
- Frontend: React + TypeScript + Vite, initially deployed to GitHub Pages.
- Backend: Supabase Auth, PostgreSQL, Storage, and Edge Functions.
- Scheduled work: server-side scheduler/queue invoking authenticated backend functions.
- Push: Web Push with service worker; delivery is best-effort and observable.
- AI: server-side provider-independent gateway.
- CI: GitHub Actions.

GitHub Pages hosts static assets only. Secrets, privileged database operations, scheduling, and AI provider calls must never run in browser code.

## Frontend modules
app-shell, authentication, medication, schedules, dose-tracking, reminders, health-records, measurements, appointments, analytics, reports, sharing, ai-assistant, settings, and privacy.

Each module owns its UI, application services, schemas, and tests. Cross-module imports use explicit public interfaces.

## Backend domains
Identity/profile; medication records; schedule versioning and occurrence generation; dose event ledger; notification orchestration; health records/documents; sharing/access grants; reporting; AI gateway/audit.

## Key data flows
### Dose schedule
A user-authorized schedule version produces dose occurrences. Each occurrence has a stable identity. User actions append dose events; current status is derived from event history. Corrections do not erase prior events.

### Notification
A server-side job selects due reminders, applies user preferences and consent, sends a push request, and records provider response. A sent notification is not proof that the user saw it.

### AI
The client sends a request to a server-side AI gateway. The gateway authenticates the user, checks authorization, minimizes context, applies safety policy, calls an enabled provider, validates the response, and records a metadata-only audit entry. Sensitive context is not sent to a provider unless privacy disclosures and user controls explicitly permit it.

## Reliability
Use idempotency keys for schedule generation, notification jobs, and dose confirmation. Retry transient failures with bounded backoff. Make failed jobs visible. Schedule occurrence generation is bounded to 31 days per call and uses a unique user/medication/instant key. Version database migrations. Back up and test restore before public launch.

## Evolution
Keep provider interfaces for AI, notification delivery, and file storage. Extract services only when measurable requirements justify it.

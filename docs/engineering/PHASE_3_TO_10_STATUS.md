# Engineering Progress — Phases 3–10

This file records implementation status, not production approval. A feature is not considered live-verified until it has been exercised against the dedicated Supabase project.

## Phase 3 — Design System and App Shell
Implemented:
- Persian RTL responsive application shell and hybrid visual system.
- Navigation for medications, dose history, appointments, measurements, documents, reports, AI, caregiver access, shared workspaces, and settings.
- Loading, error, empty, preview, and authenticated states.
- PWA manifest, icon, and service worker registration.

Still required:
- Formal WCAG 2.2 AA audit with assistive technology and keyboard-only testing.
- Full English localization; current product UI is Persian-first.
- Browser/device smoke tests after Pages deployment.

## Phase 4 — Medication Core
Implemented:
- Medication create, edit, and archive.
- 24-hour local-time schedule validation.
- IANA timezone persistence.
- Atomic SQL RPC for medication and immutable schedule-version writes.
- Schedule edits remove only future occurrences that have no user-reported event; historical events are preserved.
- Archive cancels future unreported occurrences and associated pending notification jobs.

Still required:
- Apply migrations to a dedicated database and test real concurrent edits.
- More complete medication metadata, barcode/catalog integration, and medication import are intentionally outside the current MVP.

## Phase 5 — Dose Tracking
Implemented:
- Idempotent occurrence generation from active schedule versions.
- User-reported taken, skipped, and uncertain events in an append-only ledger.
- Status derives from the latest event; no event remains not_recorded.
- Correction references are validated to the same user and occurrence.
- Recent and upcoming occurrence history is loaded for the dashboard.

Still required:
- Execute database tests against a real local/test Supabase instance.
- Add race-condition tests for simultaneous event writes and review DST edge-case behavior in PostgreSQL.
- Validate correction workflow in UI; currently correction is represented in the data model but not exposed as a dedicated action.

## Phase 6 — Notification Engine
Implemented:
- Browser Push subscription lifecycle and user consent.
- Generic notification payloads without medication names.
- Server-owned queue, occurrence/subscription triggers, quiet-hours deferral, bounded retry, expired-subscription cleanup, and delivery-attempt metadata.
- Supabase Edge Function worker and scheduled occurrence-generation SQL.

Still required:
- Configure VAPID keys and Edge Function secrets.
- Configure a trusted scheduler to invoke send-reminders every minute.
- Test real browsers, iOS install behavior, quiet hours, DST, retries, and provider responses.

## Phase 7 — Health Records
Implemented:
- User-entered medical conditions with active/resolved/inactive status, appointments, and measurements create/read/update/delete flows.
- Private medical-document upload with MIME/size validation.
- 60-second signed URLs; no public document URLs.
- User-controlled JSON data export.
- Reauthenticated account deletion function that removes private objects before deleting the auth account.

Still required:
- Live test storage authorization and account deletion against a disposable project.
- Add appointment editing, measurement editing, and richer document metadata/search.

## Phase 8 — AI Foundation and Assistant
Implemented:
- Server-side provider-neutral OpenAI-compatible gateway.
- Explicit user opt-in stored in preferences.
- Only user-submitted prompt/context is sent; no automatic health-record retrieval.
- Task allowlist, clinical decision/dose request blocking, output guard, hourly limit, and metadata-only audit.
- Deterministic English/Persian safety-policy regression tests.
- Consent version and withdrawal timestamps are stored; the provider name and retention terms still require disclosure before consent can be enabled in production.

Still required:
- Configure a provider and model, privacy/subprocessor review, and evaluation against a larger red-team dataset.
- Human review of safety boundaries before any public AI rollout.
- AI remains disabled until the user opts in and server provider settings exist.

## Phase 9 — Analytics and Reports
Implemented:
- Descriptive recent/upcoming occurrence status summary.
- CSV exports for schedule status and measurements.
- JSON export for personal data.

Still required:
- Reconciliation against live source records and user-facing report date filters.
- PDF export and richer charts.

## Phase 10 — Sharing and Care
Implemented:
- Verified-email caregiver grant and revocation endpoint.
- Read-only scope-limited RLS for medications, dose history, appointments, and measurements.
- Expiry and revocation checks on every shared-data query.
- Separate caregiver read-only workspace.
- Audit events for grant and revoke.

Still required:
- Two-account live RLS acceptance tests.
- Consent and invitation UX review; access is granted immediately to an existing verified account and no invitation email is sent.
- Security review of every shared scope before enabling this in production.

## Phase 11 — Production Readiness
Not complete. Public launch remains blocked by:
- Dedicated Supabase project provisioning and migration application.
- Live RLS, Storage, OAuth, account deletion, notification, and caregiver access tests.
- GitHub Pages configuration and successful deployment verification.
- WCAG audit, performance testing, backup/restore drill, retention policy, privacy notice, GDPR special-category data review/DPIA, incident response, and operational monitoring.

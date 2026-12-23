# Phase 5 — Product Completion Record

## Delivery status
- Implementation merged to `main` through [PR #29](https://github.com/arazshirafkan/wanger-medtrack/pull/29).
- Merge commit: `a8dd8ec1cbaac8fa9f75ba6755a0729012d50039`.
- Web CI and PostgreSQL 16 migration/RLS suite passed on the merge candidate; GitHub Pages build and deployment succeeded on `main`.
- The production Supabase project reports `ACTIVE_HEALTHY`; all 14 repository migrations are applied. No critical Supabase security findings were returned. Security warnings remain for 10 `SECURITY DEFINER` functions executable by authenticated users and for disabled leaked-password protection; each function's authorization boundary and the Auth setting require review before launch.
- Phase 6 Web Push is already active; ignored medication reminders repeat every five minutes until a dose status is recorded. Native iOS AlarmKit remains a separate signed-app delivery track.

## Scope agreed for this phase
This phase groups the end-user health workspace into one acceptance boundary:
- Medication records and versioned daily schedules.
- Planned dose occurrences and user-reported dose events.
- Complete medication history, including events older than the rolling schedule-generation window.
- Health conditions and prescription records.
- Private medical-document upload, open, and deletion.
- Medical appointments.
- User-entered health measurements.

## Implemented in the repository
- Medication create, edit, and archive; schedule changes are versioned and retain prior schedule versions.
- Occurrence generation is bounded to a rolling 31-day window; each occurrence has a stable unique identity.
- Taken, skipped, and uncertain events use an idempotent server RPC and append-only event ledger. The product never infers ingestion.
- The dose-history screen now queries the full event ledger in pages of 500, then resolves occurrence and medication labels in bounded batches. It is no longer limited to the currently generated 31-day occurrence window.
- Structured conditions and prescription create/edit flows.
- Private PDF/JPEG/PNG/WebP documents, 20 MB maximum, per-user storage paths, short-lived signed URLs, and user-owned deletion.
- Appointment and measurement records persist in the authenticated workspace and are protected by owner RLS; both now support user-owned update and delete operations.
- Measurement and dose reports remain descriptive, not diagnostic.

## Safety and privacy boundaries
- A planned occurrence, push acceptance, or user event is not proof that medicine was ingested.
- No catch-up, double-dose, dose-change, diagnosis, or treatment advice.
- Medical documents remain in a private bucket. Never place health content, filenames, or document URLs in public logs.
- The browser uses the user's authenticated session and never a service-role key.
- Test data for CI must be synthetic.

## Automated acceptance
- Run npm ci, npm run lint, npm run typecheck, npm test, and npm run build.
- Run the PostgreSQL 16 migration/RLS suite.
- iOS unsigned compile checks are tracked separately and are not a Phase 5 product acceptance gate.
- Confirm all migrations apply in order, append-only dose history, idempotency, ownership isolation, and timezone/DST behavior.
- Confirm the full history query paginates without duplicating or omitting events and safely handles users with no records.

## Owner acceptance still required
These checks cannot be truthfully certified by repository CI:
- Sign in with two separate test accounts and verify medication, appointment, measurement, condition, prescription, and document isolation.
- Upload, open, and delete a synthetic medical document on the live Supabase project.
- Create a medication and multiple daily schedule times, revise the schedule, and verify historical occurrences remain unchanged.
- Record taken, skipped, and uncertain events, reload, and confirm the full history survives.
- Create an appointment and measurement, reload on another device, and confirm persistence.
- Verify export and account deletion against the live project before real health data is entered.

## Phase exit rule
**Implementation status: complete and merged.** Automated web CI and PostgreSQL security tests are green. Live two-account isolation, real Storage upload/open/delete, and owner device/reload acceptance remain external sign-off items that cannot be certified from repository CI. Native iOS signing/device acceptance is a separate delivery track. Production launch still requires backup/restore, independent security and accessibility reviews, privacy/legal review, and operational monitoring.

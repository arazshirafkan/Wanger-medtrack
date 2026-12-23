# Phase 8 — Security and Privacy

## Scope
Shared security foundation for every account and health-record feature: RLS and cross-tenant isolation; least-privilege database/API access; encryption; caregiver and Storage authorization; data minimization, export/deletion boundaries, and operational-data retention.

## Implemented

### Database and API boundary
- Audited every table in the exposed public schema: all application tables have RLS enabled.
- Confirmed owner policies bind records to auth.uid(); caregiver policies add only accepted, unexpired, non-revoked read scopes.
- Confirmed the medical document bucket is private and limited to PDF/JPEG/PNG/WebP with a 20 MiB object cap.
- Removed direct anon grants on existing public-schema tables and sequences.
- Removed PUBLIC and direct anon EXECUTE grants from existing public-schema functions.
- Changed default privileges for objects created by postgres: future public tables, sequences, and functions no longer grant anon/authenticated automatically; future functions no longer inherit PUBLIC EXECUTE. New application objects must receive explicit, reviewed grants.
- Added a non-exposed private maintenance schema. API roles cannot use it or execute its retention function.
- Existing authenticated RPCs were preserved. Nine authenticated-callable SECURITY DEFINER functions remain intentionally exposed for user-bound operations or server workflows. They were reviewed for authenticated identity checks, ownership predicates, fixed search paths, and bounded inputs. Supabase still reports these as warnings; the warnings are documented rather than hidden.

### Cross-user and Storage isolation
- Existing PostgreSQL integration suite exercises two synthetic accounts and checks owner isolation, cross-tenant insert/update/delete denial, document metadata and Storage isolation, and caregiver scope/acceptance/expiry/revocation.
- Added Phase 8 structural checks for RLS coverage, anonymous grants, public function execution, private maintenance access, and private Storage bucket configuration.
- Added synthetic retention tests proving operational metadata expires while medication health records remain untouched.

### Encryption and secrets
- The hosted Supabase project is configured in EU Central (Frankfurt). Supabase-managed transport encryption and at-rest encryption are the platform baseline; TLS/SSL enforcement and key/backup settings still require dashboard-level operational verification.
- Server-only service-role and AI-provider credentials remain in server-side configuration/Vault, not browser code.
- The application does not currently implement per-field client-side encryption for health records. Database/storage platform encryption is not end-to-end encryption: a privileged database operator or compromised server-side credential could access plaintext. Do not describe the application as end-to-end encrypted.
- Supabase Vault is used for the reminder worker secret. It is not being misrepresented as blanket encryption for all health columns.

### Retention policy now implemented
| Data class | Retention |
| --- | --- |
| User health records, dose ledger, medication schedules, appointments, prescriptions, document metadata/files | Until user deletes the record/account, subject to legal obligations and provider backup lifecycle |
| Terminal notification jobs and their attempts | 30 days |
| Inactive Web Push subscriptions | 180 days since last seen |
| AI request metadata audit (no prompt/response text) | 365 days |
| Security audit events | 365 days |
| Pending/processing notification jobs | Not auto-purged |
| Provider backups, platform logs, and copies held by subprocessors | Governed by provider-specific lifecycle; not instantly erased by application deletion |

- Added a daily 03:17 UTC pg_cron job in the hosted project when the cron schema is available. The maintenance function is not callable by API roles.
- Account deletion still cascades the user's records and removes objects in the current private medical-document bucket. Backups and provider logs follow their separate retention schedules.

## Migration and test artifacts
- Migration: supabase/migrations/20261223215509_phase8_security_privacy.sql.
- Tests: supabase/tests/security_phase8.sql.
- CI: database workflow now runs Phase 8 security and retention tests after the cross-tenant suite.
- Retention function: private.purge_expired_operational_data().

## Known warnings and external acceptance gates
1. Leaked-password protection remains disabled in Supabase Auth. The available project connector cannot change this Auth dashboard setting. Enable it manually in Supabase Dashboard → Authentication → Settings → Password Security → Leaked password protection. This is a release follow-up, not silently marked complete.
2. Nine authenticated-callable SECURITY DEFINER functions remain in the Supabase security advisor. They are required by current RPC/worker paths and retain explicit identity/ownership checks and fixed search paths. Keep monitoring and reduce this surface as architecture permits.
3. Live two-account browser/device acceptance remains pending. The automated database suite is synthetic and cannot prove the complete OAuth, browser, device, and Storage UX.
4. Encryption settings need owner-side verification. Confirm SSL enforcement, backup access/retention, and project key-management settings in the dashboard. Field-level/E2E encryption is not implemented.
5. Legal identity, monitored privacy contact, GDPR lawful basis/special-category condition, subprocessor register, and DPIA/legal review remain pre-public-launch requirements.

## Exit assessment
Implementation and automated controls for Phase 8 are in place once the migration, CI checks, and hosted retention job are verified after merge. The project is not certified production-ready and must not accept real health data until the external gates above are closed.

## Deployment record
PR #33 merged to main with squash commit f6c69701e306900cf61313f9a915c6ef3f65a6be. Hosted migration version 20261223215509 (phase8_security_privacy) is applied. The daily pg_cron job wanger-medtrack-operational-data-retention is active at 03:17 UTC. Hosted verification returned zero anon SELECT grants on public tables, zero anon EXECUTE grants on public functions, no API-role access to the private schema or retention function, and zero rows currently eligible for the four retention rules. PostgreSQL CI passed migration replay, cross-tenant/sharing tests, Phase 8 security/retention tests, AI quota, DST, reminder snooze, and native AlarmKit tests. PR quality CI passed dependency audit, lint, typecheck, unit tests, production build, Deno security tests, and Edge Function type-check on the preceding PR head. The follow-up last_seen_at worker update was included in the merge; confirm the post-merge main CI run before treating all latest-source checks as green. The post-deployment Supabase advisor still reports nine authenticated-callable SECURITY DEFINER warnings and leaked-password protection disabled. PR #34 (`02bd2017e3b89f2f9991e3e3441e5d8f0db0e3ce`) aligned the repository migration filename with hosted history. A hosted synthetic transaction then verified that two authenticated users each see only their own synthetic medication, anon cannot SELECT from public.medications, and the transaction leaves no synthetic rows behind.
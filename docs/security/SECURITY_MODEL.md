# Security and Privacy Model

## Data classification
- Public: product documentation and static assets.
- Account: profile and preferences.
- Sensitive health: medications, dose history, records, measurements, appointments, prescriptions, document metadata/files, and deliberately submitted AI context.
- Operational metadata: notification delivery state, push subscription credentials, AI usage metadata, and security audit events.
- Secrets: OAuth secrets, database credentials, signing keys, AI provider keys, and worker credentials.

## Identity and authorization
- Supabase Auth with Google OAuth and exact redirect allowlists.
- Every application table in the exposed public schema has RLS enabled.
- Owner access is bound to auth.uid(); UPDATE policies use both USING and WITH CHECK.
- Caregiver access requires an accepted, unexpired, non-revoked grant and an exact read scope. It is not a general account membership.
- Medical documents use a private Storage bucket and owner-folder checks; caregiver document reads require the matching documents:read grant.
- Anonymous direct grants on public application tables/sequences and anonymous execution of public-schema functions are revoked.
- Default privileges for objects created by postgres are least-privilege: new public tables, sequences, and functions require explicit grants. New public functions do not inherit PUBLIC EXECUTE.
- SECURITY DEFINER RPCs are limited to authenticated or server roles as required, use fixed search paths, and check caller identity/ownership. They remain a monitored risk surface, not an exemption from review.
- No service-role or AI-provider key is present in browser-exposed environment variables.

## Encryption and secrets
- Supabase-managed TLS for client/API transport and platform encryption at rest are the infrastructure baseline.
- SSL enforcement, project key management, backup access, and retention settings require verification in the Supabase dashboard.
- Supabase Vault stores the reminder worker secret.
- Health-record columns are not currently encrypted individually by an application-managed key. This system is not end-to-end encrypted; privileged database/server access can process plaintext.
- Never put health data, access tokens, or secrets in URLs, client error telemetry, analytics, or ordinary application logs.

## Retention and deletion
- Health records and user-authored dose history are retained until user-initiated deletion, subject to legal obligations and provider backup lifecycle.
- Terminal notification jobs: 30 days.
- Inactive push subscriptions: 180 days since last_seen_at.
- AI request metadata and security audit events: 365 days. AI prompts and responses are not stored in the usage audit.
- Pending/processing notification jobs are never removed by the retention task.
- A daily restricted maintenance function enforces operational retention. API roles cannot invoke it.
- Account deletion removes current medical-document objects before deleting the Auth user and cascading database records. Provider backups, logs, already-issued signed URLs, and copies previously downloaded by another party are outside instant application deletion.

## User rights and privacy
Clear privacy notice and purpose limitation; data minimization and retention schedule; export and deletion workflows; explicit consent for sharing and optional AI processing; revocation of caregiver access; documented subprocessors and data locations. Assess GDPR special-category data requirements and any required DPIA before public launch.

## Threat model
Cross-tenant access, leaked client secrets, malicious file uploads, account takeover, insecure signed URLs, notification disclosure on lock screens, prompt injection in uploaded records, AI data leakage, and abuse of public endpoints.

## Release blockers
Public launch is blocked by unresolved critical/high security issues, failed RLS isolation tests, exposed secrets, untested deletion/export, unverified SSL/backup settings, leaked-password protection not enabled, or unclear legal basis for processing health data.

## Incident response
Document detection, containment, credential rotation, user notification assessment, recovery, and post-incident review before production launch.

# Security and Privacy Model

## Data classification
- Public: product documentation and static assets.
- Account: profile and preferences.
- Sensitive health: medications, dose history, records, measurements, appointments, and AI context.
- Secrets: OAuth secrets, database credentials, signing keys, AI provider keys.

## Controls
- Supabase Auth with Google OAuth and exact redirect allowlists.
- RLS on every exposed user-data table; deny by default.
- Server-side secrets only; no service-role or AI keys in browser-exposed environment variables.
- Private storage buckets and authorization before signed URL issuance.
- Least-privilege Edge Function roles.
- Rate limits and abuse protection for authentication, AI, and write endpoints.
- Secure session handling and account/device management.
- Dependency scanning, secret scanning, and CI security checks.
- No health data in URLs, client error telemetry, analytics, or ordinary logs.

## User rights and privacy
Clear privacy notice and purpose limitation; data minimization and retention schedule; export and deletion workflows; explicit consent for sharing and optional AI processing; revocation of caregiver access; documented subprocessors and data locations. Assess GDPR special-category data requirements and any required DPIA before public launch.

## Threat model
Cross-tenant access, leaked client secrets, malicious file uploads, account takeover, insecure signed URLs, notification disclosure on lock screens, prompt injection in uploaded records, AI data leakage, and abuse of public endpoints.

## Release blockers
Public launch is blocked by unresolved critical/high security issues, failed RLS isolation tests, exposed secrets, untested deletion/export, or unclear legal basis for processing health data.

## Incident response
Document detection, containment, credential rotation, user notification assessment, recovery, and post-incident review before production launch.

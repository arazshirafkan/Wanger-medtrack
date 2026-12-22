# Test Strategy

## Automated frontend checks
- ESLint
- TypeScript project check
- Vitest domain and rendering tests
- Production Vite build
- Deno type-check for all Supabase Edge Functions
- Deterministic AI safety-policy regression tests
- npm dependency audit

## Database integration checks
Run only against a disposable local/test Supabase database:
- RLS owner isolation and cross-tenant read/write denial for every health-data table, including medical conditions.
- Validated medication RPC and immutable schedule versions.
- Idempotent dose occurrence generation.
- Append-only dose events and same-occurrence correction checks.
- Caregiver scope, expiry, and read-only access.
- Account deletion cascades through health data and grants.
- Private Storage object authorization and signed URL expiry.
- Anonymous-role denial and caregiver expiry/revocation visibility checks.
- DST gap/overlap behavior.

## Browser acceptance checks
- Google OAuth sign-in, callback, session restoration, and sign-out.
- Responsive layout at mobile, tablet, and desktop breakpoints.
- Keyboard navigation, screen-reader labels, focus visibility, and contrast.
- Document upload/download/delete and account deletion.
- Web Push permission, subscription, quiet hours, and notification click routing.
- AI consent toggle, provider unavailable behavior, blocked requests, and output safety.

## Release evidence
Every phase report should include commit/PR references, CI run IDs, manual test evidence, known limitations, and explicit external setup dependencies. Never mark live database features verified based only on static code or frontend CI.

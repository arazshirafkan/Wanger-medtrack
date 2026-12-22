# ADR-0002: Zero-cost hosting and backend baseline

- Status: Accepted for initial launch, subject to provider-account setup and quota verification.
- Date: 2026-12-23

## Context

The Supabase organization has two active free projects. Creating a third free project was rejected because the account is at its two-project limit. The existing projects belong to other Wanger work and must not be repurposed for health data. A paid Supabase plan is outside the zero-cost requirement.

## Decision

Target this free-tier architecture:

| Concern | Provider | Free allowance / boundary |
|---|---|---|
| Static frontend | Cloudflare Pages | 500 builds/month; one concurrent build; 20,000 files/site |
| API and scheduled workers | Cloudflare Workers Free | 100,000 requests/day across Workers; 10 ms CPU/request |
| PostgreSQL | Neon Free | 100 CU-hours/project/month, 1 GB storage/project, 5 GB public egress/project/month |
| Authentication | Neon Managed Better Auth | Up to 60,000 monthly active users/project on Free |
| Private documents | Cloudflare R2 | 10 GB-month storage, 1 million Class A and 10 million Class B operations/month |

This is a usage-limited free deployment, not unlimited capacity. Provider quotas can change. Quota exhaustion must produce a safe degraded mode, never silent paid usage.

## Mandatory cost controls

1. No paid plan, paid add-on, custom paid domain, or overage billing without separate explicit approval.
2. Keep usage alerts enabled and automatic paid upgrades disabled.
3. AI provider calls are disabled by default. The zero-cost baseline uses deterministic, non-diagnostic assistance only.
4. Notifications use scheduled Workers and Web Push. No paid email/SMS service is included.
5. On quota exhaustion, defer non-critical jobs and show service status rather than incurring cost.
6. Keep PostgreSQL, JSON/CSV export, and object storage portable.
7. Do not use any existing Wanger Couples Supabase project for health data.

## Security migration

The current Supabase runtime depends on Supabase Auth, auth.uid(), Storage policies, and Edge Functions. It cannot simply be pointed at Neon or Cloudflare.

- Verify every session server-side through Neon Managed Better Auth; derive user identity only from the verified session.
- Put database access behind a typed Worker repository/service layer. Every user-owned query must constrain by the verified session user ID.
- Add composite owner foreign keys and transaction-level authorization checks.
- Use private object storage and short-lived user-scoped signed URLs issued only after authorization.
- Replace Supabase RPCs, cron, and Edge Functions with Worker routes and scheduled handlers.
- Port two-user isolation tests for every table, document operation, caregiver scope, and account deletion before accepting live health data.

## Migration sequence

1. Build the Cloudflare Worker API skeleton and Neon schema in a separate branch.
2. Configure Neon Managed Better Auth and verify login/session/JWKS behavior.
3. Port repositories and transactional medication/dose workflows.
4. Port private documents to private object storage.
5. Port scheduled reminders and retain AI disabled by default.
6. Run behavior, ownership, privacy, and migration tests against the new backend.
7. Switch frontend only after CI and deployment smoke tests pass.
8. Remove Supabase-specific runtime dependencies only after the replacement is verified.

## Sources

- [Cloudflare developer platform pricing](https://www.cloudflare.com/plans/developer-platform-pricing/)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Neon plans and quotas](https://neon.com/docs/introduction/plans)
- [Neon Managed Better Auth](https://neon.com/auth)
- [Cloudflare Workers to Neon](https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/)

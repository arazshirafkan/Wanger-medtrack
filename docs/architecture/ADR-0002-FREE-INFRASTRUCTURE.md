# ADR-0002: Zero-cost hosting and backend baseline

- Status: Accepted for the initial public launch, subject to provider-account setup and quota verification.
- Date: 2026-12-23
- Decision owner: Project owner

## Context

The Supabase organization currently has two active free projects and the provider rejected creation of a third free project. The existing projects belong to other Wanger work and must not be repurposed for health data. A paid Supabase plan is outside the product's zero-cost requirement.

## Decision

Use a provider-neutral application architecture and target the following free-tier baseline:

| Concern | Initial provider | Free allowance / boundary |
|---|---|---|
| Static frontend and CI deploy | Cloudflare Pages | Free plan: 500 builds/month; one concurrent build; 20,000 files/site |
| API and scheduled workers | Cloudflare Workers Free | 100,000 requests/day across Workers; 10 ms CPU/request |
| PostgreSQL | Neon Free | 100 CU-hours/project/month, 1 GB storage/project, 5 GB public egress/project/month |
| Authentication | Neon managed Better Auth | Included free allowance up to 60,000 MAU according to Neon plan documentation |
| Private documents | Cloudflare R2 | 10 GB-month storage, 1 million Class A and 10 million Class B operations/month |

This is a usage-limited free deployment, not a promise of unlimited production capacity. Provider quotas can change. The application must expose quota/health status and fail safely when limits are reached.

## Mandatory cost controls

1. Do not enable a paid plan, paid add-on, custom paid domain, or overage billing without a separate explicit approval.
2. Keep provider billing/usage alerts enabled where available.
3. Configure hard usage caps and disable automatic paid upgrades.
4. Keep AI provider integration disabled by default. No paid model calls in the free baseline; use deterministic local/domain assistance until a free provider is deliberately evaluated.
5. Notifications use Cloudflare Workers scheduled triggers and Web Push. No paid email/SMS provider is included.
6. If a free quota is exhausted, defer non-critical jobs and show a clear degraded-service state rather than silently incurring cost.
7. Keep exports portable: PostgreSQL-compatible schema, JSON/CSV export, and object-storage abstraction.

## Security implications

The current Supabase implementation relies on Supabase Auth JWT claims, auth.uid(), Supabase Storage policies, and Edge Functions. These cannot simply be pointed at Neon or Cloudflare. The migration must replace them as one security boundary:

- Use Better Auth sessions, verify every request server-side, and derive the user ID only from the verified session.
- Put all database access behind a typed Worker repository/service layer. Every user-owned query must constrain by the verified session user ID.
- Add composite owner foreign keys and transaction-level authorization checks.
- Use private R2 buckets and short-lived, user-scoped signed URLs issued only after authorization.
- Replace Supabase RPCs, cron, and Edge Functions with Worker routes and scheduled handlers.
- Add two-user isolation tests for every table, document operation, caregiver scope, and account deletion before any live health data is accepted.

No production data may be migrated from or stored in another Wanger product's Supabase project.

## Migration plan

1. Keep the existing Supabase adapter isolated while the free backend is built.
2. Add Neon schema and Better Auth integration in a separate branch.
3. Port the data repositories and transactional workflows.
4. Port private document storage to R2.
5. Port scheduled reminders and AI gateway to Workers, with AI disabled by default.
6. Run the same security and behavior suite against the new backend.
7. Switch the app only after clean-install CI, migration tests, ownership tests, and deployment smoke tests pass.
8. Remove Supabase-specific runtime dependencies only after the replacement is verified.

## Sources

- Cloudflare developer platform pricing: https://www.cloudflare.com/plans/developer-platform-pricing/
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Neon plans: https://neon.com/docs/introduction/plans
- Cloudflare D1 pricing is not selected; Neon is retained because the existing schema is PostgreSQL-oriented: https://developers.cloudflare.com/d1/platform/pricing/

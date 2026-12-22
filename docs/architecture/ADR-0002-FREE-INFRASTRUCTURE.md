# ADR-0002: Cloudflare + Neon alternative deployment

- Status: **Not adopted; deferred**
- Date: 2026-12-23
- Decision owner: Project owner

## Context

A proposed move from Supabase to Cloudflare Workers, Neon, and R2 was based on the assumption that the connected Supabase account had already exhausted its free-project allowance.

That assumption was not supported by the connected account check: the linked Supabase organization is on the Free plan and currently shows one active project. Supabase documents two active Free projects per owner/admin account, subject to the organization-member quota rules. The actual ability to create another project must still be confirmed during project provisioning.

The existing application already uses Supabase Auth, PostgreSQL RLS, Storage policies, Edge Functions, and tested security-definer RPCs. Replacing those services would require rebuilding and revalidating the entire security boundary. A provider migration is not justified while a dedicated Supabase project remains available.

## Decision

Keep Supabase as the current backend target. Do not migrate the application to Neon, Better Auth, Cloudflare Workers, or R2 as part of the current release.

The existing Supabase project used by another Wanger product must not be reused for MedTrack. A separate MedTrack project is required.

A Free Supabase project may be used for development and staging only. It is not approved for real health data or public production use because the Free plan has no automatic database backups and projects may pause after seven days of low activity. Before production, select a plan with automatic backups and no inactivity pausing, or provide an independently tested backup/restore and availability strategy.

## Reconsider this decision if

1. Supabase account-wide project quota prevents creation of a dedicated MedTrack project.
2. The required production plan or expected usage is outside the approved budget.
3. A future provider comparison demonstrates a materially safer or more reliable alternative.

Any future migration must preserve PostgreSQL ownership constraints, verified-session authorization, private document storage, append-only dose history, caregiver access scopes, account deletion, export, and the complete two-user isolation test suite. No live health data may be migrated until the replacement passes those tests.

## Current Supabase plan references

- [Supabase plans and pricing](https://supabase.com/pricing)
- [Free project limits and organization billing](https://supabase.com/docs/guides/platform/billing-on-supabase)
- [Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Database backups](https://supabase.com/docs/guides/platform/backups)

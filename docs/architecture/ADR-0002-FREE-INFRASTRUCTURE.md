# ADR-0002: Dedicated Supabase backend for the zero-cost launch

- Status: Accepted
- Date: 2026-12-23
- Decision owner: Project owner

## Context

The project owner requires a zero-cost launch and explicitly approved deleting an unused Supabase project slot rather than moving health data into another Wanger product. A dedicated Supabase Free project was provisioned for MedTrack. No paid plan, paid add-on, custom paid domain, or overage billing is approved.

## Decision

Use the dedicated Supabase project `wanger-medtrack` in `eu-central-1` for Auth, PostgreSQL, Row Level Security, private Storage, and Edge Functions. Use GitHub Pages on its free `github.io` origin for the static frontend. Keep the frontend provider-neutral behind data adapters where practical.

The current Supabase project reference is `qjuqhticwgpmpcibtxam`. Never reuse Wanger Couples or another Wanger product's backend for health data.

## Cost and quota controls

1. Stay on the Supabase Free plan. Do not enable billing, paid add-ons, paid domains, overage, or automatic upgrades without separate explicit approval.
2. A quoted $0/month plan price is not a guarantee of unlimited usage or uninterrupted availability. Monitor quotas and pause non-critical work before incurring charges.
3. Keep AI disabled by default. Do not configure a paid AI provider or make paid model calls without a separate explicit decision.
4. Do not use paid email/SMS. Web Push is opt-in and best-effort.
5. When quotas are exhausted, fail safely and explain degraded functionality. Never silently incur cost.
6. Maintain portable JSON/CSV exports and documented recovery procedures.

## Security boundary

- All exposed user-owned tables require RLS and least-privilege grants.
- Never expose service-role keys, OAuth client secrets, VAPID private keys, or worker credentials to browser code or Git.
- Medical documents remain in a private Storage bucket with user-scoped paths and short-lived signed URLs.
- Caregiver access is explicit, scoped, expiring, and revocable.
- Dose events are user-reported audit events; no status is inferred as proof of ingestion.
- AI may explain general terms, summarize user-selected context, and prepare clinician questions. It must not diagnose, prescribe, calculate doses, or advise on missed/late/duplicated doses.
- Do not enter real health information until Google OAuth, live two-user isolation, private Storage, backup/restore, and privacy/security release gates are verified.

## Provisioning record

- Dedicated Supabase project created and reported `ACTIVE_HEALTHY`.
- Seven ordered database migrations are recorded by Supabase.
- The three Edge Functions `ai-assistant`, `delete-account`, and `process-reminders` are deployed.
- `ai-assistant` and `delete-account` require JWT verification. `process-reminders` has gateway JWT verification disabled and must validate its separate worker secret.
- No Edge Function secrets, Google OAuth provider credentials, VAPID key pair, recurring scheduler, or GitHub Pages site configuration have been confirmed. Function deployment does not mean these services are operational.
- Supabase security advisor currently reports no critical findings and warns about seven authenticated-callable SECURITY DEFINER functions plus ten multiple-permissive-policy performance findings. These findings require review; they are not represented as a clean security audit.

## Release gates still outstanding

1. Configure Google OAuth client and exact Supabase redirect allowlist.
2. Configure server-side function secrets using the Supabase dashboard. Keep AI disabled unless an explicitly approved provider/key is supplied.
3. Generate and configure VAPID keys; configure the recurring reminder scheduler with a separate worker secret.
4. Configure GitHub Pages to use GitHub Actions and set only public browser variables as repository variables.
5. Run live authenticated two-user RLS and private Storage acceptance tests.
6. Verify account export/deletion, backup/restore, monitoring, accessibility, and privacy/legal review.

## Alternatives considered

- Cloudflare Workers + Neon + R2: deferred. It would require replacing the current Supabase Auth, RLS, RPC, Storage, and Edge Function security boundary. It is not the deployed architecture.
- Reusing another Wanger Supabase project: rejected because health data must remain isolated.
- Paid managed infrastructure: rejected for the initial launch because zero cost is a hard requirement.

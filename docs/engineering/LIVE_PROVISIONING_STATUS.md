# Live Provisioning Status

Updated: 2026-12-23

This document records live provider state separately from code and CI status.

## Supabase

- Dedicated project: `wanger-medtrack`, region `eu-central-1`, reference `qjuqhticwgpmpcibtxam`.
- Latest provider status observed: `ACTIVE_HEALTHY`.
- Seven migrations are recorded as applied by Supabase.
- The three Edge Functions are deployed:
  - `ai-assistant`: JWT verification enabled.
  - `delete-account`: JWT verification enabled.
  - `process-reminders`: gateway JWT verification disabled; the handler checks a separate worker bearer secret.
- Critical security advisor findings: none observed at the last check.
- Warnings: seven authenticated-callable SECURITY DEFINER functions and ten multiple-permissive SELECT policy findings.
- Deployed functions are not operational until their required secrets and provider configuration are supplied.

## GitHub

- Main branch CI: success on the observed commit.
- Database security tests: success on the observed commit.
- GitHub Pages deployment: failed before build because the Actions token cannot create the Pages site (`Resource not accessible by integration`). The repository owner must enable Pages in Settings → Pages and select GitHub Actions.
- The current frontend build workflow reads public variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_VAPID_PUBLIC_KEY`. These are not populated in the observed workflow run.

## Required account-owner configuration

- Google OAuth web client ID/secret and exact redirect URLs.
- Supabase Edge Function secrets: service-role key, anon key, exact app origin, and the reminder worker secret.
- VAPID key pair and scheduler.
- GitHub Pages site enablement and public repository variables.

Do not put secrets in GitHub source, frontend variables, issues, or chat. Do not use real health information until live two-user authorization and private document acceptance tests pass.

## Cost guardrail

The project owner approved free-tier infrastructure only. No paid plan, add-on, billing upgrade, overage, paid AI calls, paid email/SMS, or paid domain is authorized. If a free quota is exhausted, degrade safely rather than incur a charge.

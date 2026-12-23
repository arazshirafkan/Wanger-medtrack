# Operational Activation Phases 1–3 — Closure Record

Updated: 2026-12-23

This document tracks the operational activation sequence agreed for Wanger MedTrack. It is separate from the product-development roadmap phases in `ROADMAP.md`.

## Phase 1 — Accounts and access

**Status: completed for project provisioning and baseline access controls.**

Verified against the connected Supabase project:
- Project `wanger-medtrack` (`qjuqhticwgpmpcibtxam`) is `ACTIVE_HEALTHY` in `eu-central-1`.
- All 7 repository migrations are present in the live migration history.
- All 18 application tables in the `public` schema have RLS enabled.
- The `medical-documents` Storage bucket exists, is private, and limits uploads to 20 MiB and PDF/JPEG/PNG/WebP.
- The connected Supabase organization contains the dedicated MedTrack project; no second project was created.
- The seven application SECURITY DEFINER RPCs reviewed for this phase have explicit `auth.uid()` checks and the observed ACL grants execution to `authenticated` and `service_role`, not `anon`. They remain in the broader security-audit backlog because the Supabase advisor flags authenticated execution.

**Not a production-security certification:** the remaining Supabase security findings, backup/restore validation, and two-user live RLS acceptance remain release gates. Do not enter real health information yet.

## Phase 2 — Publication and domain

**Status: deployment pipeline completed; owner-confirmed Pages source configuration.**

- The repository owner confirmed GitHub Pages **Source = GitHub Actions** was already configured.
- The deployment workflow completed successfully on `main`, commit `77ff0adce7a084842127cfc8c241517808901a78`.
- The build, production-artifact checks, Pages artifact upload, and deploy job all passed.
- The production build uses the `/wanger-medtrack/` base path and emits the manifest and favicon.

The connected GitHub integration does not expose the Pages settings endpoint, and the web reader could not fetch the deployed site. Therefore the successful GitHub deployment is verified, but a fresh browser smoke test of the public URL and its assets is not independently recorded here.

## Phase 3 — Authentication

**Status: Google provider and Supabase OAuth account creation verified; public OAuth release still gated.**

- The application uses Supabase Auth with Google and PKCE.
- The callback handler manually exchanges the authorization code, handles errors, and avoids duplicate exchange under React StrictMode.
- The live Supabase Auth database currently contains 3 Google identity records. This confirms successful Google-provider identity creation in the project.
- The production redirect is the GitHub Pages app URL; local development uses the same local origin that created the PKCE verifier.

**Remaining release checks:**
1. The last recorded Google OAuth consent-screen state was **Testing**. The account owner must verify the current state and publish the OAuth app to **In production** before unrestricted public sign-in. If it remains in Testing, only configured test users can authenticate.
2. Confirm Supabase Auth URL Configuration contains the production Site URL and exact production redirect URL, plus localhost only if local testing is needed. Google provider identity records prove that OAuth has worked for existing users, but do not prove the full allowlist is correct for every deployment.
3. Complete one fresh browser test from the published app: sign in with Google, land back on the MedTrack app, confirm the signed-in state survives a refresh, then sign out. No secret or token should be copied into chat.

## Evidence

- Latest CI: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51301203431
- Latest database security tests: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51301203332
- Latest Pages deployment: https://github.com/arazshirafkan/wanger-medtrack/actions/runs/51301203194
- Supabase project: `qjuqhticwgpmpcibtxam`

## Final closure decision

- Phase 1: closed for provisioning and baseline account/access setup.
- Phase 2: closed for Pages configuration as owner-confirmed and for automated deployment.
- Phase 3: Google OAuth integration is operational for existing Google identities, but public authentication is not fully closed until the consent-screen audience and one fresh browser sign-in/session-refresh/sign-out cycle are verified.

The application remains unsuitable for real health data until the separate security, backup/restore, and production-readiness gates are completed.

# Google OAuth Setup and Verification

Wanger MedTrack uses Supabase Auth with the Google provider and the PKCE authorization-code flow.

## Provisioned configuration
- A dedicated Supabase project is active: `qjuqhticwgpmpcibtxam`.
- The Google provider is enabled in the Supabase project.
- The Google OAuth client is configured with the Supabase callback URL:
  `https://qjuqhticwgpmpcibtxam.supabase.co/auth/v1/callback`
- The production app origin is `https://arazshirafkan.github.io`.
- The production app redirect is `https://arazshirafkan.github.io/wanger-medtrack/`.
- Local development uses `http://localhost:5173` and returns to the same local origin that created the PKCE verifier.
- The live Supabase Auth database contains Google identity records, confirming that the provider has completed successful identity creation.

## Account-owner checks before public release
1. In Google Cloud Console → Google Auth Platform → Audience, verify the publishing status. The last recorded state was **Testing**. If it is still Testing, publish the app to **In production** before allowing unrestricted public sign-in.
2. In Supabase Dashboard → Authentication → URL Configuration, verify:
   - Site URL: `https://arazshirafkan.github.io/wanger-medtrack/`
   - Redirect URL allowlist includes the exact production redirect above.
   - Add `http://localhost:5173/` only when local development is required.
3. In Google Cloud Console → Authorized JavaScript origins, retain `https://arazshirafkan.github.io` and add localhost only for local testing.
4. Confirm the Authorized redirect URI is exactly the Supabase callback above.
5. Complete a fresh browser test from the published app: Google sign-in, return to MedTrack, verify signed-in state after refresh, then sign out.

## Security notes
- The Google Client Secret belongs only in the Supabase provider configuration. Never put it in a `VITE_*` variable or commit it to GitHub.
- The Supabase publishable key is intended for browser use, but it is safe only when all exposed tables have correct RLS policies and least-privilege grants.
- Never expose a Supabase secret/service-role key in the browser.
- The app uses PKCE and browser session persistence. Persistent browser storage does not protect against same-origin XSS.
- Use HTTPS for production and exact redirect allowlists. Avoid wildcard redirect URLs.
- The Google consent screen should request only basic identity scopes. No Google Drive, Gmail, contacts, or unrelated scopes are needed.

## Current implementation boundary
The frontend initiates Google OAuth through Supabase and exchanges the PKCE authorization code in the app callback handler. This is operational for existing Google identities. Public launch remains gated on confirming Google OAuth publishing status and completing the fresh browser end-to-end test. Live RLS, Storage, backup/restore, and independent privacy/security acceptance remain separate release gates.

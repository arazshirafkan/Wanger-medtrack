# Google OAuth Setup

This application uses Supabase Auth with the Google provider and the PKCE flow.

## Required account-owner setup

1. Create a dedicated Supabase project for Wanger MedTrack. Do not reuse the existing Wanger Couples projects.
2. In Google Cloud Console, create an OAuth client with application type **Web application**.
3. Add the MedTrack website origin to Authorized JavaScript origins. For local development, add `http://localhost:5173`.
4. Add the Supabase callback URL to Authorized redirect URIs:
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
5. In Supabase Dashboard → Authentication → Sign In / Providers → Google, enable Google and enter the Google Client ID and Client Secret.
6. In Supabase Auth URL Configuration, set the Site URL to the deployed app origin and add exact redirect URLs for the deployed app and local development.
7. Add the public project URL and publishable key to the GitHub Pages build environment:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`

## Security notes

- The Google Client Secret belongs only in the Supabase provider configuration. Never put it in a `VITE_*` variable or commit it to GitHub.
- The Supabase publishable key is intended for browser use, but it is safe only when all exposed tables have correct RLS policies and least-privilege grants.
- Never expose a Supabase secret/service-role key in the browser.
- The app uses PKCE and sessionStorage for browser session storage. This reduces persistence across browser restarts but does not protect against same-origin XSS.
- Use HTTPS for production and exact redirect allowlists. Avoid wildcard redirect URLs.
- The Google consent screen should request only basic identity scopes. No Google Drive, Gmail, contacts, or unrelated scopes are needed.

## Current implementation boundary

The React app can initiate Google OAuth after valid public Supabase configuration is supplied. The database migration is still pending application to a dedicated project, and the live RLS isolation test suite must pass before production data entry is enabled.

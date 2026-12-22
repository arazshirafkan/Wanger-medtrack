# Free backend migration: API worker

This directory is the implementation boundary for the planned Cloudflare Workers + Neon backend.

## Runtime contract

- Worker receives all authenticated API requests.
- Verify Neon Managed Better Auth session/JWT server-side before accessing user data.
- The authenticated user ID comes only from verified claims; never accept owner IDs from request bodies as authorization.
- Use the Neon serverless Postgres driver or Cloudflare Hyperdrive according to the final Worker runtime.
- All SQL must be parameterized and owner-scoped. Multi-step writes use database transactions.
- Store medical document bytes in a private object bucket. Never return public object URLs.
- Scheduled reminders must be idempotent and must never infer that a dose was taken.
- AI is disabled by default in the free baseline.

## Environment bindings

- DATABASE_URL: Neon pooled PostgreSQL connection string.
- NEON_AUTH_JWKS_URL: JWKS URL from the Neon Auth project.
- OBJECT_BUCKET: private object-storage binding.
- APP_ORIGIN: exact frontend origin for CORS.
- VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY: optional Web Push credentials; private key is a Worker secret.

No credentials belong in this repository. Local examples must use placeholders only.

## Implementation gates

Do not wire the frontend to this worker until:
1. session verification has positive and negative tests;
2. two-user row isolation tests pass for every repository;
3. migration and rollback tests pass;
4. private object access tests pass;
5. CI checks the Worker build and tests;
6. production secrets and trusted domains are configured.

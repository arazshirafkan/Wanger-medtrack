# Encrypted Off-site Backup and Restore

## Current platform limitation

The project is on the Supabase Free plan. Supabase does not provide scheduled project backups on Free; the owner must maintain independent off-site exports. The workflow in `.github/workflows/backup.yml` is configured for the private Cloudflare R2 destination and GitHub Actions credentials. It remains disabled (`BACKUP_ENABLED=false`) until CI validation, a real encrypted upload, and a staging restore drill have passed.

This workflow exports PostgreSQL roles, schema, and application data with the Supabase CLI, plus objects from every Supabase Storage bucket and a bucket/object manifest. It encrypts the archive client-side with age before uploading to a private Cloudflare R2 bucket through its S3-compatible API.

**Coverage gaps:** Supabase CLI database dumps exclude managed `auth` and `storage` schemas. The Storage API export backs up bucket objects, not all managed Storage database internals. Auth users, password hashes, identity-provider state, MFA factors, and active sessions are not recoverable from these dumps. Recreating accounts may require users to sign in again or complete account recovery. This is not a full-project point-in-time image.

The archive contains sensitive health information. Never upload plaintext dumps or archives to GitHub artifacts, repository files, public buckets, or ordinary chat messages.

## One-time owner configuration

### 1. Create a private Cloudflare R2 bucket

1. Open Cloudflare Dashboard → **Storage & databases → R2 Object Storage**.
2. Complete the R2 subscription activation if prompted. R2 has a monthly free allowance, but Cloudflare requires R2 to be activated before issuing S3 credentials.
3. Create a bucket named, for example, `wanger-medtrack-backups`. Use the default jurisdiction/location unless you specifically need a jurisdiction-restricted bucket; jurisdiction-specific buckets require their matching S3 endpoint.
4. Keep the bucket private. Do not enable public access or an `r2.dev` public URL.
5. Keep the bucket in Standard storage to use the monthly free tier. Consider a lifecycle/retention policy only after deciding how many recovery points are required.

R2's S3 endpoint is `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; the AWS CLI region is `auto`. R2 automatically encrypts stored objects at rest. The workflow additionally encrypts the complete archive client-side with age before upload.

### 2. Create a narrowly scoped R2 API token

In R2 Overview → **Manage R2 API Tokens** → create an API token:
- Permission: **Object Read & Write**.
- Scope: **Apply to specific buckets only**, selecting only the backup bucket.
- Do not grant Admin Read & Write or account-wide access.
- Copy the Access Key ID and Secret Access Key immediately. Cloudflare does not show the secret again.

These credentials are for the S3-compatible R2 API. They are not your general Cloudflare Global API key. Store them only as GitHub Actions secrets.

### 3. Add GitHub Actions variables

Repository Settings → Secrets and variables → Actions → Variables:

| Variable | Value |
|---|---|
| `BACKUP_ENABLED` | Leave unset/false until every setting is verified; set to `true` only when ready |
| `SUPABASE_URL` | `https://qjuqhticwgpmpcibtxam.supabase.co` |
| `BACKUP_AGE_RECIPIENT` | Public age recipient beginning with `age1` |
| `R2_ACCOUNT_ID` | Cloudflare account ID shown in the R2 S3 endpoint |
| `R2_BUCKET` | Exact private R2 bucket name |
| `R2_PREFIX` | Optional object prefix, e.g. `wanger-medtrack` |

### 4. Add GitHub Actions secrets

Repository Settings → Secrets and variables → Actions → Secrets:

| Secret | Value |
|---|---|
| `SUPABASE_DB_URL` | Supabase Session pooler PostgreSQL URI (IPv4-compatible), including the database password. The GitHub-hosted runner cannot reach this project's IPv6-only direct endpoint. Copy the URI from Supabase Connect → Session pooler; URL-encode special characters in the password. |
| `SUPABASE_SERVICE_ROLE_KEY` | Current Supabase service-role/secret key, server-side only |
| `R2_ACCESS_KEY_ID` | Access Key ID from the bucket-scoped R2 token |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key from the bucket-scoped R2 token |

Use a dedicated age keypair. Store only its **public recipient** in GitHub Variables. Keep the **private identity** offline in at least two secure locations, separate from R2 and GitHub. Without that private identity, encrypted backups cannot be decrypted. Never put it in this repository or GitHub Actions.

### 5. Retention and access

R2 bucket access is private by default. Keep the API token scoped to this bucket and rotate it if exposed. Configure a retention/lifecycle policy that matches your recovery requirements. Do not assume a retention policy exists automatically. Consider bucket versioning or a separate immutable copy if protection from accidental deletion or compromised credentials is required; verify the exact R2 feature and cost before enabling it.


### Database connectivity note

The safe GitHub Actions preflight confirmed that the current direct database endpoint resolves to IPv6 and the hosted runner reports `Network is unreachable`. Replace the existing `SUPABASE_DB_URL` GitHub Actions secret with the Session pooler URI from Supabase Connect → Session pooler. Do not paste the URI or database password into chat, issues, or logs. The preflight checks connectivity using only `SELECT 1`; it does not export database records.

## Workflow operation

- Every push to `backup/**` runs a safe preflight: it checks that required GitHub settings exist, tests PostgreSQL with `SELECT 1`, verifies Storage API authentication without listing objects, validates the age recipient by encrypting a dummy file, and tests R2 write/read/delete using a temporary non-sensitive object. It does not export production data or create a backup.
- Manual workflow runs default to `preflight`. A real backup requires selecting `backup` and `BACKUP_ENABLED=true`; scheduled runs also require `BACKUP_ENABLED=true`.
- Runs daily at 03:17 UTC when enabled. The workflow does not use GitHub artifact storage.
- Real database and Storage exports are encrypted locally with age before upload.
- Upload uses Cloudflare R2's S3-compatible API with bucket-scoped credentials. R2 applies encryption at rest; client-side age encryption remains the primary protection for the backup contents.
- The workflow fails closed if a required setting is missing.
- The workflow does not delete old backups. Configure and verify an explicit retention policy; do not rely on an undocumented assumption.
- Monitor Actions run history and configure GitHub notifications for failures. A green run means export and upload succeeded, not that restore has been proven.

## Restore drill (staging only)

Never test restoration against production.

1. Create a separate temporary Supabase project in an appropriate region.
2. Download one encrypted archive from the private R2 bucket using the R2 S3 endpoint and read credentials restricted to the backup bucket. Do not add read permissions to the workflow's upload token; use a separate recovery token when needed.
3. Decrypt it using the offline age private identity, then extract it in a restricted environment with encrypted disk and access limited to the recovery operator.
4. Verify the archive contents with `sha256sum -c SHA256SUMS`, then review the SQL files before running them. Restore roles, then schema, then data to the isolated project using PostgreSQL client tools and the target connection string.
5. Recreate required extensions and verify grants/RLS/policies using committed migrations and security tests. Treat the dump as data recovery, not a substitute for reviewed migrations.
6. Re-upload Storage objects to the corresponding buckets using a controlled Storage API process. Verify object counts and each object's SHA-256 value from `storage/manifest.json`.
7. Reconfigure Auth providers, redirect URLs, secrets/Vault values, Edge Functions, Cron jobs, and external integrations separately. Rotate credentials where appropriate.
8. Run RLS two-user tests, Storage ownership checks, login/recovery checks, and application smoke tests.
9. Record elapsed recovery time, missing data, and corrective actions. Only then can the backup be considered restore-tested.

Do not run SQL copied from a backup against production without a separately reviewed change plan.

## Key management checklist

- [ ] Database password stored only as a GitHub Actions secret and rotated if exposed.
- [ ] Service-role key stored only as a GitHub Actions secret; never exposed to browser code.
- [ ] R2 S3 credentials stored only as GitHub Actions secrets and restricted to the backup bucket.
- [ ] age private identity offline and separately backed up.
- [ ] R2 bucket private; no public bucket URL enabled.
- [ ] Retention/lifecycle policy explicitly configured and tested.
- [ ] Supabase SSL enforcement enabled and verified in the dashboard.
- [ ] No plaintext backup committed, logged, or uploaded as a GitHub artifact.
- [ ] Staging restore drill passed and is repeated periodically.

## Owner actions still required

The private R2 bucket, bucket-scoped API token, age recipient, and required GitHub Actions variables/secrets have been configured by the owner. Remaining gates: verify the database connection from GitHub Actions (switch `SUPABASE_DB_URL` to the Supabase Session pooler URI if the direct IPv6 endpoint is unreachable), complete a successful encrypted upload, choose and test a retention policy, verify Supabase SSL enforcement, and pass a staging-only restore drill. Keep `BACKUP_ENABLED=false` until all gates pass and the owner explicitly approves activation.

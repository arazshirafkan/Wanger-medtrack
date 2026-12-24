# Encrypted Off-site Backup and Restore

## Current platform limitation

The project is on the Supabase Free plan. Supabase does not provide scheduled project backups on Free; the owner must maintain independent off-site exports. The workflow in `.github/workflows/backup.yml` is prepared but cannot run successfully until the destination and credentials below are configured.

This workflow exports PostgreSQL custom roles, schema, and application data with the Supabase CLI, plus objects from every Storage bucket and a bucket/object manifest. It encrypts the archive client-side with age before uploading to a private S3 bucket.

**Coverage gaps:** Supabase CLI database dumps exclude managed `auth` and `storage` schemas. The Storage API export backs up bucket objects, not all managed Storage database internals. Auth users, password hashes, identity-provider state, MFA factors, and active sessions are not recoverable from these dumps. Recreating accounts may require users to sign in again or complete account recovery. This is not a full-project point-in-time image.

The archive contains sensitive health information. Never upload plaintext dumps or archives to GitHub artifacts, repository files, public buckets, or ordinary chat messages.

## One-time owner configuration

### 1. Create a private S3 destination

Create a dedicated private S3 bucket in a region you choose. Block all public access. Enable bucket versioning and configure lifecycle rules to expire current objects and noncurrent versions after your chosen retention period (30 days is a starting point), and abort incomplete multipart uploads after 7 days.

Create a narrowly scoped AWS IAM role for GitHub Actions:
- Trust only this GitHub repository and the intended branch/environment.
- Permit `s3:PutObject`, `s3:AbortMultipartUpload`, and `s3:ListMultipartUploadParts` only under the backup object prefix, plus `s3:GetBucketLocation` on the bucket. These are needed for reliable multipart upload handling; AWS documents the required multipart permissions [here](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html).
- Add `s3:ListBucketMultipartUploads` on the bucket only if the selected AWS CLI transfer path needs it; do not grant general `s3:ListBucket`, `s3:GetObject`, or `s3:DeleteObject` access to the workflow role.
- Permit no bucket listing, object download, deletion, or unrelated account access.
- Configure GitHub OIDC. Do not create long-lived AWS access keys.

Restrict the role trust policy for `token.actions.githubusercontent.com` to this repository and branch/environment. The bucket policy should enforce TLS and deny public access.

### 2. Add GitHub Actions variables

Repository Settings → Secrets and variables → Actions → Variables:

| Variable | Value |
|---|---|
| `BACKUP_ENABLED` | Set to `true` only after all required values and the AWS trust policy are verified; leave unset/false beforehand |
| `SUPABASE_URL` | `https://qjuqhticwgpmpcibtxam.supabase.co` |
| `BACKUP_AGE_RECIPIENT` | Public age recipient string generated for the backup encryption key |
| `AWS_BACKUP_ROLE_ARN` | ARN of the narrowly scoped OIDC role |
| `AWS_REGION` | Region of the S3 bucket |
| `BACKUP_S3_BUCKET` | Private bucket name |
| `BACKUP_S3_PREFIX` | Optional prefix, e.g. `wanger-medtrack` |

### 3. Add GitHub Actions secrets

Repository Settings → Secrets and variables → Actions → Secrets:

| Secret | Value |
|---|---|
| `SUPABASE_DB_URL` | Supabase direct or session-pooler PostgreSQL connection string with database password |
| `SUPABASE_SERVICE_ROLE_KEY` | Current Supabase service-role/secret key, server-side only |

Use a dedicated age keypair. Store only its **public recipient** in GitHub Variables. Keep the **private identity** offline in at least two secure locations, separate from S3 and GitHub. Without that private identity, encrypted backups cannot be decrypted. Never put it in this repository or GitHub Actions.

Use GitHub environment protection or an equivalent approval gate before enabling production backups if the repository is shared.

## Workflow operation

- Runs daily at 03:17 UTC and can be started manually from Actions → Encrypted Supabase backup → Run workflow.
- Dumps are encrypted locally with age before upload. The workflow does not use GitHub artifact storage.
- S3 upload uses AWS OIDC and server-side encryption in addition to client-side age encryption.
- The workflow fails closed if a required setting is missing.
- The workflow does not delete old backups. Apply and verify an S3 lifecycle policy; do not rely on an undocumented retention assumption.
- Monitor Actions run history and configure GitHub notifications for failures. A green run means export and upload succeeded, not that restore has been proven.

## Restore drill (staging only)

Never test restoration against production.

1. Create a separate temporary Supabase project in an appropriate region.
2. Download one encrypted archive from the private S3 bucket.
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
- [ ] age private identity offline and separately backed up.
- [ ] AWS role uses OIDC, repository/branch-restricted trust, and least-privilege S3 write access.
- [ ] S3 bucket private, TLS-only, versioned, and has an explicit lifecycle policy.
- [ ] Supabase SSL enforcement enabled and verified in the dashboard.
- [ ] No plaintext backup committed, logged, or uploaded as a GitHub artifact.
- [ ] Staging restore drill passed and is repeated periodically.

## Owner actions still required

Repository changes cannot create cloud credentials, select a storage region/retention policy, or verify dashboard toggles. The owner must create the private S3 destination, age keypair, and OIDC role, then add the listed GitHub variables/secrets. Leave `BACKUP_ENABLED` unset until every other setting is verified; set it to `true` to activate the schedule. The first successful workflow run and a staging restore drill must be observed before this control is marked complete.

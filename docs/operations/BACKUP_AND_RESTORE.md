# Encrypted Off-site Backup and Restore

## Scope and recovery limits

This repository uses a dedicated Supabase Free project and an encrypted off-site export to a private Cloudflare R2 bucket. The export is **not** a full Supabase project image or point-in-time recovery snapshot.

The workflow exports:
- PostgreSQL roles, application schema, and application data through the Supabase CLI.
- Objects in Supabase Storage buckets through the Storage API, with per-object SHA-256 values and a bucket/object manifest.
- A SHA-256 list for the exported files.

It then creates a tar archive, encrypts it client-side with age, uploads only the encrypted archive to R2, and checks the uploaded object's size.

**Not included:** Supabase-managed `auth` and `storage` database schemas, Auth users/password hashes/identity-provider state/MFA factors/live sessions, all Storage database metadata and policies, Vault secrets, Edge Function deployments, Cron configuration, OAuth provider configuration, project settings, and external integrations. The Storage API export includes object bytes and a limited manifest, not every piece of Storage's managed state. Re-authentication and separate platform configuration may be required after recovery.

The archive contains sensitive health information. Never upload plaintext dumps or archives to GitHub artifacts, repository files, public buckets, or ordinary chat messages.

## Current verified state (2026-12-31)

- The backup workflow is present and enabled in GitHub Actions.
- The safe preflight run `52511283883` completed successfully on 2026-12-29.
- Latest post-hardening preflight run `52978288216` completed successfully on 2026-12-31: configuration, age recipient encryption, PostgreSQL read-only connectivity, Storage API authentication, and temporary R2 write/read/cleanup all passed. The `self_test` and production `backup` jobs were skipped in this run; no production data was exported.
- PostgreSQL connectivity passed using a read-only `SELECT 1`.
- Supabase Storage API authentication passed.
- R2 temporary object upload and size verification passed; the preflight cleanup removes its temporary object.
- The age recipient encryption smoke test passed.
- The `backup` job was **skipped**. No production database or Storage export was created, and no real backup archive has yet been uploaded.
- Synthetic end-to-end self-test run `52973821603` passed: synthetic archive encryption/decryption, tar integrity, SHA-256 verification, encrypted R2 upload/download/hash comparison, and test-object deletion. It used a disposable age keypair for the round-trip and did not create a production backup.
- Dedicated configured-recipient verification run `52977172013` passed on an isolated `backup/age-key-test/**` branch: Supabase read-only connectivity, Storage API authentication, R2 preflight, synthetic archive encryption to the configured public age recipient, encrypted R2 upload/download/hash comparison, and cleanup. The backup job was skipped. It produced encrypted artifact `medtrack-age-key-test-52977172013` (expires 2027-01-03); owner-side decryption with the offline private identity and local checksum verification are still pending.
- Scheduled backups remain disabled because `BACKUP_ENABLED=false`.

A green preflight proves connectivity and configuration only. It does not prove that a real export, encryption, upload, download, decryption, or restore works.

## Required GitHub configuration

Repository Settings → Secrets and variables → Actions.

### Variables
- `BACKUP_ENABLED`: currently `false`. Keep false until recovery is validated and scheduled backup activation is separately approved.
- `SUPABASE_URL`: `https://qjuqhticwgpmpcibtxam.supabase.co`
- `BACKUP_AGE_RECIPIENT`: public age recipient only.
- `R2_ACCOUNT_ID`: Cloudflare account ID.
- `R2_BUCKET`: private backup bucket name.
- `R2_PREFIX`: optional object prefix.

### Secrets
- `SUPABASE_DB_URL`: Supabase Session pooler PostgreSQL URI, with password URL-encoded where required.
- `SUPABASE_SERVICE_ROLE_KEY`: current service-role/secret key.
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: bucket-scoped R2 S3 credentials.

The hosted-runner preflight has already confirmed that the configured database connection works. Do not replace the working connection string unless a later test proves it has stopped working. Never paste connection strings, database passwords, service-role keys, R2 secrets, or private age identities into chat, issues, commits, or logs.

Keep the age private identity offline in at least two secure locations, separate from GitHub and R2. Only the public recipient belongs in GitHub Variables. Without the private identity, the archive cannot be decrypted.

## Workflow operation

The workflow is `.github/workflows/backup.yml`.

### Verify the owner's private age identity without production data
- Run this workflow manually on `main` with mode `self_test`.
- The successful run publishes a three-day GitHub Actions artifact named `medtrack-age-key-test-<run-id>`. It contains only a synthetic archive encrypted to the configured public recipient; it contains no database records or Storage objects.
- Download the ZIP from the workflow run's **Artifacts** section and extract it locally to obtain `configured-recipient.tar.gz.age`.
- On the owner's own device, decrypt it with the offline private identity and verify the synthetic archive:
  ```bash
  age -d -i /secure/path/to/age-identity.txt -o synthetic.tar.gz configured-recipient.tar.gz.age
  mkdir -m 700 synthetic-verify
  tar -xzf synthetic.tar.gz -C synthetic-verify
  (cd synthetic-verify && sha256sum -c SHA256SUMS)
  ```
- A successful decryption confirms that the private identity matches the configured GitHub recipient. Do not upload or share the identity file. Delete the downloaded ciphertext and plaintext fixture after verification.
- The artifact is temporary and expires after three days. It is not a production backup.

### Safe preflight
- Pushes to `backup/**` and manual runs in `preflight` mode run connectivity checks.
- Checks include required configuration, age recipient encryption, PostgreSQL `SELECT 1`, Supabase Storage API authentication, and a temporary R2 write/read/size check/delete.
- Preflight does not export production data and does not create a backup.

### One-time manual backup
1. Open the repository's [Encrypted Supabase backup workflow](../../actions/workflows/backup.yml).
2. Choose **Run workflow** on branch `main`.
3. Select mode `backup`.
4. Explicitly enable `confirm_production_export`. This authorizes a one-time export of the current production database and Storage objects to the encrypted R2 destination.
5. Start the run and inspect both `preflight` and `backup` jobs.

The manual backup path requires the explicit confirmation input. It does **not** require setting `BACKUP_ENABLED=true`; that variable controls scheduled backups. Keep the variable false during the one-time recovery test.

A successful backup job must show that the database and Storage exports completed, the archive was encrypted, the R2 upload completed, the remote object size matched the local encrypted archive, and a fresh download from R2 matched the local encrypted archive's SHA-256. A successful upload is still not a proven restore.

### Scheduled backups
- Runs daily at 03:17 UTC only when `BACKUP_ENABLED=true` and the scheduled preflight succeeds. The preflight validates required configuration, database read-only connectivity, Storage API access, and temporary R2 write/read/cleanup before any export.
- The workflow does not delete old backups. No retention/lifecycle policy is assumed to exist.
- Keep scheduled backups disabled until the first archive has been downloaded, decrypted, integrity-checked, and a recovery procedure has been validated.
- Enabling scheduled exports is a separate decision after the recovery test.

## Recovery procedure and safeguards

**Restore target: a separate, isolated Supabase Staging project only.** The existing production MedTrack project is never an acceptable restore target, even if it currently contains test data. Create a distinct Supabase project with its own project reference, credentials, and environment configuration. Do not point restore commands or staging secrets at Production.

Before any restore:
1. Confirm a real encrypted archive exists in the private R2 bucket and record its object key and size.
2. Download it with a separate read-only R2 credential. Do not broaden the workflow's upload credential just for recovery.
3. Decrypt it locally with the owner's offline age private identity. The private identity must never be shared with ChatGPT, GitHub, or another person.
4. Verify the archive's SHA-256 checksums before extracting or executing SQL. Inspect the archive file list and SQL contents.
5. Compare the dump against the currently committed Supabase migrations and inspect role/grant statements. Do not assume the dump is a complete project backup.
6. Prepare a reviewed, project-specific restore plan that targets only the intended application schema/data and Storage objects.

For a restore into the isolated Staging project:
- Do not drop or recreate `auth`, `storage`, `extensions`, `vault`, or other Supabase-managed schemas.
- Do not run the roles dump wholesale without reviewing it for existing managed roles and conflicts.
- Do not overwrite OAuth settings, Auth users, Vault secrets, Edge Functions, Cron jobs, or project-level configuration as if they were present in the archive.
- Do not execute a blanket `DROP SCHEMA public CASCADE` or equivalent destructive command as a shortcut.
- Preserve the current migrations as the source of truth for schema structure. Decide explicitly whether to reconcile application data into the existing schema or rebuild only the application schema after a reviewed migration plan.
- Restore Storage object bytes through a controlled Storage API process, then verify bucket ownership, paths, counts, and SHA-256 values. The object manifest does not recreate every Storage policy or managed metadata record.
- Run database migration checks, RLS two-user isolation tests, Storage ownership checks, login/recovery checks, and application smoke tests after recovery.

**Stop conditions:** no restore if the archive cannot be decrypted, any checksum fails, the SQL contains unexpected managed-schema changes, the intended target schema is unclear, or a required credential/configuration is missing. Do not proceed by guessing.

The backup is not considered restore-tested until the recovery steps and application acceptance checks have passed and the gaps are recorded.

## Retention, transport, and key management

- R2 bucket must remain private; public access and `r2.dev` must remain disabled.
- R2 API credentials must remain scoped to this bucket.
- Client-side age encryption is the primary protection for archive contents. R2 server-side encryption is an additional layer.
- No lifecycle/retention policy has been configured or verified. Choose a recovery-point policy before enabling daily backups; do not invent a retention period.
- A read-only database session check on 2026-12-31 observed TLS 1.3 for the active connection. This confirms transport encryption for that connection only; it does not prove that project-wide SSL enforcement is enabled. Verify the enforcement setting in the Supabase dashboard before production use.
- Keep the age private identity offline and separately backed up.
- Never store plaintext database dumps or Storage objects in GitHub artifacts or repository history.

## Owner checklist

- [x] PostgreSQL read-only connectivity preflight.
- [x] Supabase Storage API authentication preflight.
- [x] R2 temporary write/read/size/delete preflight.
- [x] Age recipient encryption smoke test.
- [ ] Run one-time manually confirmed encrypted production export.
- [ ] Verify the encrypted R2 object exists and its size matches the workflow output.
- [ ] Download and decrypt locally with the owner's private identity.
- [ ] Verify archive checksums and inspect SQL before restore.
- [ ] Complete the reviewed Staging-only recovery test without modifying managed Supabase schemas.
- [ ] Verify application data, Storage objects, RLS, authentication, and app behavior in Staging after recovery.
- [ ] Decide and test a retention/lifecycle policy.
- [ ] Verify Supabase SSL enforcement.
- [ ] Separately approve scheduled backup activation.

Do not enter real health information or invite other users until the applicable production security, privacy, backup/recovery, and device acceptance gates are complete.

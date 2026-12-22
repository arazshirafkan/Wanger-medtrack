# Backup and Restore Runbook

## Before launch
- Select a Supabase plan and database backup/PITR configuration appropriate to the service's risk and recovery objectives.
- Confirm what is and is not included in database backups, especially Storage object binaries.
- Define and approve RPO and RTO: [OWNER DECISION REQUIRED].
- Ensure private document storage has an independent backup/replication plan; database metadata alone is not a file backup.
- Restrict backup access to named operators and require MFA.

## Restore drill
1. Create an isolated restore target. Never test destructive restoration on production.
2. Restore the database to the selected point.
3. Restore Storage objects from the approved backup.
4. Verify auth identities, profiles, medication records, schedule versions, occurrences, dose events, access grants, and document metadata.
5. Verify object paths and private bucket policies.
6. Run the RLS isolation suite and smoke-test sign-in, document signed URLs, reminder queue, and account deletion.
7. Compare record counts and checksums with the backup manifest.
8. Record elapsed time, data loss window, errors, and corrective actions.

## Recovery safeguards
- Do not expose a restored database publicly before RLS and secrets are reviewed.
- Rotate credentials if the incident involved credential compromise.
- Revoke stale push subscriptions and caregiver grants if integrity is uncertain.
- Communicate only after the incident lead and privacy/legal reviewer approve.

## Status
No production backup configuration or restore drill has been verified yet.

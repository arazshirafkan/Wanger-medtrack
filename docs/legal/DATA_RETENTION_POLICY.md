# Data Retention Policy — Decisions Required

This is an operational template. Do not launch until the data owner and privacy reviewer approve specific periods.

| Data category | Proposed handling | Retention decision |
|---|---|---|
| Account and profile | Retain while account is active; remove on verified account deletion, subject to lawful exceptions | [APPROVE PERIOD] |
| Medication and dose history | Retain while account is active; user can export before deletion | [APPROVE PERIOD] |
| Appointments and measurements | Retain while account is active; user can delete individual records | [APPROVE PERIOD] |
| Uploaded medical files | Retain until user deletes file or account; remove from primary storage on deletion | [APPROVE BACKUP EXPIRY] |
| Push subscriptions | Remove on unsubscribe, expiry, or account deletion | [APPROVE LOG RETENTION] |
| Notification attempts | Retain minimal delivery metadata only | [APPROVE PERIOD] |
| AI request audit | Metadata only, no prompt or record content | [APPROVE PERIOD] |
| Security audit events | Retain only as long as needed for security and legal obligations | [APPROVE PERIOD] |
| Backups | Provider-managed encrypted backups, with expiry and restore controls | [SET PLAN AND PERIOD] |

## Deletion behavior
- Individual medical documents: delete private Storage object and metadata.
- Account: require recent authentication and explicit confirmation; remove private Storage objects, then delete the auth identity and cascade owned rows.
- Caregiver grants: revoke immediately; retain minimal audit evidence according to the approved audit retention period.
- AI consent: disabling consent prevents future AI requests; it does not retroactively recall data already processed by an external provider.

## Required decisions before launch
- Approve periods for active records, security logs, AI audit metadata, and backups.
- Define handling for legal holds, support tickets, abuse investigations, and billing records.
- Verify provider deletion and backup expiry terms.
- Test deletion against a disposable production-like project.

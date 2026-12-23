# Personal Data Export and Account Deletion

## Export
The privacy settings panel lets the signed-in user download a JSON export of their own database records, including medications, schedule versions, dose events, native alarm action audit records, reminders, appointments, measurements, condition records, prescription records, document metadata, owned and incoming access grants, and audit metadata.

The JSON export does not include original medical-document file bytes, active push-subscription credentials, Keychain session tokens, or on-device AlarmKit schedules. Users must download medical-document files individually from the private documents panel before account deletion. Native alarm taken/snooze audit records are included.

The export uses the authenticated browser client and RLS. It never uses the service-role key.

## Account deletion
The `delete-account` Edge Function:
1. Requires a valid user access token.
2. Requires a recent authentication time (within 15 minutes).
3. Requires the user to enter their exact account email and the literal confirmation `DELETE`.
4. Enumerates and removes objects in the user's private `medical-documents/<user-id>/` storage folder.
5. Deletes the Supabase Auth user through the server-side admin API, allowing database foreign-key cascades to remove the user's records, native alarm action audit rows, and grants.

The function requires JWT verification and exact `APP_ORIGIN` matching. The service-role key is server-only. When deletion is initiated inside the native iOS app, local AlarmKit alarms are cancelled before the server deletion request; after successful deletion, the local browser session, Keychain session, and offline action queue are cleared. If an account is deleted remotely from another device while this iPhone app is fully closed, iOS does not provide a guaranteed remote cancellation channel for already-registered local alarms; open the native app and synchronize before relying on deletion to stop local alarms.

## Important limits
- Deletion is irreversible from the application.
- Caregiver access is revoked for new database/storage requests immediately; already-issued 60-second signed document URLs remain valid until expiry.
- A failed storage cleanup stops account deletion and returns an error rather than deleting the account while knowingly leaving files behind.
- The function currently handles the MedTrack private documents bucket. Add cleanup logic if future features create more user-owned buckets.
- The JSON export contains database records and document metadata, not original file contents.
- Production activation requires live end-to-end testing, legal/privacy review, and a documented support path.

## Retention schedule

The hosted operational-retention task runs daily at 03:17 UTC when pg_cron is available:
- Terminal notification jobs (sent, failed, cancelled) and their dependent attempt rows: 30 days.
- Push subscriptions not seen for 180 days: deleted; the device can register again.
- AI request metadata audit and security audit events: 365 days.
- Pending and processing notification jobs are never purged by this task.
- User health records, dose events, schedules, appointments, prescriptions, and document records are not automatically purged. They remain until the user deletes them or a legal requirement applies.
- Provider backups, platform logs, and subprocessor copies follow the provider's separate lifecycle and are not guaranteed to disappear immediately after account deletion.

The retention function lives in the non-exposed private schema and is not executable by anon, authenticated, or service_role API roles. Synthetic CI tests verify that expired operational metadata is removed while health records remain.

## Encryption boundary

Supabase-managed transport and at-rest encryption are the platform baseline. Verify SSL enforcement, backup access/retention, and project key-management settings in the dashboard. The application does not implement per-field or end-to-end encryption for health records; privileged database/server access can process plaintext. Do not promise end-to-end encryption.

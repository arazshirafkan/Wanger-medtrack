# Database Design

## Principles
- PostgreSQL with UUID primary keys.
- UTC timestamps plus an explicit IANA time-zone identifier for schedules.
- Tenant ownership on every user-owned record.
- Row Level Security on all exposed tables.
- Append-only event history for dose actions and sensitive access changes.
- Store source/provenance and created/updated metadata.
- Avoid unnecessary health data.

## Initial entities
profiles; user_preferences; medications; medication_schedule_versions; dose_occurrences; dose_events; reminder_preferences; notification_jobs; notification_attempts; medical_conditions; medical_documents; health_measurements; appointments; prescriptions; caregiver_relationships; access_grants; ai_request_audit; security_audit_events.

## Important modeling decisions
### Medication
Medication identity/catalog data is separate from a user's prescribed instructions. A medication record is not itself a prescription.

### Schedule versioning
Changing a schedule creates a new immutable version with an effective timestamp. Historical occurrences remain linked to the version that generated them. The initial UI accepts explicit 24-hour local times and stores daily rules with an IANA timezone; it does not yet generate reminders or infer a dose.

### Dose occurrence and events
A dose occurrence represents a planned event, not proof of ingestion. Dose events record user-reported status and timestamp. Allowed states include taken, skipped, uncertain, and not_recorded. No automatic transition infers taken.

### Notifications
Keep planned reminder jobs separate from delivery attempts. Track sent/accepted/failed responses without claiming that a person received or read a notification.

### Sharing
Access grants are explicit, scoped, revocable, and optionally time-limited. RLS validates both owner and grant scope.

## Security
RLS enabled and tested for every user-owned table. Never expose service-role keys to the browser. Storage buckets are private by default; issue short-lived signed URLs only after authorization. Avoid sensitive content in logs, analytics, and push text.

## Interoperability
Keep resource boundaries compatible with future FHIR mapping, but do not claim FHIR compliance until implemented and validated.

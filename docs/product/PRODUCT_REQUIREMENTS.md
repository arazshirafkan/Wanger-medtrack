# Product Requirements Document

## Product vision
Wanger MedTrack is a public, multi-user personal health management platform. It helps people organize medication schedules, record dose events, manage health documents and measurements, receive reminders, and prepare useful summaries for healthcare professionals.

## Target users
- Individuals managing their own health information.
- People following clinician-directed medication schedules.
- Caregivers and family members, only through explicit, scoped, revocable authorization.
- Healthcare professionals, only where a user deliberately shares selected information.

## Product principles
1. Safety before convenience.
2. A missed or uncertain dose is never inferred as taken or not taken.
3. The application never independently changes a prescribed regimen.
4. Every user controls access to their own data.
5. Users can export and request deletion of their data.
6. AI outputs are explanatory, attributable where possible, and clearly non-diagnostic.
7. Accessible, responsive, multilingual experience.

## Core capabilities
### Medication management
Create, edit, archive, and review medication records. Store name, form, strength, prescribed instructions, prescriber/source, start/end dates, and notes. Separate prescribed regimen data from reminder preferences. Support schedule versioning, time zones, pauses, and history. Supply and expiry tracking are optional organizational features.

### Dose tracking
Generate scheduled occurrences from an approved schedule. Record taken, skipped, uncertain, and not-recorded states with timestamps and provenance. Preserve corrections as auditable events. Prevent duplicate confirmation. Never suggest an extra dose or catch-up action.

### Reminders
Configurable reminders and channels, delivery status, retry observability, quiet hours, time-zone changes, and clear distinction between sent, delivered, opened, and acknowledged.

### Health records
Conditions and history entered by the user or imported from a clearly identified source; measurements, appointments, prescriptions, private documents, timeline, and clinician-friendly export.

### Analytics and reports
Descriptive adherence summaries with transparent definitions, trends for user-entered measurements, and exportable reports with provenance. No unsupported clinical conclusions.

### AI assistant
Explain terminology and user-provided test results with limitations; summarize selected records; prepare questions for clinicians; retrieve medication information from approved, attributable sources. No diagnosis, prescribing, dose adjustment, or autonomous treatment recommendation.

### Sharing and caregiving
Explicit, granular, time-bounded grants; read-only by default; revocation and access history; no implicit family or clinician access.

## Non-functional requirements
- Strong tenant isolation and least privilege.
- Responsive web app and installable PWA.
- Reliable synchronization across devices.
- Graceful offline read access for explicitly cached views; no unsafe offline medication decisions.
- Accessibility target: WCAG 2.2 AA.
- Observability without logging sensitive health content.
- Data export, account deletion, and documented retention.
- Automated tests and reproducible deployments.

## Out of scope for initial releases
Diagnosis or treatment recommendations; automatic medication schedule changes; emergency dispatch or guaranteed monitoring; unreviewed drug-interaction conclusions; clinical decision support marketed as a medical device; medical-device integrations before security and regulatory review.

## Success measures
Correct schedule generation across time zones and daylight-saving transitions; no cross-user access in authorization tests; no duplicate dose confirmations; transparent reminder delivery metrics; successful export/deletion; accessibility and usability test completion.

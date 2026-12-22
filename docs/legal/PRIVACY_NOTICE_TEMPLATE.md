# Privacy Notice — Review Required

> This is a product drafting template, not legal advice and not a publishable privacy notice. A qualified privacy/legal reviewer must complete every bracketed field before public launch.

## Controller and contact
- Controller/legal entity: [TO BE COMPLETED]
- Contact email: [TO BE COMPLETED]
- Data protection contact / DPO, if applicable: [TO BE COMPLETED]

## Information processed
Depending on the features a user chooses, Wanger MedTrack may process:
- Account identifiers and authentication metadata.
- Medication names, strengths, instructions, schedules, and user-reported dose events.
- Appointments, measurements, and user-provided health notes.
- Medical document metadata and files uploaded by the user.
- Reminder preferences and browser push subscription endpoints.
- Caregiver access grants, scopes, expiry, and revocation metadata.
- AI request metadata. Prompts and submitted context are sent to the configured AI processor only after explicit opt-in; the product does not automatically retrieve health records for AI.

## Purposes
- Provide the requested personal health organization features.
- Store and display records across the user's signed-in devices.
- Generate scheduled reminders when the user enables them.
- Provide optional informational AI features only after explicit consent.
- Protect the service, prevent abuse, audit security actions, and respond to support requests.

## Legal basis and special-category data
[LEGAL REVIEW REQUIRED: identify and document the lawful basis and special-category condition applicable in each launch jurisdiction. Do not assume consent alone is sufficient for every processing purpose.]

## Processors and recipients
- Hosting/database/storage provider: [SUPABASE ENTITY, REGION, CONTRACT]
- Authentication provider: [GOOGLE / SUPABASE CONFIGURATION]
- Optional AI provider: [PROVIDER, MODEL, SUBPROCESSORS, REGION, RETENTION TERMS]
- Push delivery infrastructure: [BROWSER PUSH PROVIDERS]
- Caregivers: only the specific verified account and data scopes the user explicitly shares.

## International transfers
[DOCUMENT DATA LOCATIONS, TRANSFER MECHANISMS, AND SAFEGUARDS.]

## Retention
[SET RETENTION PERIODS FOR EACH DATA CATEGORY, LOGS, BACKUPS, AND DELETED ACCOUNTS. Explain backup expiry and legal holds.]

## User rights and controls
Users can export account records, disable reminders, revoke caregiver access, withdraw AI consent, delete uploaded documents, and request account deletion. [ADD LOCAL RIGHTS, RESPONSE CHANNEL, AND DEADLINES AFTER LEGAL REVIEW.]

## Security
The service uses owner-scoped row-level security, private document storage, temporary signed links, server-side secrets, append-only dose events, and audit metadata. No online service can promise absolute security.

## Medical boundary
The product is not a medical device or substitute for a clinician. It does not diagnose, prescribe, change doses, or advise on missed/duplicated doses.

## Children and eligibility
[DEFINE MINIMUM AGE AND PARENTAL CONSENT RULES BEFORE LAUNCH.]

## Changes
[DEFINE HOW USERS WILL BE NOTIFIED OF MATERIAL PRIVACY NOTICE CHANGES.]

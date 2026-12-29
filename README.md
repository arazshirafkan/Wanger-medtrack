# Wanger MedTrack

Personal Health Management Platform for medication routines, personal health records, reminders, reports, and carefully bounded AI assistance.

## Product principles
- User-owned health data with strict tenant isolation.
- Medication schedules represent clinician-directed plans, not medical advice.
- Uncertain dose status is explicit; the system never guesses whether a dose was taken.
- AI explains and organizes information but does not diagnose, prescribe, or change treatment.
- Privacy, accessibility, portability, and auditability are foundational.

## Current status
- Dedicated Supabase project is provisioned and active in `eu-central-1`.
- 14 migrations are deployed to the live project; all 19 public application tables have RLS enabled. The native alarm audit table and its two action RPCs are live, with ownership, active-schedule, and idempotency checks.
- Google OAuth is enabled. The owner confirmed successful Google sign-in, session persistence after refresh, sign-out, and remaining signed out after refresh on the published site on 2026-12-23.
- GitHub Pages is configured by the repository owner to use GitHub Actions; the latest production deployment completed successfully.
- The medication alarm backend is active: VAPID keys and worker token are in Supabase Vault, the reminder worker is deployed, and Supabase Cron invokes it every 30 seconds.
- Medication notifications offer exactly two choices: **خوردم / الان می‌خورم** records a user-reported taken event; **۵ دقیقه دیگر** schedules another reminder five minutes later without marking the dose.
- A standalone SwiftUI/WKWebView iOS app and AlarmKit bridge are implemented on the native-alarm feature branch. The system Stop action opens MedTrack for explicit confirmation; the in-app response panel has the exact two requested Persian choices. The secondary AlarmKit action snoozes for five minutes. Xcode simulator build and physical iPhone acceptance remain release gates.
- Operational phases 0–4 are closed to their defined scope for Web Push/PWA delivery. Native iOS AlarmKit signing and physical-device acceptance remain deferred.
- Production readiness is not complete. Do not enter real health information until the remaining security findings, live two-user isolation checks, Storage acceptance, backup/restore drill, and privacy/accessibility reviews are complete.

See [Operational Phase 1–4 Record](docs/engineering/PHASE_1_3_CLOSURE.md) for verified evidence and current notification acceptance steps.

## Implemented capabilities
- Persian RTL responsive app shell; English LTR localization is not yet implemented and the product is not yet ready to claim full international UX.
- Google OAuth PKCE sign-in, persistent session restoration, and explicit sign-out.
- Medication create/edit/archive and versioned daily schedules.
- Planned dose occurrences and append-only user-reported dose events.
- Opt-in Web Push medication reminders repeat every five minutes when no dose status is recorded, including when the user does not press a notification button. Recording taken/skipped/uncertain stops the chain. Actionable service-worker notifications provide exactly two actions, secure five-minute snooze, Vault-backed worker secrets, and 30-second Supabase Cron scheduling. The owner confirmed iPhone Safari/PWA notification delivery; this remains a notification, not an AlarmKit alarm.
- Native iOS 26.1+ AlarmKit app host with an embedded WidgetKit countdown/paused Live Activity, system alarm scheduling, explicit in-app dose confirmation, authenticated snooze App Intents, Keychain-backed session refresh, offline action reconciliation, and active schedule cleanup. The iOS app loads the shared hosted UI; a physical-device signed build and acceptance remain pending.
- Health conditions and private medical-document storage.
- Consent-gated AI assistant for limited informational tasks.
- Descriptive 30-day reports with CSV and print/PDF output.
- Scoped read-only caregiver access with expiry, incoming shared-data view, and immediate revocation for new access checks.
- User-owned JSON export and confirmed account deletion controls.

## Documentation
- [User research and usability plan](docs/research/USER_RESEARCH_PLAN.md) — planned research only; no participant findings are claimed.
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database design](docs/database/DATABASE_DESIGN.md)
- [Security and privacy model](docs/security/SECURITY_MODEL.md)
- [Google OAuth setup](docs/security/GOOGLE_OAUTH_SETUP.md)
- [AI architecture](docs/ai/AI_ARCHITECTURE.md)
- [AI safety and privacy](docs/ai/AI_SAFETY_AND_PRIVACY.md)
- [Web Push setup](docs/notifications/WEB_PUSH_SETUP.md)
- [Native medication alarms and iOS setup](docs/notifications/NATIVE_ALARMS.md)
- [Native iOS app build instructions](native/ios/README.md)
- [Public privacy policy (English and Persian)](https://arazshirafkan.github.io/wanger-medtrack/privacy.html)
- [Data export and account deletion](docs/privacy/EXPORT_AND_DELETION.md)
- [Production runbook](docs/engineering/PRODUCTION_RUNBOOK.md)
- [Roadmap](docs/ROADMAP.md)
- [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Operational phase 1–4 closure](docs/engineering/PHASE_1_3_CLOSURE.md)
- [Phase 1 engineering validation](docs/engineering/PHASE_1_VALIDATION.md)
- [Phase 2 identity/security status](docs/engineering/PHASE_2_STATUS.md)
- [Phase 3–10 product implementation status](docs/engineering/PHASE_3_10_STATUS.md)
- [Phase 5 product completion and owner acceptance](docs/engineering/PHASE_5_PRODUCT_COMPLETION.md)
- [Database bootstrap tests](supabase/tests/bootstrap.sql)
- [RLS integration tests](supabase/tests/rls_isolation.sql)
- [Reminder snooze regression tests](supabase/tests/notification_snooze.sql)
- [Native AlarmKit action tests](supabase/tests/native_alarm_actions.sql)

## Local configuration
Copy `.env.example` to `.env.local`. Browser variables may contain only the public Supabase URL, publishable key, and VAPID public key. Google OAuth client secrets, Supabase service-role keys, VAPID private keys, and AI provider keys must remain in their respective server-side dashboards or Vault.

## Important
Wanger MedTrack is an organizational and informational tool, not a medical device or substitute for professional care. It must not recommend catch-up doses, dose changes, or treatment decisions. Users should follow their clinician's and medicine leaflet's instructions and seek professional advice when a dose is uncertain.

## License
No license has been selected yet. All rights reserved by default until a license is explicitly added.

## Production hardening status
Reminder delivery is opt-in and uses a separate Vault-backed scheduler token, endpoint allowlisting, atomic queue claims, bounded retries, and immutable scheduled times. AI safety tests cover English and Persian prohibited dose-decision requests. CI runs database isolation, DST, AI safety, push endpoint, and medication snooze regression tests. Backup/restore validation and independent production reviews remain release gates.

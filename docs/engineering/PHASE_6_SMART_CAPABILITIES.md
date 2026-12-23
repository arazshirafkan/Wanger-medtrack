# Phase 6 — Smart Capabilities

## Scope
Deliver useful, bounded intelligence without turning the product into a medical decision-maker.

1. Descriptive analysis of user-reported medication events.
2. A consent-gated AI assistant for general information and user-selected text.
3. Safe in-app alerts for missing, skipped, and uncertain records.
4. Predictable API consumption limits and auditable usage metadata.

## Delivered implementation

### Descriptive analysis
- The 30-day report now computes data coverage, unrecorded entries, user-reported skipped/uncertain entries, and a cautious comparison between the two halves of the reporting period.
- A trend is shown only when each half contains at least three reported events and the difference is at least 15 percentage points.
- The analysis is deterministic and local; it does not send health history to an AI provider.
- Missing records are never described as missed doses. Reported status is never treated as proof of ingestion.

### Safe alerts
- Unrecorded, skipped, and uncertain events receive separate neutral explanations.
- Alerts do not suggest taking, skipping, doubling, or changing medication.
- Individual dose questions and emergency/self-harm prompts are blocked from the general AI path and directed to appropriate human help.

### AI assistant
- Four supported tasks: explain terminology, summarize selected context, analyze selected context, and prepare clinician questions.
- AI is disabled by default and requires explicit user consent.
- The current message, up to four previous messages in the current browser session, and optional context typed/pasted by the user are sent. History is bounded to 4,000 characters and is treated as untrusted input. No automatic health-record retrieval occurs.
- The provider key and model remain server-side; the Responses request uses `store: false`.
- Prompt and response text are not persisted by the application.

### API usage limits
- 15 requests per user per rolling hour.
- 50 requests per user per UTC day.
- 500 requests globally per UTC day.
- 2,000 characters for the current message, 5,000 for selected context, and up to four prior messages totalling 4,000 characters.
- Maximum 700 output tokens per request.
- PostgreSQL advisory transaction locks serialize reservations before calling the provider. Pre-provider refusals count toward per-user abuse throttles but not global provider usage.
- Input character count and provider-reported input/output token counts are stored as metadata.
- These limits constrain request volume, not exact currency spend. A separate provider-account spending cap remains necessary for a hard monetary ceiling.

## Automated acceptance
- Unit tests cover allowed AI tasks, emergency/dose boundaries, safe output checks, missing-record semantics, skipped/uncertain alerts, and trend minimum sample size.
- PostgreSQL test covers hourly, daily, and global reservation limits, audit-row creation, and denies browser roles direct execution of the reservation function.
- CI must pass lint, TypeScript, unit tests, build, Deno safety tests, and PostgreSQL migration tests.
- Edge Function must be deployed with JWT verification enabled.

## Operational requirements and limitations
- The AI provider requires the server-side secrets documented in [AI Safety and Privacy](../ai/AI_SAFETY_AND_PRIVACY.md). If any required secret or consent is absent, the assistant must fail closed.
- The production function and database migration must be activated together.
- A successful CI build does not prove that the configured OpenAI model/key work for a real account. A signed-in, consented smoke test is required after deployment.
- No medical advice, diagnosis, emergency triage, or dose decision is supported.
- Existing Web Push reminders and five-minute repeats remain active. Native iOS AlarmKit is a separate signing/device acceptance track.

## Deployment record
- PR #30 merged to `main`; merge commit: `18c9f705d809c3a61efa32be94c3859fc3bfbecd`.
- Database migration applied and recorded as version `20261223212519`.
- Supabase Edge Function `ai-assistant` deployed as version 2; status ACTIVE; JWT verification remains enabled.
- GitHub Actions quality suite passed: lint, typecheck, unit tests, production build, Deno security tests, and Edge Function type-check.
- PostgreSQL suite passed: migration replay, RLS/sharing regressions, atomic hourly/daily/global AI quota tests, DST behavior, reminder snooze, and native AlarmKit action tests.
- New quota RPC is SECURITY INVOKER and executable only by `service_role`; direct execution by `authenticated` and `anon` is denied.
- Live AI smoke test has not yet been performed. The `ai_request_audit` table has zero rows and no invocation of `/functions/v1/ai-assistant` is present in the current log window. A consented test account and confirmed provider configuration are required before claiming live AI works.

## Phase exit rule
Phase 6 implementation is complete: the implementation is merged, migration and Edge Function are deployed, and automated suites pass. A live assistant smoke test under a consented account remains a production-acceptance gate; it must not be reported as successful without a real test. This external gate does not block starting Phase 7 engineering work.

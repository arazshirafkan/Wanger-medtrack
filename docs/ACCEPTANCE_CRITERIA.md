# Acceptance Criteria

## Global gates
- [ ] Clean install and reproducible build.
- [ ] Lint, typecheck, unit, integration, and end-to-end checks pass.
- [ ] No secrets or personal health data in repository history, client bundle, or logs.
- [ ] RLS isolation verified for every user-owned table.
- [ ] Keyboard navigation, semantic labels, focus handling, and responsive layouts tested.
- [ ] Export and deletion documented and tested before public launch.
- [ ] All high-risk findings resolved before release.

## Medication and dose tracking
- [ ] A planned occurrence is not proof of ingestion.
- [ ] Uncertain state is available and preserved.
- [ ] Duplicate confirmation is prevented with idempotency.
- [ ] Corrections preserve audit history.
- [ ] Schedule changes do not rewrite historical occurrences.
- [ ] Product never advises catch-up doses or dose changes.

## Reminders
- [ ] Time-zone and daylight-saving behavior is tested.
- [ ] Delivery status is not misrepresented as user acknowledgement.
- [ ] Failed and expired push subscriptions are handled.
- [ ] Lock-screen notification content minimizes sensitive information.

## AI
- [ ] AI requests are authorized server-side.
- [ ] Sensitive context sharing is opt-in and disclosed.
- [ ] Provider secrets remain server-side.
- [ ] Diagnosis, prescribing, and dose-change requests are refused safely.
- [ ] Prompt injection from documents is tested.
- [ ] Source attribution and uncertainty are visible where relevant.

## Public launch
- [ ] Privacy notice and terms reviewed.
- [ ] GDPR and special-category health-data obligations assessed.
- [ ] Backup restoration tested.
- [ ] Incident response and support process documented.
- [ ] Accessibility and security reviews completed.

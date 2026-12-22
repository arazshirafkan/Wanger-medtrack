# Production Release Checklist

A release is blocked until every required item is checked and evidence is linked.

## Infrastructure
- [ ] Dedicated Supabase project approved, region recorded, and cost approved.
- [ ] Migrations applied from source control.
- [ ] GitHub Pages configured for GitHub Actions.
- [ ] Public Supabase and VAPID variables configured.
- [ ] Edge Function secrets configured and verified server-side only.
- [ ] Reminder scheduler configured and monitored.
- [ ] Backup and restore drill completed.

## Security and privacy
- [ ] RLS suite passes with at least two synthetic users.
- [ ] Caregiver scope and revocation tests pass.
- [ ] Storage isolation and signed URL expiry tests pass.
- [ ] Account deletion and cascade tests pass.
- [ ] Google OAuth callback and sign-out verified.
- [ ] Secret scanning and dependency review pass.
- [ ] Privacy notice, retention schedule, processor agreements, and legal review approved.
- [ ] Incident response owners and escalation contacts assigned.

## Product quality
- [ ] Medication schedule edits preserve historical events.
- [ ] DST gap/overlap behavior tested against deployed PostgreSQL.
- [ ] Reminder retries, quiet hours, expiry, and duplicate prevention verified.
- [ ] AI disabled by default; safety red-team evaluation approved before enabling.
- [ ] Accessibility review to WCAG 2.2 AA completed.
- [ ] Mobile browser and screen-reader smoke tests pass.
- [ ] Performance budget and error monitoring reviewed.
- [ ] Support and user feedback channel published.

## Approval
- Product owner: [NAME / DATE]
- Engineering: [NAME / DATE]
- Privacy/legal: [NAME / DATE]
- Security: [NAME / DATE]

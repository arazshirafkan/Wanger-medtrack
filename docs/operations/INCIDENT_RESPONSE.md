# Security Incident Response

## Goals
Protect users, stop ongoing exposure, preserve evidence, assess affected data, meet applicable notification duties, and prevent recurrence.

## Roles
- Incident lead: [ASSIGN]
- Engineering lead: [ASSIGN]
- Privacy/legal contact: [ASSIGN]
- Communications owner: [ASSIGN]
- Provider escalation contacts: [RECORD]

## Severity
- Critical: confirmed cross-user health-data exposure, leaked service-role/provider secret, unauthorized document access, or active account takeover at scale.
- High: unauthorized access to one account, caregiver-scope bypass, or sustained notification/AI abuse.
- Medium: isolated availability or integrity issue without evidence of unauthorized disclosure.
- Low: non-security defect with no data exposure or integrity impact.

## Response sequence
1. Detect and record time, reporter, affected systems, and evidence.
2. Contain: revoke exposed secrets, disable affected Edge Functions, pause reminders, revoke grants, or disable AI processing as appropriate.
3. Preserve: retain relevant provider logs and security audit metadata without copying unnecessary health content.
4. Assess: identify affected users, data categories, time window, processors, and likely consequences.
5. Escalate to privacy/legal reviewers to determine applicable regulator and user notification duties and deadlines.
6. Recover: rotate credentials, restore from verified backups if needed, patch, and validate access boundaries.
7. Communicate using approved, factual, non-speculative notices.
8. Conduct a post-incident review and track corrective actions to closure.

## Emergency controls
- Disable AI by setting user consent false or removing provider secrets.
- Stop reminder delivery by disabling the worker secret or pausing the scheduled invocation.
- Revoke a caregiver grant immediately through the management Edge Function.
- Rotate Supabase service-role and VAPID private keys after suspected exposure.
- Pause public deployment if a critical authorization defect is found.

## Evidence handling
Limit access to incident artifacts. Do not paste credentials, private keys, or full health records into tickets or chat. Record hashes and metadata where possible.

## Exercises
Run a tabletop exercise before launch and at least annually. Record date, participants, scenario, findings, and remediation owners.

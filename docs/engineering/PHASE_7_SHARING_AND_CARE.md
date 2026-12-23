# Phase 7 — Sharing and Care

## Scope and safety model

Allow a user to share selected health-record categories with a caregiver without creating default cross-account access.

- The owner explicitly selects the recipient account, scopes, and expiry.
- The recipient must already have a confirmed account and explicitly accept the in-app invitation.
- A pending or declined invitation grants no access.
- All shared scopes are read-only. There is no caregiver write permission.
- The grant expires at a required timestamp no later than 365 days after creation.
- The owner can revoke pending or accepted access. RLS evaluates revocation and expiry on every database query. Revocation cannot retract information the recipient has already viewed or copied.
- Sharing and recipient decisions are written to the security audit log.
- Private document links are signed for 30 seconds. A link issued immediately before revocation may remain usable until that short token expires; revocation blocks new links immediately.

## Supported scopes

- `medications:read`
- `dose_history:read`
- `appointments:read`
- `measurements:read`
- `conditions:read`
- `documents:read`
- `prescriptions:read`

The database allow-list rejects every other scope. A caregiver sees only rows covered by accepted, unexpired, non-revoked grants.

## Invitation lifecycle

1. Owner creates an invitation for a confirmed existing account and selects one or more scopes.
2. The invitation appears in the recipient's **Shared with me** view. No health data is visible while it is pending.
3. Recipient accepts or declines. The decision is bound to the authenticated recipient ID, not an email or client-supplied user ID.
4. Acceptance activates only the selected read scopes. Decline leaves all owner data private.
5. The owner can revoke access. Expiry is enforced by RLS even if no cleanup job runs.
6. A declined or expired grant is retired when the owner creates a replacement invitation for the same recipient.

Invitations are currently in-app only. Outbound email delivery and invitations to people who have not yet registered are not part of this phase.

## Database and security implementation

- Migration: `20261223214030_caregiver_invitation_acceptance.sql`.
- `accepted_at` and `declined_at` distinguish pending, accepted, and declined invitations. Existing active grants are backfilled as accepted to preserve prior consent.
- `expires_at` is now mandatory and must be after creation.
- `has_active_access` is SECURITY INVOKER and checks authenticated grantee, accepted state, expiry, revocation, and exact scope.
- `accept_caregiver_access` and `decline_caregiver_access` are SECURITY INVOKER functions. RLS and a guard trigger prevent a grantee from changing grant owner, recipient, scopes, expiry, or revocation.
- Grant creation and owner revocation remain owner-bound audited SECURITY DEFINER RPCs with fixed search paths and EXECUTE revoked from PUBLIC.
- Medical-document Storage access uses the same accepted grant and `documents:read` scope.
- No service-role key is exposed to the browser.

## Automated acceptance

The PostgreSQL RLS suite covers:
- Unconfirmed recipient rejection and prevention of self-sharing.
- Invalid scopes, empty/expired expiry, and expiry beyond 365 days.
- Pending invitations expose no owner records.
- Acceptance enables only selected scopes.
- Decline never exposes owner records.
- Expired invitations cannot be accepted and expired grants expose no records.
- Grantees cannot alter scopes or other grant fields.
- Caregiver grants remain read-only.
- Owner revocation removes database access.
- Acceptance and decline are audited.
- Existing cross-tenant isolation and private Storage tests remain in the suite.

## Operational limitations

- No outbound invitation email is sent. The recipient must already have a confirmed account and open the app to accept.
- A previously issued signed document URL is a bearer token and can remain usable for at most 30 seconds after revocation or expiry. New URL creation is blocked immediately by Storage RLS.
- Supabase security advisor warnings for owner-bound SECURITY DEFINER RPCs are still present and must be reviewed as part of the wider production security review. The RLS helper was changed to SECURITY INVOKER to avoid an unnecessary bypass.
- Live two-account acceptance on the hosted project remains an external acceptance check; automated synthetic RLS tests do not substitute for it.

## Phase exit rule

Phase 7 implementation is complete when the migration is applied, the app supports owner invitation management and recipient acceptance/decline, all RLS/Storage and expiry/revocation tests pass, CI passes, and the changes are merged. Hosted two-account acceptance and outbound email delivery are separate operational/product follow-ups and must not be reported as completed unless actually tested or implemented.

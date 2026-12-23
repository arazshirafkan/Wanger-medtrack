-- Phase 7: require recipient acceptance before any caregiver data is exposed.
-- Existing active grants are preserved as accepted for backwards compatibility.

alter table public.access_grants
  add column if not exists accepted_at timestamptz,
  add column if not exists declined_at timestamptz;

update public.access_grants
   set accepted_at = created_at
 where accepted_at is null
   and declined_at is null
   and revoked_at is null;

alter table public.access_grants
  alter column expires_at set not null;

alter table public.access_grants
  add constraint access_grants_expiry_after_creation
    check (expires_at > created_at),
  add constraint access_grants_decision_exclusive
    check (accepted_at is null or declined_at is null),
  add constraint access_grants_decision_after_creation
    check (
      (accepted_at is null or accepted_at >= created_at)
      and (declined_at is null or declined_at >= created_at)
    );

create index if not exists access_grants_pending_grantee_idx
  on public.access_grants(grantee_user_id, expires_at)
  where accepted_at is null and declined_at is null and revoked_at is null;

-- The RLS helper can run as the caller: grantees already have SELECT access to
-- their own grant rows, so a SECURITY DEFINER bypass is unnecessary.
create or replace function public.has_active_access(p_owner_user_id uuid, p_scope text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
      from public.access_grants grant_row
     where grant_row.owner_user_id = p_owner_user_id
       and grant_row.grantee_user_id = (select auth.uid())
       and grant_row.revoked_at is null
       and grant_row.declined_at is null
       and grant_row.accepted_at is not null
       and grant_row.expires_at > now()
       and p_scope = any(grant_row.scopes)
  );
$$;

revoke all on function public.has_active_access(uuid, text) from public;
grant execute on function public.has_active_access(uuid, text) to authenticated;

-- Grant creation remains an owner-authorized, audited operation. Only confirmed
-- accounts are eligible; unknown and unconfirmed addresses receive the same error.
create or replace function public.create_caregiver_access(
  p_grantee_email text,
  p_scopes text[],
  p_expires_at timestamptz default (now() + interval '30 days')
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid := auth.uid();
  v_grantee_id uuid;
  v_email text := lower(trim(p_grantee_email));
  v_grant_id uuid;
  v_allowed_scopes text[] := array[
    'medications:read',
    'dose_history:read',
    'appointments:read',
    'measurements:read',
    'conditions:read',
    'documents:read',
    'prescriptions:read'
  ]::text[];
begin
  if v_owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'A valid account email is required' using errcode = '23514';
  end if;
  if p_scopes is null or cardinality(p_scopes) = 0 or not (p_scopes <@ v_allowed_scopes) then
    raise exception 'One or more access scopes are invalid' using errcode = '23514';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '365 days' then
    raise exception 'Access expiry must be within the next 365 days' using errcode = '23514';
  end if;

  select id into v_grantee_id
    from auth.users
   where lower(email) = v_email
     and email_confirmed_at is not null;

  if not found then
    raise exception 'Recipient is not eligible. A confirmed account is required.' using errcode = '23514';
  end if;
  if v_grantee_id = v_owner_id then raise exception 'You cannot share records with yourself' using errcode = '23514'; end if;

  -- A declined or expired grant no longer blocks a fresh invitation.
  update public.access_grants
     set revoked_at = now()
   where owner_user_id = v_owner_id
     and grantee_user_id = v_grantee_id
     and revoked_at is null
     and (declined_at is not null or expires_at <= now());

  insert into public.access_grants (
    owner_user_id, grantee_user_id, grantee_label, scopes, expires_at
  ) values (
    v_owner_id, v_grantee_id, v_email, p_scopes, p_expires_at
  ) returning id into v_grant_id;

  insert into public.security_audit_events (user_id, event_type, resource_type, resource_id)
  values (v_owner_id, 'caregiver_access_invited', 'access_grant', v_grant_id);

  return v_grant_id;
end;
$$;

revoke all on function public.create_caregiver_access(text, text[], timestamptz) from public;
grant execute on function public.create_caregiver_access(text, text[], timestamptz) to authenticated;

-- Recipient decisions are SECURITY INVOKER and constrained by RLS plus a trigger
-- that prevents a grantee from changing grant owner, scopes, expiry, or revocation.
create or replace function public.accept_caregiver_access(p_grant_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  update public.access_grants
     set accepted_at = now()
   where id = p_grant_id
     and grantee_user_id = v_actor
     and accepted_at is null
     and declined_at is null
     and revoked_at is null
     and expires_at > now();

  if not found then
    raise exception 'Invitation is unavailable, expired, or already decided' using errcode = '23514';
  end if;

end;
$$;

create or replace function public.decline_caregiver_access(p_grant_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;

  update public.access_grants
     set declined_at = now()
   where id = p_grant_id
     and grantee_user_id = v_actor
     and accepted_at is null
     and declined_at is null
     and revoked_at is null
     and expires_at > now();

  if not found then
    raise exception 'Invitation is unavailable, expired, or already decided' using errcode = '23514';
  end if;

end;
$$;

revoke all on function public.accept_caregiver_access(uuid) from public;
revoke all on function public.decline_caregiver_access(uuid) from public;
grant execute on function public.accept_caregiver_access(uuid) to authenticated;
grant execute on function public.decline_caregiver_access(uuid) to authenticated;

-- Grantees can decide only their own unexpired pending invitations.
create policy "grants_grantee_decide_pending"
on public.access_grants for update to authenticated
using (
  grantee_user_id = (select auth.uid())
  and accepted_at is null
  and declined_at is null
  and revoked_at is null
  and expires_at > now()
)
with check (
  grantee_user_id = (select auth.uid())
  and ((accepted_at is not null and declined_at is null) or (accepted_at is null and declined_at is not null))
);

-- Keep browser updates limited to decision fields, even if a future policy is
-- accidentally broadened. RLS remains the row-level boundary.
revoke update on public.access_grants from anon, authenticated;
grant update (accepted_at, declined_at) on public.access_grants to authenticated;

create or replace function public.guard_caregiver_grantee_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if old.grantee_user_id = (select auth.uid()) then
    if new.id is distinct from old.id
      or new.owner_user_id is distinct from old.owner_user_id
      or new.grantee_user_id is distinct from old.grantee_user_id
      or new.grantee_label is distinct from old.grantee_label
      or new.scopes is distinct from old.scopes
      or new.expires_at is distinct from old.expires_at
      or new.revoked_at is distinct from old.revoked_at
      or new.created_at is distinct from old.created_at
      or ((new.accepted_at is null) = (new.declined_at is null))
      or coalesce(new.accepted_at, new.declined_at) > now() + interval '1 minute'
    then
      raise exception 'Caregivers may only accept or decline their own pending invitation' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists access_grants_guard_grantee_update on public.access_grants;
create trigger access_grants_guard_grantee_update
before update on public.access_grants
for each row execute function public.guard_caregiver_grantee_update();

-- Audit recipient decisions from a database trigger rather than granting clients
-- write access to the general security audit table.
create or replace function public.audit_caregiver_grant_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.accepted_at is null and new.accepted_at is not null then
    insert into public.security_audit_events (user_id, event_type, resource_type, resource_id)
    values (new.grantee_user_id, 'caregiver_access_accepted', 'access_grant', new.id);
  elsif old.declined_at is null and new.declined_at is not null then
    insert into public.security_audit_events (user_id, event_type, resource_type, resource_id)
    values (new.grantee_user_id, 'caregiver_access_declined', 'access_grant', new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.audit_caregiver_grant_decision() from public;

drop trigger if exists access_grants_audit_decision on public.access_grants;
create trigger access_grants_audit_decision
after update of accepted_at, declined_at on public.access_grants
for each row execute function public.audit_caregiver_grant_decision();

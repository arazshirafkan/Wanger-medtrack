-- Phase 10: explicitly scoped, time-limited, read-only caregiver access.
alter table public.access_grants
  add column if not exists grantee_label text;

-- All grant creation and revocation must pass through audited RPCs.
drop policy if exists "grants_owner_insert" on public.access_grants;
drop policy if exists "grants_owner_update" on public.access_grants;

alter table public.access_grants
  add constraint access_grants_allowed_scopes
  check (scopes <@ array[
    'medications:read',
    'dose_history:read',
    'appointments:read',
    'measurements:read',
    'conditions:read',
    'documents:read',
    'prescriptions:read'
  ]::text[]);

create unique index if not exists access_grants_one_active_pair_idx
  on public.access_grants(owner_user_id, grantee_user_id)
  where revoked_at is null;

create or replace function public.has_active_access(p_owner_user_id uuid, p_scope text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.access_grants grant_row
     where grant_row.owner_user_id = p_owner_user_id
       and grant_row.grantee_user_id = auth.uid()
       and grant_row.revoked_at is null
       and (grant_row.expires_at is null or grant_row.expires_at > now())
       and p_scope = any(grant_row.scopes)
  );
$$;

revoke all on function public.has_active_access(uuid, text) from public;
grant execute on function public.has_active_access(uuid, text) to authenticated;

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
  if v_owner_id is null then raise exception 'Authentication required'; end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'A valid account email is required';
  end if;
  if p_scopes is null or cardinality(p_scopes) = 0 or not (p_scopes <@ v_allowed_scopes) then
    raise exception 'One or more access scopes are invalid';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '365 days' then
    raise exception 'Access expiry must be within the next 365 days';
  end if;

  select id into v_grantee_id
    from auth.users
   where lower(email) = v_email;

  if not found then
    raise exception 'The recipient must create an account before access can be granted';
  end if;
  if v_grantee_id = v_owner_id then raise exception 'You cannot share records with yourself'; end if;

  update public.access_grants
     set revoked_at = now()
   where owner_user_id = v_owner_id
     and grantee_user_id = v_grantee_id
     and revoked_at is null
     and expires_at is not null
     and expires_at <= now();

  insert into public.access_grants (
    owner_user_id, grantee_user_id, grantee_label, scopes, expires_at
  ) values (
    v_owner_id, v_grantee_id, v_email, p_scopes, p_expires_at
  ) returning id into v_grant_id;

  insert into public.security_audit_events (user_id, event_type, resource_type, resource_id)
  values (v_owner_id, 'caregiver_access_created', 'access_grant', v_grant_id);

  return v_grant_id;
end;
$$;

revoke all on function public.create_caregiver_access(text, text[], timestamptz) from public;
grant execute on function public.create_caregiver_access(text, text[], timestamptz) to authenticated;

create or replace function public.revoke_caregiver_access(p_grant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid := auth.uid();
begin
  if v_owner_id is null then raise exception 'Authentication required'; end if;

  update public.access_grants
     set revoked_at = now()
   where id = p_grant_id
     and owner_user_id = v_owner_id
     and revoked_at is null;

  if not found then raise exception 'Access grant not found or already revoked'; end if;

  insert into public.security_audit_events (user_id, event_type, resource_type, resource_id)
  values (v_owner_id, 'caregiver_access_revoked', 'access_grant', p_grant_id);
end;
$$;

revoke all on function public.revoke_caregiver_access(uuid) from public;
grant execute on function public.revoke_caregiver_access(uuid) to authenticated;

create policy "grants_grantee_select"
on public.access_grants for select to authenticated
using (grantee_user_id = (select auth.uid()));

create policy "medications_shared_select"
on public.medications for select to authenticated
using (public.has_active_access(user_id, 'medications:read'));

create policy "schedule_versions_shared_select"
on public.medication_schedule_versions for select to authenticated
using (public.has_active_access(user_id, 'medications:read'));

create policy "occurrences_shared_select"
on public.dose_occurrences for select to authenticated
using (public.has_active_access(user_id, 'dose_history:read'));

create policy "dose_events_shared_select"
on public.dose_events for select to authenticated
using (public.has_active_access(user_id, 'dose_history:read'));

create policy "appointments_shared_select"
on public.appointments for select to authenticated
using (public.has_active_access(user_id, 'appointments:read'));

create policy "measurements_shared_select"
on public.health_measurements for select to authenticated
using (public.has_active_access(user_id, 'measurements:read'));

create policy "conditions_shared_select"
on public.medical_conditions for select to authenticated
using (public.has_active_access(user_id, 'conditions:read'));

create policy "prescriptions_shared_select"
on public.prescriptions for select to authenticated
using (public.has_active_access(user_id, 'prescriptions:read'));

create policy "documents_shared_select"
on public.medical_documents for select to authenticated
using (public.has_active_access(user_id, 'documents:read'));

create policy "medical_documents_storage_select_shared"
on storage.objects for select to authenticated
using (
  bucket_id = 'medical-documents'
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.has_active_access((storage.foldername(name))[1]::uuid, 'documents:read')
    else false
  end
);

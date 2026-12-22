-- Phase 10: read-only, scoped caregiver access.
alter table public.access_grants
  add column if not exists grantee_email text;

create or replace function public.has_active_health_access(p_owner uuid, p_scope text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.access_grants g
    where g.owner_user_id = p_owner
      and g.grantee_user_id = auth.uid()
      and g.revoked_at is null
      and (g.expires_at is null or g.expires_at > now())
      and p_scope = any(g.scopes)
  );
$$;

revoke all on function public.has_active_health_access(uuid,text) from public, anon;
grant execute on function public.has_active_health_access(uuid,text) to authenticated;

create policy "grants_grantee_select" on public.access_grants
for select to authenticated using (grantee_user_id = (select auth.uid()));

create policy "medications_shared_select" on public.medications
for select to authenticated using (public.has_active_health_access(user_id, 'medications'));

create policy "schedule_versions_shared_select" on public.medication_schedule_versions
for select to authenticated using (public.has_active_health_access(user_id, 'medications'));

create policy "dose_occurrences_shared_select" on public.dose_occurrences
for select to authenticated using (public.has_active_health_access(user_id, 'dose_history'));

create policy "dose_events_shared_select" on public.dose_events
for select to authenticated using (public.has_active_health_access(user_id, 'dose_history'));

create policy "appointments_shared_select" on public.appointments
for select to authenticated using (public.has_active_health_access(user_id, 'appointments'));

create policy "measurements_shared_select" on public.health_measurements
for select to authenticated using (public.has_active_health_access(user_id, 'measurements'));

comment on function public.has_active_health_access(uuid,text) is
'Returns true only for the authenticated grantee with a non-revoked, non-expired grant and the requested scope. Shared access is read-only.';

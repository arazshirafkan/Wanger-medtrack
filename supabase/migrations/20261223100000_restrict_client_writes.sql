-- Tighten client write surfaces. Mutations now go through validated owner-scoped RPCs.
drop policy if exists medications_owner_insert on public.medications;
drop policy if exists medications_owner_update on public.medications;
drop policy if exists schedule_versions_owner_insert on public.medication_schedule_versions;
drop policy if exists occurrences_owner_insert on public.dose_occurrences;
drop policy if exists grants_owner_insert on public.access_grants;
drop policy if exists grants_owner_update on public.access_grants;

-- The RPC validates auth.uid() and explicitly filters every row by that identity.
-- SECURITY DEFINER is required because direct client INSERT policies are intentionally removed.
alter function public.ensure_dose_occurrences(integer) security definer;
revoke all on function public.ensure_dose_occurrences(integer) from public, anon;
grant execute on function public.ensure_dose_occurrences(integer) to authenticated;

comment on table public.access_grants is
'Caregiver grants are created and revoked only through the verified-email manage-caregiver-access Edge Function. Browser clients are read-only.';
comment on table public.medication_schedule_versions is
'Immutable schedule versions are written only through save_medication_with_schedule.';
comment on table public.dose_occurrences is
'Occurrences are generated only through authenticated or service-role generation functions; browser clients cannot forge occurrences.';

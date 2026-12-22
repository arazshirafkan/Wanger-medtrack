create or replace function public.archive_medication(p_medication_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  update public.medications
  set status = 'archived', archived_at = now(), updated_at = now()
  where id = p_medication_id and user_id = auth.uid() and status <> 'archived';

  if not found then raise exception 'Medication not found or already archived'; end if;

  delete from public.dose_occurrences o
  where o.user_id = auth.uid()
    and o.medication_id = p_medication_id
    and o.scheduled_for >= now()
    and not exists (
      select 1 from public.dose_events de
      where de.occurrence_id = o.id and de.user_id = auth.uid()
    );
end;
$$;

revoke all on function public.archive_medication(uuid) from public, anon;
grant execute on function public.archive_medication(uuid) to authenticated;

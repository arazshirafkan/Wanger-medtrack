-- Preserve the established P0001 conflict contract for ordinary dose-event idempotency.
create or replace function public.record_dose_event(
  p_occurrence_id uuid,
  p_event_type text,
  p_idempotency_key uuid,
  p_note text default null,
  p_correction_of uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_existing public.dose_events%rowtype;
begin
  if v_user_id is null then raise exception using errcode = '28000', message = 'Authentication required'; end if;
  if p_event_type not in ('taken', 'skipped', 'uncertain') then
    raise exception using errcode = '22023', message = 'Invalid user-reported dose status';
  end if;
  if p_idempotency_key is null then raise exception using errcode = '22004', message = 'Idempotency key is required'; end if;
  if p_note is not null and length(p_note) > 1000 then raise exception using errcode = '22001', message = 'Note is too long'; end if;

  perform 1 from public.dose_occurrences
   where id = p_occurrence_id and user_id = v_user_id
   for update;
  if not found then raise exception using errcode = '42501', message = 'Dose occurrence not found'; end if;

  insert into public.dose_events (
    occurrence_id, user_id, event_type, idempotency_key, note, correction_of, reported_at
  ) values (
    p_occurrence_id, v_user_id, p_event_type, p_idempotency_key, p_note, p_correction_of, clock_timestamp()
  )
  on conflict (idempotency_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select * into v_existing
      from public.dose_events
     where idempotency_key = p_idempotency_key
       and user_id = v_user_id;
    if not found then
      raise exception 'Idempotency key already belongs to another user';
    end if;
    if v_existing.occurrence_id <> p_occurrence_id
       or v_existing.event_type <> p_event_type
       or v_existing.note is distinct from p_note
       or v_existing.correction_of is distinct from p_correction_of then
      raise exception 'Idempotency key was already used for a different dose event';
    end if;
    return v_existing.id;
  end if;

  return v_event_id;
end;
$$;

alter function public.record_dose_event(uuid, text, uuid, text, uuid) owner to postgres;
revoke all on function public.record_dose_event(uuid, text, uuid, text, uuid) from public, anon;
grant execute on function public.record_dose_event(uuid, text, uuid, text, uuid) to authenticated;

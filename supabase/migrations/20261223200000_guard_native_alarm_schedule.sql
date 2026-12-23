-- Refuse native snoozes for medication occurrences that are no longer active.
create or replace function public.record_native_alarm_snooze(
  p_occurrence_id uuid,
  p_idempotency_key uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_snoozed_until timestamptz;
  v_existing_occurrence_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_occurrence_id is null or p_idempotency_key is null then
    raise exception using errcode = '22004', message = 'Occurrence and idempotency key are required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':native-action:' || p_idempotency_key::text, 0));

  if not exists (
    select 1
    from public.dose_occurrences o
    join public.medications m
      on m.id = o.medication_id and m.user_id = o.user_id
    join public.medication_schedule_versions s
      on s.id = o.schedule_version_id
      and s.medication_id = o.medication_id
      and s.user_id = o.user_id
    where o.id = p_occurrence_id
      and o.user_id = v_user_id
      and m.status = 'active'
      and (s.effective_until is null or o.scheduled_for < s.effective_until)
  ) then
    raise exception using errcode = '42501', message = 'Active dose occurrence not found';
  end if;

  if exists (
    select 1 from public.dose_events
    where occurrence_id = p_occurrence_id and user_id = v_user_id
  ) then
    raise exception using errcode = '23514', message = 'This dose already has a reported status';
  end if;

  select occurrence_id, snoozed_until
    into v_existing_occurrence_id, v_snoozed_until
  from public.native_alarm_actions
  where user_id = v_user_id and idempotency_key = p_idempotency_key;

  if v_snoozed_until is not null then
    if v_existing_occurrence_id <> p_occurrence_id then
      raise exception using errcode = '23514', message = 'Idempotency key was already used for another dose occurrence';
    end if;
    return v_snoozed_until;
  end if;

  v_snoozed_until := clock_timestamp() + interval '5 minutes';
  insert into public.native_alarm_actions(
    user_id, occurrence_id, action, idempotency_key, snoozed_until
  ) values (
    v_user_id, p_occurrence_id, 'snoozed', p_idempotency_key, v_snoozed_until
  );

  return v_snoozed_until;
end;
$$;

alter function public.record_native_alarm_snooze(uuid, uuid) owner to postgres;
revoke all on function public.record_native_alarm_snooze(uuid, uuid) from public, anon;
grant execute on function public.record_native_alarm_snooze(uuid, uuid) to authenticated;

-- Serialize native alarm actions with ordinary dose events and make "taken" idempotent.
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
      raise exception using errcode = '23505', message = 'Idempotency key already belongs to another user';
    end if;
    if v_existing.occurrence_id <> p_occurrence_id
       or v_existing.event_type <> p_event_type
       or v_existing.note is distinct from p_note
       or v_existing.correction_of is distinct from p_correction_of then
      raise exception using errcode = '23514', message = 'Idempotency key was already used for a different dose event';
    end if;
    return v_existing.id;
  end if;

  return v_event_id;
end;
$$;

create or replace function public.record_native_alarm_taken(
  p_occurrence_id uuid,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_existing public.dose_events%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_occurrence_id is null or p_idempotency_key is null then
    raise exception using errcode = '22004', message = 'Occurrence and idempotency key are required';
  end if;

  perform 1 from public.dose_occurrences
   where id = p_occurrence_id and user_id = v_user_id
   for update;
  if not found then
    raise exception using errcode = '42501', message = 'Dose occurrence not found';
  end if;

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

  select * into v_existing
  from public.dose_events
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.user_id <> v_user_id
       or v_existing.occurrence_id <> p_occurrence_id
       or v_existing.event_type <> 'taken'
       or v_existing.note is distinct from 'native_alarm_action:taken'
       or v_existing.correction_of is not null then
      raise exception using errcode = '23514', message = 'Idempotency key was already used for another event';
    end if;
    return v_existing.id;
  end if;

  if exists (
    select 1 from public.dose_events
    where occurrence_id = p_occurrence_id and user_id = v_user_id
  ) then
    raise exception using errcode = '23514', message = 'This dose already has a reported status';
  end if;

  insert into public.dose_events (
    occurrence_id, user_id, event_type, idempotency_key, note, correction_of, reported_at
  ) values (
    p_occurrence_id, v_user_id, 'taken', p_idempotency_key,
    'native_alarm_action:taken', null, clock_timestamp()
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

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

  perform 1 from public.dose_occurrences
   where id = p_occurrence_id and user_id = v_user_id
   for update;
  if not found then
    raise exception using errcode = '42501', message = 'Dose occurrence not found';
  end if;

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

alter function public.record_dose_event(uuid, text, uuid, text, uuid) owner to postgres;
alter function public.record_native_alarm_taken(uuid, uuid) owner to postgres;
alter function public.record_native_alarm_snooze(uuid, uuid) owner to postgres;

revoke all on function public.record_dose_event(uuid, text, uuid, text, uuid) from public, anon;
grant execute on function public.record_dose_event(uuid, text, uuid, text, uuid) to authenticated;
revoke all on function public.record_native_alarm_taken(uuid, uuid) from public, anon;
grant execute on function public.record_native_alarm_taken(uuid, uuid) to authenticated;
revoke all on function public.record_native_alarm_snooze(uuid, uuid) from public, anon;
grant execute on function public.record_native_alarm_snooze(uuid, uuid) to authenticated;

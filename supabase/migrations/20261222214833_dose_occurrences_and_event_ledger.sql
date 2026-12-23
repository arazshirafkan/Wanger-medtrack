-- Phase 5: deterministic occurrence generation and append-only user-reported dose events.

-- Occurrences and dose events are created only through validated security-definer RPCs.
drop policy if exists "occurrences_owner_insert" on public.dose_occurrences;
drop policy if exists "dose_events_owner_insert" on public.dose_events;

alter table public.dose_events
  add column if not exists idempotency_key uuid not null default gen_random_uuid();

create unique index if not exists dose_events_idempotency_key_idx
  on public.dose_events(idempotency_key);

alter table public.dose_events
  add constraint dose_events_id_user_unique unique (id, user_id);

alter table public.dose_events
  drop constraint if exists dose_events_correction_of_fkey;

alter table public.dose_events
  add constraint dose_events_correction_same_owner_fkey
  foreign key (correction_of, user_id)
  references public.dose_events(id, user_id)
  on delete restrict;

create or replace function public.guard_dose_event_correction()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_original public.dose_events%rowtype;
begin
  if new.correction_of is not null then
    select * into v_original
      from public.dose_events
     where id = new.correction_of and user_id = new.user_id;

    if not found then
      raise exception 'Correction target not found';
    end if;
    if v_original.occurrence_id <> new.occurrence_id then
      raise exception 'A correction must refer to the same dose occurrence';
    end if;
    if v_original.event_type = new.event_type then
      raise exception 'A correction must change the reported status';
    end if;
    if new.reported_at <= v_original.reported_at then
      raise exception 'A correction must have a later reported timestamp';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists dose_event_correction_guard on public.dose_events;
create trigger dose_event_correction_guard
before insert on public.dose_events
for each row execute function public.guard_dose_event_correction();

create or replace function public.generate_dose_occurrences(
  p_start_date date,
  p_end_date date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_inserted integer := 0;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'A valid date range is required';
  end if;
  if p_end_date - p_start_date > 30 then
    raise exception 'A maximum 31-day generation window is allowed';
  end if;

  insert into public.dose_occurrences (
    medication_id, schedule_version_id, user_id, scheduled_for, timezone
  )
  select
    medication.id,
    schedule.id,
    v_user_id,
    ((calendar.day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone),
    schedule.schedule_timezone
  from public.medications medication
  join public.medication_schedule_versions schedule
    on schedule.medication_id = medication.id
   and schedule.user_id = medication.user_id
  cross join generate_series(p_start_date, p_end_date, interval '1 day') as calendar(day)
  cross join lateral jsonb_array_elements(schedule.schedule) as rule(value)
  where medication.user_id = v_user_id
    and medication.status = 'active'
    and ((calendar.day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone) >= schedule.effective_from
    and (schedule.effective_until is null
      or ((calendar.day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone) < schedule.effective_until)
    and (rule.value->'days_of_week') @> jsonb_build_array(extract(dow from calendar.day)::integer)
  on conflict (user_id, medication_id, scheduled_for) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.generate_dose_occurrences(date, date) from public;
grant execute on function public.generate_dose_occurrences(date, date) to authenticated;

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
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_existing public.dose_events%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_event_type not in ('taken', 'skipped', 'uncertain') then
    raise exception 'Invalid user-reported dose status';
  end if;
  if p_idempotency_key is null then raise exception 'Idempotency key is required'; end if;
  if p_note is not null and length(p_note) > 1000 then raise exception 'Note is too long'; end if;

  perform 1 from public.dose_occurrences
   where id = p_occurrence_id and user_id = v_user_id;
  if not found then raise exception 'Dose occurrence not found'; end if;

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

revoke all on function public.record_dose_event(uuid, text, uuid, text, uuid) from public;
grant execute on function public.record_dose_event(uuid, text, uuid, text, uuid) to authenticated;

-- Phase 5: deterministic dose occurrence generation and event-ledger constraints.
-- This migration is safe to apply repeatedly in a dedicated Supabase project.

create or replace function public.ensure_dose_occurrences(p_days integer default 14)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  created_count integer := 0;
  generation_time timestamptz := clock_timestamp();
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_days < 1 or p_days > 31 then
    raise exception 'p_days must be between 1 and 31';
  end if;

  insert into public.dose_occurrences (
    medication_id, schedule_version_id, user_id, scheduled_for, timezone
  )
  select
    m.id,
    sv.id,
    auth.uid(),
    ((local_day.day_value + (rule.value ->> 'local_time')::time) at time zone sv.schedule_timezone),
    sv.schedule_timezone
  from public.medications m
  join public.medication_schedule_versions sv
    on sv.medication_id = m.id and sv.user_id = m.user_id
  cross join generate_series(
    (generation_time at time zone sv.schedule_timezone)::date,
    (generation_time at time zone sv.schedule_timezone)::date + (p_days - 1),
    interval '1 day'
  ) as local_day(day_value)
  cross join lateral jsonb_array_elements(sv.schedule) as rule(value)
  where m.user_id = auth.uid()
    and m.status = 'active'
    and sv.effective_from <= generation_time
    and (sv.effective_until is null or sv.effective_until > generation_time)
    and rule.value ? 'local_time'
    and (rule.value ->> 'local_time') ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
    and (
      not (rule.value ? 'days_of_week')
      or extract(dow from local_day.day_value)::integer = any (
        array(select jsonb_array_elements_text(rule.value -> 'days_of_week')::integer)
      )
    )
  on conflict (user_id, medication_id, scheduled_for) do nothing;

  get diagnostics created_count = row_count;
  return created_count;
end;
$$;

revoke all on function public.ensure_dose_occurrences(integer) from public;
grant execute on function public.ensure_dose_occurrences(integer) to authenticated;

-- Every correction is a new event linked to an earlier event for the same occurrence.
create or replace function public.validate_dose_event_correction()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  original public.dose_events%rowtype;
begin
  if new.correction_of is null then
    return new;
  end if;

  select * into original
  from public.dose_events
  where id = new.correction_of
    and user_id = new.user_id
    and occurrence_id = new.occurrence_id;

  if not found then
    raise exception 'Correction must reference an event for the same user and occurrence';
  end if;
  if original.id = new.id then
    raise exception 'An event cannot correct itself';
  end if;
  return new;
end;
$$;

drop trigger if exists dose_event_correction_guard on public.dose_events;
create trigger dose_event_correction_guard
before insert on public.dose_events
for each row execute function public.validate_dose_event_correction();

comment on function public.ensure_dose_occurrences(integer) is
'Creates missing dose occurrences from active user-owned schedule versions. It never creates dose events or infers ingestion.';

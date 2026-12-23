-- Keep calendar dates timezone-free until the intended local clock time is
-- converted to an absolute instant. generate_series(date,date,interval) can
-- resolve to timestamptz, which caused the timezone offset to be applied twice.
create or replace function public.generate_dose_occurrences(
  p_start_date date,
  p_end_date date
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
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
    ((calendar.local_day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone),
    schedule.schedule_timezone
  from public.medications medication
  join public.medication_schedule_versions schedule
    on schedule.medication_id = medication.id
   and schedule.user_id = medication.user_id
  cross join generate_series(
    p_start_date::timestamp without time zone,
    p_end_date::timestamp without time zone,
    interval '1 day'
  ) as calendar(local_day)
  cross join lateral jsonb_array_elements(schedule.schedule) as rule(value)
  where medication.user_id = v_user_id
    and medication.status = 'active'
    and ((calendar.local_day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone) >= schedule.effective_from
    and (schedule.effective_until is null
      or ((calendar.local_day + (rule.value->>'local_time')::time) at time zone schedule.schedule_timezone) < schedule.effective_until)
    and (rule.value->'days_of_week') @> jsonb_build_array(extract(dow from calendar.local_day)::integer)
  on conflict (user_id, medication_id, scheduled_for) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.generate_dose_occurrences(date, date) from public;
grant execute on function public.generate_dose_occurrences(date, date) to authenticated;

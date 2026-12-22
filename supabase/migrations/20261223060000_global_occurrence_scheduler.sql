-- Server-side occurrence generation for all users. Only service_role may execute.
create or replace function public.generate_all_dose_occurrences(p_days integer default 14)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  created_count integer := 0;
begin
  if p_days < 1 or p_days > 31 then raise exception 'p_days must be between 1 and 31'; end if;

  insert into public.dose_occurrences (
    medication_id, schedule_version_id, user_id, scheduled_for, timezone
  )
  select
    m.id,
    sv.id,
    m.user_id,
    ((local_day.day_value + (rule.value ->> 'local_time')::time) at time zone sv.schedule_timezone),
    sv.schedule_timezone
  from public.medications m
  join public.medication_schedule_versions sv
    on sv.medication_id = m.id and sv.user_id = m.user_id
  cross join generate_series(
    (now() at time zone sv.schedule_timezone)::date,
    (now() at time zone sv.schedule_timezone)::date + (p_days - 1),
    interval '1 day'
  ) as local_day(day_value)
  cross join lateral jsonb_array_elements(sv.schedule) as rule(value)
  where m.status = 'active'
    and sv.effective_from <= now()
    and (sv.effective_until is null or sv.effective_until > now())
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

revoke all on function public.generate_all_dose_occurrences(integer) from public, anon, authenticated;
grant execute on function public.generate_all_dose_occurrences(integer) to service_role;

-- Supabase projects support pg_cron. Keep local PostgreSQL test environments portable.
do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    execute $schedule$
      select cron.schedule(
        'wanger-medtrack-generate-dose-occurrences',
        '*/15 * * * *',
        'select public.generate_all_dose_occurrences(14);'
      )
    $schedule$;
  else
    raise notice 'pg_cron is unavailable in this database; configure an external occurrence scheduler.';
  end if;
end
$cron$;

-- Phase 4: secure five-minute snooze for a single scheduled dose reminder.
create or replace function public.snooze_reminder(p_occurrence_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_scheduled_for timestamptz;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_occurrence_id is null then
    raise exception using errcode = '22004', message = 'Dose occurrence is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || p_occurrence_id::text, 0));

  if not exists (
    select 1 from public.dose_occurrences
    where id = p_occurrence_id and user_id = v_user_id
  ) then
    raise exception using errcode = '42501', message = 'Dose occurrence not found';
  end if;

  if exists (
    select 1 from public.dose_events
    where occurrence_id = p_occurrence_id and user_id = v_user_id
  ) then
    raise exception using errcode = '23514', message = 'This dose already has a reported status';
  end if;

  if not exists (
    select 1 from public.reminder_preferences
    where user_id = v_user_id and enabled = true
  ) or not exists (
    select 1 from public.push_subscriptions
    where user_id = v_user_id
  ) then
    raise exception using errcode = '55000', message = 'Medication reminders are not enabled on this device';
  end if;

  select scheduled_for into v_scheduled_for
  from public.notification_jobs
  where user_id = v_user_id
    and occurrence_id = p_occurrence_id
    and status = 'pending'
    and scheduled_for > v_now
    and scheduled_for <= v_now + interval '6 minutes'
  order by scheduled_for
  limit 1;

  if v_scheduled_for is not null then
    return v_scheduled_for;
  end if;

  v_scheduled_for := v_now + interval '5 minutes';
  insert into public.notification_jobs (
    user_id, occurrence_id, scheduled_for, status, attempts, next_attempt_at
  ) values (
    v_user_id, p_occurrence_id, v_scheduled_for, 'pending', 0, v_scheduled_for
  );

  return v_scheduled_for;
end;
$$;

alter function public.snooze_reminder(uuid) owner to postgres;
revoke all on function public.snooze_reminder(uuid) from public, anon;
grant execute on function public.snooze_reminder(uuid) to authenticated;

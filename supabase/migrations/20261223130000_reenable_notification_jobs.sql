-- Re-enable future reminder jobs after a user re-enables browser notifications.
-- This migration runs after processing_started_at is introduced.

create or replace function public.set_reminder_preferences(
  p_enabled boolean,
  p_quiet_hours_start time,
  p_quiet_hours_end time,
  p_timezone text
)
returns void
language plpgsql
security definer
set search_path = public
as $preferences$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if (p_quiet_hours_start is null) <> (p_quiet_hours_end is null) then
    raise exception 'Both quiet-hours boundaries must be supplied together';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'A valid IANA timezone is required';
  end if;

  insert into public.reminder_preferences(user_id, enabled, quiet_hours_start, quiet_hours_end, timezone, updated_at)
  values (auth.uid(), p_enabled, p_quiet_hours_start, p_quiet_hours_end, p_timezone, now())
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    quiet_hours_start = excluded.quiet_hours_start,
    quiet_hours_end = excluded.quiet_hours_end,
    timezone = excluded.timezone,
    updated_at = now();

  if p_enabled then
    insert into public.notification_jobs as current_job(user_id, occurrence_id, scheduled_for)
    select o.user_id, o.id, o.scheduled_for
    from public.dose_occurrences o
    where o.user_id = auth.uid()
      and o.scheduled_for >= now()
      and exists (select 1 from public.push_subscriptions ps where ps.user_id = auth.uid())
    on conflict (user_id, occurrence_id, scheduled_for) do update set
      status = 'pending',
      attempts = 0,
      next_attempt_at = null,
      processing_started_at = null
    where current_job.status = 'cancelled';
  else
    update public.notification_jobs
    set status = 'cancelled',
        next_attempt_at = null,
        processing_started_at = null
    where user_id = auth.uid()
      and status in ('pending', 'processing');
  end if;
end;
$preferences$;

create or replace function public.enqueue_future_notifications_for_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $enqueue$
begin
  if coalesce((
    select rp.enabled from public.reminder_preferences rp where rp.user_id = new.user_id
  ), true) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for)
    select o.user_id, o.id, o.scheduled_for
    from public.dose_occurrences o
    where o.user_id = new.user_id
      and o.scheduled_for >= now()
    on conflict (user_id, occurrence_id, scheduled_for) do update set
      status = 'pending',
      attempts = 0,
      next_attempt_at = null,
      processing_started_at = null
    where public.notification_jobs.status = 'cancelled';
  end if;
  return new;
end;
$enqueue$;

revoke all on function public.set_reminder_preferences(boolean,time,time,text) from public, anon;
grant execute on function public.set_reminder_preferences(boolean,time,time,text) to authenticated;
revoke all on function public.enqueue_future_notifications_for_subscription() from public, anon, authenticated;

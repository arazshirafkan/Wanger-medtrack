-- Do not create push jobs for schedule occurrences whose local scheduled instant is already past.
update public.notification_jobs
set status = 'cancelled',
    next_attempt_at = null,
    processing_started_at = null
where status = 'pending'
  and scheduled_for < now();

create or replace function public.enqueue_occurrence_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $enqueue$
begin
  if new.scheduled_for >= now()
    and exists (
      select 1 from public.push_subscriptions ps where ps.user_id = new.user_id
    )
    and coalesce((
      select rp.enabled from public.reminder_preferences rp where rp.user_id = new.user_id
    ), true) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for)
    values (new.user_id, new.id, new.scheduled_for)
    on conflict (user_id, occurrence_id, scheduled_for) do nothing;
  end if;
  return new;
end;
$enqueue$;

revoke all on function public.enqueue_occurrence_notification() from public, anon, authenticated;

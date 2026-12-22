-- Phase 11 hardening: retry scheduling, worker leases, and explicit opt-in queue management.
alter table public.notification_jobs
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists processing_started_at timestamptz;

create index if not exists notification_jobs_retry_idx
  on public.notification_jobs(status, next_attempt_at, scheduled_for)
  where status in ('pending', 'processing');

alter table public.push_subscriptions
  add constraint push_subscriptions_https_endpoint_check
  check (left(endpoint, 8) = 'https://' and length(endpoint) <= 2048);

-- Browser clients may read their own preferences, but changes go through a single audited RPC.
drop policy if exists reminder_preferences_owner_all on public.reminder_preferences;
create policy reminder_preferences_owner_select
on public.reminder_preferences for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.enqueue_reminder_for_occurrence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.push_subscriptions ps where ps.user_id = new.user_id)
     and exists (select 1 from public.reminder_preferences rp where rp.user_id = new.user_id and rp.enabled) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for, status, next_attempt_at)
    values (new.user_id, new.id, new.scheduled_for, 'pending', now())
    on conflict (user_id, occurrence_id, scheduled_for)
    do update set
      status = 'pending',
      attempts = 0,
      next_attempt_at = now(),
      processing_started_at = null
    where notification_jobs.status in ('cancelled', 'failed');
  end if;
  return new;
end;
$$;

drop trigger if exists dose_occurrence_enqueue_reminder on public.dose_occurrences;
create trigger dose_occurrence_enqueue_reminder
after insert on public.dose_occurrences
for each row execute function public.enqueue_reminder_for_occurrence();

create or replace function public.enqueue_future_reminders_for_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.reminder_preferences rp where rp.user_id = new.user_id and rp.enabled) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for, status, next_attempt_at)
    select o.user_id, o.id, o.scheduled_for, 'pending', now()
    from public.dose_occurrences o
    where o.user_id = new.user_id
      and o.scheduled_for >= now()
      and not exists (select 1 from public.dose_events e where e.occurrence_id = o.id)
    on conflict (user_id, occurrence_id, scheduled_for)
    do update set
      status = 'pending',
      attempts = 0,
      next_attempt_at = now(),
      processing_started_at = null
    where notification_jobs.status in ('cancelled', 'failed');
  end if;
  return new;
end;
$$;

drop trigger if exists push_subscription_enqueue_future on public.push_subscriptions;
create trigger push_subscription_enqueue_future
after insert or update on public.push_subscriptions
for each row execute function public.enqueue_future_reminders_for_subscription();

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
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if (p_quiet_hours_start is null) <> (p_quiet_hours_end is null) then
    raise exception 'Both quiet-hours times must be provided together';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'A valid IANA timezone is required';
  end if;

  insert into public.reminder_preferences(user_id, enabled, quiet_hours_start, quiet_hours_end, timezone, updated_at)
  values (v_user_id, p_enabled, p_quiet_hours_start, p_quiet_hours_end, p_timezone, now())
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    quiet_hours_start = excluded.quiet_hours_start,
    quiet_hours_end = excluded.quiet_hours_end,
    timezone = excluded.timezone,
    updated_at = now();

  insert into public.user_preferences(user_id, reminder_enabled)
  values (v_user_id, p_enabled)
  on conflict (user_id) do update set reminder_enabled = excluded.reminder_enabled, updated_at = now();

  if p_enabled and exists (select 1 from public.push_subscriptions where user_id = v_user_id) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for, status, next_attempt_at)
    select o.user_id, o.id, o.scheduled_for, 'pending', now()
    from public.dose_occurrences o
    where o.user_id = v_user_id
      and o.scheduled_for >= now()
      and not exists (select 1 from public.dose_events e where e.occurrence_id = o.id)
    on conflict (user_id, occurrence_id, scheduled_for)
    do update set
      status = 'pending',
      attempts = 0,
      next_attempt_at = now(),
      processing_started_at = null
    where notification_jobs.status in ('cancelled', 'failed');
  else
    update public.notification_jobs
    set status = 'cancelled', processing_started_at = null
    where user_id = v_user_id and status in ('pending', 'processing');
  end if;
end;
$$;

revoke all on function public.enqueue_reminder_for_occurrence() from public, anon, authenticated;
revoke all on function public.enqueue_future_reminders_for_subscription() from public, anon, authenticated;
revoke all on function public.set_reminder_preferences(boolean, time, time, text) from public, anon;
grant execute on function public.set_reminder_preferences(boolean, time, time, text) to authenticated;

create or replace function public.cancel_reminder_after_dose_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notification_jobs
  set status = 'cancelled', processing_started_at = null
  where occurrence_id = new.occurrence_id
    and user_id = new.user_id
    and status in ('pending', 'processing');
  return new;
end;
$$;

drop trigger if exists dose_event_cancel_reminder on public.dose_events;
create trigger dose_event_cancel_reminder
after insert on public.dose_events
for each row execute function public.cancel_reminder_after_dose_event();

revoke all on function public.cancel_reminder_after_dose_event() from public, anon, authenticated;

-- These security-definer routines explicitly bind all writes to auth.uid() or trigger row ownership.
-- Bypassing table RLS inside the definer is safe only because every user-facing routine validates ownership.
alter function public.generate_dose_occurrences(date, date) set row_security = off;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) set row_security = off;
alter function public.revise_medication_schedule(uuid, jsonb, text) set row_security = off;

alter function public.generate_dose_occurrences(date, date) owner to postgres;
alter function public.generate_dose_occurrences(date, date) security definer;
alter function public.generate_dose_occurrences(date, date) set row_security = off;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) owner to postgres;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) security definer;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) set row_security = off;
alter function public.revise_medication_schedule(uuid, jsonb, text) owner to postgres;
alter function public.revise_medication_schedule(uuid, jsonb, text) security definer;
alter function public.revise_medication_schedule(uuid, jsonb, text) set row_security = off;
alter function public.set_reminder_preferences(boolean, time, time, text) owner to postgres;
alter function public.set_reminder_preferences(boolean, time, time, text) security definer;
alter function public.set_reminder_preferences(boolean, time, time, text) set row_security = off;

-- Reserve AI capacity before calling the external provider so concurrent requests cannot bypass limits.
alter table public.ai_request_audit
  drop constraint if exists ai_request_audit_outcome_check;
alter table public.ai_request_audit
  add constraint ai_request_audit_outcome_check
  check (outcome in ('started', 'allowed', 'blocked', 'error'));

create or replace function public.reserve_ai_request(
  p_user_id uuid,
  p_task_category text,
  p_provider text,
  p_model text,
  p_hourly_limit integer default 15
)
returns uuid
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_count integer;
  v_audit_id uuid;
begin
  if p_user_id is null or p_task_category is null or length(trim(p_task_category)) = 0 then
    raise exception 'User and task category are required';
  end if;
  if p_hourly_limit < 1 or p_hourly_limit > 100 then
    raise exception 'Invalid hourly request limit';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select count(*) into v_count
  from public.ai_request_audit
  where user_id = p_user_id
    and created_at >= now() - interval '1 hour';

  if v_count >= p_hourly_limit then
    return null;
  end if;

  insert into public.ai_request_audit(user_id, provider, model, task_category, outcome)
  values (p_user_id, p_provider, p_model, p_task_category, 'started')
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

alter function public.reserve_ai_request(uuid, text, text, text, integer) owner to postgres;
alter function public.reserve_ai_request(uuid, text, text, text, integer) security definer;
alter function public.reserve_ai_request(uuid, text, text, text, integer) set row_security = off;
revoke all on function public.reserve_ai_request(uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_request(uuid, text, text, text, integer) to service_role;

-- Harden all SECURITY DEFINER routines: fixed search_path, explicit owner, and narrow EXECUTE grants.
alter function public.generate_dose_occurrences(date, date) owner to postgres;
alter function public.generate_dose_occurrences(date, date) set search_path = public, pg_temp;
alter function public.generate_dose_occurrences(date, date) set row_security = off;
revoke all on function public.generate_dose_occurrences(date, date) from public, anon;
grant execute on function public.generate_dose_occurrences(date, date) to authenticated;

alter function public.record_dose_event(uuid, text, uuid, text, uuid) owner to postgres;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) set search_path = public, pg_temp;
alter function public.record_dose_event(uuid, text, uuid, text, uuid) set row_security = off;
revoke all on function public.record_dose_event(uuid, text, uuid, text, uuid) from public, anon;
grant execute on function public.record_dose_event(uuid, text, uuid, text, uuid) to authenticated;

alter function public.revise_medication_schedule(uuid, jsonb, text) owner to postgres;
alter function public.revise_medication_schedule(uuid, jsonb, text) set search_path = public, pg_temp;
alter function public.revise_medication_schedule(uuid, jsonb, text) set row_security = off;
revoke all on function public.revise_medication_schedule(uuid, jsonb, text) from public, anon;
grant execute on function public.revise_medication_schedule(uuid, jsonb, text) to authenticated;

alter function public.has_active_access(uuid, text) owner to postgres;
alter function public.has_active_access(uuid, text) set search_path = public, pg_temp;
alter function public.has_active_access(uuid, text) set row_security = off;
revoke all on function public.has_active_access(uuid, text) from public, anon;
grant execute on function public.has_active_access(uuid, text) to authenticated;

alter function public.create_caregiver_access(text, text[], timestamptz) owner to postgres;
alter function public.create_caregiver_access(text, text[], timestamptz) set search_path = public, pg_temp;
alter function public.create_caregiver_access(text, text[], timestamptz) set row_security = off;
revoke all on function public.create_caregiver_access(text, text[], timestamptz) from public, anon;
grant execute on function public.create_caregiver_access(text, text[], timestamptz) to authenticated;

alter function public.revoke_caregiver_access(uuid) owner to postgres;
alter function public.revoke_caregiver_access(uuid) set search_path = public, pg_temp;
alter function public.revoke_caregiver_access(uuid) set row_security = off;
revoke all on function public.revoke_caregiver_access(uuid) from public, anon;
grant execute on function public.revoke_caregiver_access(uuid) to authenticated;

alter function public.enqueue_reminder_for_occurrence() owner to postgres;
alter function public.enqueue_reminder_for_occurrence() set search_path = public, pg_temp;
alter function public.enqueue_reminder_for_occurrence() set row_security = off;
revoke all on function public.enqueue_reminder_for_occurrence() from public, anon, authenticated;

alter function public.enqueue_future_reminders_for_subscription() owner to postgres;
alter function public.enqueue_future_reminders_for_subscription() set search_path = public, pg_temp;
alter function public.enqueue_future_reminders_for_subscription() set row_security = off;
revoke all on function public.enqueue_future_reminders_for_subscription() from public, anon, authenticated;

alter function public.cancel_reminder_after_dose_event() owner to postgres;
alter function public.cancel_reminder_after_dose_event() set search_path = public, pg_temp;
alter function public.cancel_reminder_after_dose_event() set row_security = off;
revoke all on function public.cancel_reminder_after_dose_event() from public, anon, authenticated;

alter function public.set_reminder_preferences(boolean, time, time, text) owner to postgres;
alter function public.set_reminder_preferences(boolean, time, time, text) set search_path = public, pg_temp;
alter function public.set_reminder_preferences(boolean, time, time, text) set row_security = off;
revoke all on function public.set_reminder_preferences(boolean, time, time, text) from public, anon;
grant execute on function public.set_reminder_preferences(boolean, time, time, text) to authenticated;

alter function public.reserve_ai_request(uuid, text, text, text, integer) owner to postgres;
alter function public.reserve_ai_request(uuid, text, text, text, integer) set search_path = public, pg_temp;
alter function public.reserve_ai_request(uuid, text, text, text, integer) set row_security = off;
revoke all on function public.reserve_ai_request(uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_request(uuid, text, text, text, integer) to service_role;

-- Only verified accounts can receive caregiver access.
create or replace function public.require_verified_caregiver_grantee()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not exists (
    select 1 from auth.users u
    where u.id = new.grantee_user_id
      and u.email_confirmed_at is not null
  ) then
    raise exception using errcode = '23514', message = 'Caregiver account email must be verified';
  end if;
  return new;
end;
$$;

alter function public.require_verified_caregiver_grantee() owner to postgres;
alter function public.require_verified_caregiver_grantee() set search_path = public, pg_temp;
alter function public.require_verified_caregiver_grantee() set row_security = off;
revoke all on function public.require_verified_caregiver_grantee() from public, anon, authenticated;

drop trigger if exists access_grant_require_verified_grantee on public.access_grants;
create trigger access_grant_require_verified_grantee
before insert or update of grantee_user_id on public.access_grants
for each row execute function public.require_verified_caregiver_grantee();

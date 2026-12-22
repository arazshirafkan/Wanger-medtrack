-- Reminder notifications are opt-in. No preference row means no reminders.
alter table public.user_preferences
  alter column reminder_enabled set default false;
alter table public.reminder_preferences
  alter column enabled set default false;

-- Phase 6: Web Push subscriptions and server-owned notification queue.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_owner_select" on public.push_subscriptions
for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions_owner_insert" on public.push_subscriptions
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "push_subscriptions_owner_update" on public.push_subscriptions
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "push_subscriptions_owner_delete" on public.push_subscriptions
for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.enqueue_occurrence_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.push_subscriptions ps where ps.user_id = new.user_id
  ) and coalesce((
    select rp.enabled from public.reminder_preferences rp where rp.user_id = new.user_id
  ), false) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for)
    values (new.user_id, new.id, new.scheduled_for)
    on conflict (user_id, occurrence_id, scheduled_for) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists dose_occurrence_enqueue_notification on public.dose_occurrences;
create trigger dose_occurrence_enqueue_notification
after insert on public.dose_occurrences
for each row execute function public.enqueue_occurrence_notification();

create or replace function public.enqueue_future_notifications_for_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce((
    select rp.enabled from public.reminder_preferences rp where rp.user_id = new.user_id
  ), false) then
    insert into public.notification_jobs(user_id, occurrence_id, scheduled_for)
    select o.user_id, o.id, o.scheduled_for
    from public.dose_occurrences o
    where o.user_id = new.user_id
      and o.scheduled_for >= now()
    on conflict (user_id, occurrence_id, scheduled_for) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists push_subscription_enqueue_future on public.push_subscriptions;
create trigger push_subscription_enqueue_future
after insert on public.push_subscriptions
for each row execute function public.enqueue_future_notifications_for_subscription();

revoke all on function public.enqueue_occurrence_notification() from public, anon, authenticated;
revoke all on function public.enqueue_future_notifications_for_subscription() from public, anon, authenticated;

comment on table public.push_subscriptions is
'Private browser push endpoints. Payloads must not include medication names or sensitive health information.';

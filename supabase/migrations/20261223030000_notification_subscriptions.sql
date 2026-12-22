-- Phase 6: opt-in Web Push subscriptions and queue creation.
alter table public.user_preferences
  alter column reminder_enabled set default false;
alter table public.reminder_preferences
  alter column enabled set default false;

update public.user_preferences set reminder_enabled = false where reminder_enabled = true;
update public.reminder_preferences set enabled = false where enabled = true;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_owner_select"
on public.push_subscriptions for select to authenticated
using (user_id = (select auth.uid()));

create policy "push_subscriptions_owner_insert"
on public.push_subscriptions for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "push_subscriptions_owner_update"
on public.push_subscriptions for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "push_subscriptions_owner_delete"
on public.push_subscriptions for delete to authenticated
using (user_id = (select auth.uid()));

create or replace function public.enqueue_reminder_for_occurrence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notification_jobs (user_id, occurrence_id, scheduled_for, status)
  values (new.user_id, new.id, new.scheduled_for, 'pending')
  on conflict (user_id, occurrence_id, scheduled_for) do nothing;
  return new;
end;
$$;

drop trigger if exists dose_occurrence_enqueue_reminder on public.dose_occurrences;
create trigger dose_occurrence_enqueue_reminder
after insert on public.dose_occurrences
for each row execute function public.enqueue_reminder_for_occurrence();

-- The browser can manage its own subscription, but cannot create or mutate jobs or delivery attempts.

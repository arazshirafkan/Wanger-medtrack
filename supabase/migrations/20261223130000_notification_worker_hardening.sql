-- Phase 11 hardening: retry scheduling, worker leases, and endpoint input bounds.
alter table public.notification_jobs
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists processing_started_at timestamptz;

create index if not exists notification_jobs_retry_idx
  on public.notification_jobs(status, next_attempt_at, scheduled_for)
  where status in ('pending', 'processing');

alter table public.push_subscriptions
  add constraint push_subscriptions_https_endpoint_check
  check (left(endpoint, 8) = 'https://' and length(endpoint) <= 2048);

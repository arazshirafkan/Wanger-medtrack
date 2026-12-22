alter table public.notification_jobs
  add column if not exists next_attempt_at timestamptz;

create index if not exists notification_jobs_retry_idx
  on public.notification_jobs(status, next_attempt_at, scheduled_for)
  where status = 'pending';

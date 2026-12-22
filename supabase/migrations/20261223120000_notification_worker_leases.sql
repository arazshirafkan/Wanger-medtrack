alter table public.notification_jobs
  add column if not exists processing_started_at timestamptz;

create index if not exists notification_jobs_stale_processing_idx
  on public.notification_jobs(processing_started_at)
  where status = 'processing';

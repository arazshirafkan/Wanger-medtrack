-- Phase 4: Vault-backed worker configuration and minute-level reminder scheduling.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.get_reminder_worker_config()
returns jsonb
language sql
security definer
set search_path = public, vault, pg_temp
set row_security = off
as $$
  select jsonb_build_object(
    'worker_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_worker_secret'),
    'vapid_public_key', (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_vapid_public'),
    'vapid_private_key', (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_vapid_private'),
    'vapid_subject', (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_vapid_subject')
  );
$$;

alter function public.get_reminder_worker_config() owner to postgres;
revoke all on function public.get_reminder_worker_config() from public, anon, authenticated;
grant execute on function public.get_reminder_worker_config() to service_role;

select cron.schedule(
  'wanger-medtrack-reminder-worker',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_project_url')
             || '/functions/v1/process-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'wanger_medtrack_worker_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    )
    where exists (
      select 1 from vault.decrypted_secrets
      where name = 'wanger_medtrack_worker_secret'
    );
  $job$
);

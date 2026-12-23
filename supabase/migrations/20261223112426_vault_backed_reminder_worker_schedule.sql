-- Phase 4: Vault-backed worker configuration and minute-level reminder scheduling.
-- Hosted Supabase has these extensions available. The lightweight PostgreSQL CI
-- image does not, so provide a no-op Cron stub there while still compiling the
-- Vault RPC and migration sequence.
do $extensions$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
  else
    execute 'create schema if not exists cron';
    execute $stub$
      create or replace function cron.schedule(text, text, text)
      returns bigint language sql as 'select 1::bigint'
    $stub$;
  end if;

  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end;
$extensions$;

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
  '30 seconds',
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

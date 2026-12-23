-- Phase 8: least-privilege defaults and operational-data retention.
-- Existing authenticated application grants are preserved; anonymous access is removed.

-- Remove anonymous table/sequence access from the exposed application schema.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- A function is not an API endpoint merely because it exists in public.
-- Remove inherited PUBLIC and direct anon execution from existing public functions.
revoke execute on all functions in schema public from public, anon;

-- New objects created by postgres must be secure by default. New application
-- tables/functions require explicit grants to the roles that genuinely need them.
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

-- Private maintenance namespace is not exposed through the Supabase Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create or replace function private.purge_expired_operational_data()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  -- Keep terminal delivery queue rows briefly for troubleshooting. Never purge
  -- pending/processing work, dose occurrences, or user health records here.
  delete from public.notification_jobs
   where status in ('sent', 'failed', 'cancelled')
     and created_at < clock_timestamp() - interval '30 days';

  -- Push endpoints are device credentials; remove subscriptions not seen for
  -- six months. Users can register the device again at any time.
  delete from public.push_subscriptions
   where last_seen_at < clock_timestamp() - interval '180 days';

  -- These tables contain metadata only, not AI prompts or generated content.
  delete from public.ai_request_audit
   where created_at < clock_timestamp() - interval '365 days';

  delete from public.security_audit_events
   where created_at < clock_timestamp() - interval '365 days';
end;
$$;

revoke all on function private.purge_expired_operational_data()
  from public, anon, authenticated, service_role;

-- Supabase production has pg_cron enabled. Keep migration replay compatible
-- with the lightweight PostgreSQL CI image, where pg_cron is not installed.
do $$
begin
  if to_regnamespace('cron') is not null then
    execute $schedule$
      select cron.schedule(
        'wanger-medtrack-operational-data-retention',
        '17 3 * * *',
        'select private.purge_expired_operational_data();'
      )
    $schedule$;
  end if;
end;
$$;

comment on function private.purge_expired_operational_data() is
  'Daily retention: terminal notification jobs 30d, inactive push subscriptions 180d, AI/security metadata audit 365d. Health records are not auto-purged.';

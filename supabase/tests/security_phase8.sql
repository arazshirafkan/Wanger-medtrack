-- Phase 8 structural security and retention tests.
-- Runs after all migrations in the disposable PostgreSQL CI database.
begin;

do $phase8$
declare
  v_bad text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
    into v_bad
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity;
  if v_bad is not null then
    raise exception 'RLS missing on exposed public tables: %', v_bad;
  end if;

  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and has_table_privilege('anon', c.oid, 'SELECT')
  ) then
    raise exception 'Anonymous role still has SELECT on an exposed application table';
  end if;

  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ) then
    raise exception 'Anonymous role can execute a public-schema function';
  end if;

  if has_function_privilege('anon', 'public.create_caregiver_access(text,text[],timestamptz)', 'EXECUTE')
     or has_function_privilege('anon', 'public.record_dose_event(uuid,text,uuid,text,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.revise_medication_schedule(uuid,jsonb,text)', 'EXECUTE') then
    raise exception 'Anonymous role can execute a user-bound RPC';
  end if;

  if not has_function_privilege('authenticated', 'public.record_dose_event(uuid,text,uuid,text,uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.has_active_access(uuid,text)', 'EXECUTE') then
    raise exception 'Required authenticated application RPC/helper grants were removed';
  end if;

  if not exists (
    select 1 from storage.buckets
    where id = 'medical-documents' and public = false
  ) then
    raise exception 'Medical documents bucket must remain private';
  end if;

  if has_schema_privilege('anon', 'private', 'USAGE')
     or has_schema_privilege('authenticated', 'private', 'USAGE')
     or has_function_privilege('authenticated', 'private.purge_expired_operational_data()', 'EXECUTE') then
    raise exception 'Private maintenance namespace is exposed to API roles';
  end if;
end;
$phase8$;

-- Exercise retention with synthetic, already-expired operational metadata.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '80000000-0000-4000-8000-000000000008',
  'authenticated', 'authenticated', 'retention@example.invalid', '',
  now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);

insert into public.ai_request_audit(user_id, provider, model, task_category, outcome, created_at)
values ('80000000-0000-4000-8000-000000000008', 'synthetic', 'test', 'retention-test', 'allowed', now() - interval '400 days');

insert into public.security_audit_events(user_id, event_type, created_at)
values ('80000000-0000-4000-8000-000000000008', 'retention-test', now() - interval '400 days');

insert into public.push_subscriptions(user_id, endpoint, p256dh, auth_secret, last_seen_at)
values ('80000000-0000-4000-8000-000000000008', 'https://push.example.invalid/retention-test', 'synthetic', 'synthetic', now() - interval '181 days');

insert into public.medications(user_id, display_name)
values ('80000000-0000-4000-8000-000000000008', 'Retention must not delete health records');

select private.purge_expired_operational_data();

do $phase8$
begin
  if exists (select 1 from public.ai_request_audit where user_id = '80000000-0000-4000-8000-000000000008') then
    raise exception 'Retention failed to purge expired AI metadata';
  end if;
  if exists (select 1 from public.security_audit_events where user_id = '80000000-0000-4000-8000-000000000008') then
    raise exception 'Retention failed to purge expired security metadata';
  end if;
  if exists (select 1 from public.push_subscriptions where user_id = '80000000-0000-4000-8000-000000000008') then
    raise exception 'Retention failed to purge inactive push credentials';
  end if;
  if not exists (select 1 from public.medications where user_id = '80000000-0000-4000-8000-000000000008') then
    raise exception 'Retention incorrectly deleted a health record';
  end if;
end;
$phase8$;

rollback;

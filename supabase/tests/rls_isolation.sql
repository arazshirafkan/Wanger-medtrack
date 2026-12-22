-- Run with Supabase CLI against a disposable local/test database after all migrations.
-- Synthetic users only. The enclosing transaction rolls all fixtures back.

begin;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'medtrack-a@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'medtrack-b@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
on conflict (id) do nothing;

insert into public.medications (id, user_id, display_name)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Synthetic medication A'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Synthetic medication B');

insert into public.medical_conditions (user_id, display_name, status)
values
  ('10000000-0000-4000-8000-000000000001', 'Synthetic condition A', 'active'),
  ('10000000-0000-4000-8000-000000000002', 'Synthetic condition B', 'active');

insert into public.medication_schedule_versions (
  id, medication_id, user_id, effective_from, schedule_timezone, schedule
)
values
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    now() - interval '1 day',
    'UTC',
    '[{"local_time":"08:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000002',
    now() - interval '1 day',
    'UTC',
    '[]'::jsonb
  );

insert into public.dose_occurrences (
  id, medication_id, schedule_version_id, user_id, scheduled_for, timezone
)
values (
  '40000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  now(),
  'UTC'
);

insert into public.access_grants (owner_user_id, grantee_user_id, grantee_email, scopes, expires_at)
values (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'medtrack-b@example.invalid',
  array['medications'],
  now() + interval '1 day'
);

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
values (
  '10000000-0000-4000-8000-000000000001',
  'https://push.example.invalid/subscription-a',
  'synthetic-p256dh',
  'synthetic-auth'
);

insert into storage.objects (bucket_id, name, owner)
values
  ('medical-documents', '10000000-0000-4000-8000-000000000001/a.pdf', '10000000-0000-4000-8000-000000000001'),
  ('medical-documents', '10000000-0000-4000-8000-000000000002/b.pdf', '10000000-0000-4000-8000-000000000002');

-- Anonymous browser sessions must not see or create health data.
set local role anon;
do $test$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 0 then
    raise exception 'Anonymous isolation failure: anonymous role can read medications';
  end if;
  select count(*) into visible_count from storage.objects where bucket_id = 'medical-documents';
  if visible_count <> 0 then
    raise exception 'Anonymous storage failure: anonymous role can read private documents';
  end if;
  begin
    insert into public.medications (user_id, display_name)
    values ('10000000-0000-4000-8000-000000000001', 'Anonymous write attempt');
    raise exception 'Anonymous write failure: anonymous role inserted a medication';
  exception when insufficient_privilege then
    null;
  end;
end
$test$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

-- User A sees only their own record and can generate occurrences through the validated RPC.
do $test$
declare
  visible_count integer;
  occurrence_count integer;
  created_medication_id uuid;
  old_schedule_id uuid;
  old_occurrence_id uuid;
  old_schedule_count integer;
  rejected boolean := false;
  error_message text;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then
    raise exception 'RLS failure: user A should see exactly one medication, got %', visible_count;
  end if;

  select count(*) into visible_count from storage.objects where bucket_id = 'medical-documents';
  if visible_count <> 1 then
    raise exception 'Storage isolation failure: user A should see only their own object, got %', visible_count;
  end if;

  select count(*) into visible_count from public.medical_conditions;
  if visible_count <> 1 then
    raise exception 'Condition isolation failure: user A should see only their own condition';
  end if;

  begin
    insert into public.medications (user_id, display_name)
    values ('10000000-0000-4000-8000-000000000001', 'Direct client write attempt');
    raise exception 'Write boundary failure: direct medication insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.access_grants (owner_user_id, grantee_user_id, scopes)
    values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', array['medications']);
    raise exception 'Write boundary failure: direct caregiver grant unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.medications (user_id, display_name)
    values ('10000000-0000-4000-8000-000000000002', 'Cross-tenant write attempt');
    raise exception 'RLS failure: cross-tenant medication insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  update public.medications
  set user_id = '10000000-0000-4000-8000-000000000002'
  where id = '20000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'RLS failure: medication ownership reassignment unexpectedly succeeded';
  end if;

  delete from public.medications
  where id = '20000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'History failure: authenticated client hard-deleted a medication';
  end if;

  begin
    perform public.save_medication_with_schedule(
      null,
      'Invalid synthetic medication',
      null,
      null,
      '[{"local_time":"25:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb,
      'UTC'
    );
  exception when others then
    get stacked diagnostics error_message = message_text;
    if error_message <> 'Schedule contains an invalid local time or weekday' then
      raise;
    end if;
    rejected := true;
  end;
  if not rejected then
    raise exception 'Validation failure: invalid schedule time was accepted';
  end if;

  select id into created_medication_id
  from public.save_medication_with_schedule(
    null,
    'Synthetic medication via validated RPC',
    '5 mg',
    'Synthetic test record',
    '[{"local_time":"00:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb,
    'UTC'
  );
  if created_medication_id is null then
    raise exception 'Medication RPC failure: valid medication was not created';
  end if;

  perform public.ensure_dose_occurrences(2);

  select id into old_schedule_id
  from public.medication_schedule_versions
  where medication_id = created_medication_id
    and user_id = '10000000-0000-4000-8000-000000000001'
    and effective_until is null;

  select id into old_occurrence_id
  from public.dose_occurrences
  where medication_id = created_medication_id
    and schedule_version_id = old_schedule_id
    and scheduled_for >= now()
  order by scheduled_for
  limit 1;

  if old_occurrence_id is null then
    raise exception 'Schedule revision setup failure: no future occurrence was generated';
  end if;

  perform public.record_dose_event(
    old_occurrence_id,
    'taken',
    '50000000-0000-4000-8000-000000000003',
    'Synthetic event to preserve history',
    null
  );

  perform public.save_medication_with_schedule(
    created_medication_id,
    'Synthetic medication via validated RPC',
    '5 mg',
    'Revised synthetic schedule',
    '[{"local_time":"10:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb,
    'UTC'
  );

  select count(*) into old_schedule_count
  from public.medication_schedule_versions
  where medication_id = created_medication_id
    and user_id = '10000000-0000-4000-8000-000000000001';

  if old_schedule_count <> 2 then
    raise exception 'Schedule revision failure: expected two immutable versions, got %', old_schedule_count;
  end if;

  if not exists (
    select 1 from public.medication_schedule_versions
    where id = old_schedule_id and effective_until is not null
  ) then
    raise exception 'Schedule revision failure: prior version was not closed';
  end if;

  if not exists (
    select 1
    from public.dose_occurrences o
    join public.dose_events e on e.occurrence_id = o.id and e.user_id = o.user_id
    where o.id = old_occurrence_id
      and o.schedule_version_id = old_schedule_id
      and e.event_type = 'taken'
  ) then
    raise exception 'Schedule revision failure: reported occurrence and event history were not preserved';
  end if;

  select count(*) into occurrence_count
  from public.dose_occurrences
  where user_id = '10000000-0000-4000-8000-000000000001';
  if occurrence_count < 2 then
    raise exception 'Schedule failure: expected generated occurrences, found %', occurrence_count;
  end if;

  perform public.set_reminder_preferences(false, null, null, 'UTC');
  select count(*) into visible_count
  from public.notification_jobs
  where user_id = '10000000-0000-4000-8000-000000000001'
    and status in ('pending', 'processing');
  if visible_count <> 0 then
    raise exception 'Notification failure: disabling reminders left active jobs';
  end if;

  perform public.set_reminder_preferences(true, null, null, 'UTC');
  select count(*) into visible_count
  from public.notification_jobs
  where user_id = '10000000-0000-4000-8000-000000000001'
    and status = 'pending';
  if visible_count = 0 then
    raise exception 'Notification failure: re-enabling reminders did not reactivate future jobs';
  end if;

  begin
    insert into public.dose_occurrences (
      medication_id, schedule_version_id, user_id, scheduled_for, timezone
    )
    values (
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      now() + interval '1 day',
      'UTC'
    );
    raise exception 'Write boundary failure: direct occurrence insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end
$test$;

-- Dose events are written only through the idempotent append-only RPC.
do $test$
declare
  first_event_id uuid;
  retry_event_id uuid;
  correction_event_id uuid;
begin
  begin
    insert into public.dose_events (occurrence_id, user_id, event_type)
    values (
      '40000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      'taken'
    );
    raise exception 'Write boundary failure: direct dose event insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  select event_id into first_event_id
  from public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'taken',
    '50000000-0000-4000-8000-000000000001',
    null,
    null
  );

  select event_id into retry_event_id
  from public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'taken',
    '50000000-0000-4000-8000-000000000001',
    null,
    null
  );

  if first_event_id is distinct from retry_event_id then
    raise exception 'Idempotency failure: retry created a second dose event';
  end if;

  select event_id into correction_event_id
  from public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'skipped',
    '50000000-0000-4000-8000-000000000002',
    'Synthetic correction',
    first_event_id
  );

  if correction_event_id is null then
    raise exception 'Correction failure: correction event was not returned';
  end if;

  update public.dose_events
  set note = 'tampered'
  where user_id = '10000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'Append-only failure: authenticated client updated a dose event';
  end if;

  delete from public.dose_events
  where user_id = '10000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'Append-only failure: authenticated client deleted a dose event';
  end if;
end
$test$;

-- User B sees their own medication plus only the medication explicitly shared by A.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $test$
declare
  visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 3 then
    raise exception 'RLS failure: user B should see own plus two shared medications, got %', visible_count;
  end if;

  select count(*) into visible_count
  from public.medications
  where user_id = '10000000-0000-4000-8000-000000000001';
  if visible_count <> 2 then
    raise exception 'Sharing failure: user B should see exactly two medications shared by A';
  end if;

  select count(*) into visible_count
  from public.appointments
  where user_id = '10000000-0000-4000-8000-000000000001';
  if visible_count <> 0 then
    raise exception 'Sharing failure: medication-only grant exposed appointments';
  end if;

  update public.medications
  set display_name = 'Unauthorized edit'
  where id = '20000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'Sharing failure: caregiver edited owner medication';
  end if;
end
$test$;

reset role;

-- Expiry must immediately remove shared visibility.
update public.access_grants
set expires_at = now() - interval '1 second'
where owner_user_id = '10000000-0000-4000-8000-000000000001'
  and grantee_user_id = '10000000-0000-4000-8000-000000000002';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $test$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then
    raise exception 'Expiry failure: caregiver still sees owner data after grant expiry';
  end if;
end
$test$;

reset role;
update public.access_grants
set expires_at = now() + interval '1 day', revoked_at = now()
where owner_user_id = '10000000-0000-4000-8000-000000000001'
  and grantee_user_id = '10000000-0000-4000-8000-000000000002';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $test$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then
    raise exception 'Revocation failure: caregiver still sees owner data after grant revocation';
  end if;
end
$test$;

reset role;

-- Deleting an account must cascade through schedules, occurrences, events, and grants.
delete from auth.users
where id = '10000000-0000-4000-8000-000000000001';

do $test$
begin
  if exists (select 1 from public.medications where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.medication_schedule_versions where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.dose_occurrences where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.dose_events where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.access_grants where owner_user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.medical_conditions where user_id = '10000000-0000-4000-8000-000000000001') then
    raise exception 'Deletion failure: user-owned health data or grants remain';
  end if;
end
$test$;

rollback;

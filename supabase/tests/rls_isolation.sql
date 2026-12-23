-- Run with Supabase CLI against a disposable local/test database after migrations.
-- This script creates only synthetic users and rolls every change back.
begin;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'medtrack-a@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'medtrack-b@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'unverified@example.invalid', '', null, '{}'::jsonb, '{}'::jsonb, now(), now())
on conflict (id) do nothing;

insert into public.medications (id, user_id, display_name)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Synthetic medication A'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Synthetic medication B');

insert into public.medication_schedule_versions (id, medication_id, user_id, effective_from, schedule_timezone, schedule)
values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', date_trunc('day', now()), 'UTC', '[{"local_time":"23:59","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', now(), 'UTC', '[]'::jsonb);

insert into public.dose_occurrences (id, medication_id, schedule_version_id, user_id, scheduled_for, timezone)
values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', now(), 'UTC');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
declare visible_count integer;
  v_original_event_id uuid;
  v_future_occurrence_id uuid;
  v_conflict_rejected boolean := false;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then raise exception 'RLS failure: user A should see exactly one medication, got %', visible_count; end if;

  begin
    insert into public.medications (user_id, display_name)
    values ('10000000-0000-4000-8000-000000000002', 'Cross-tenant write attempt');
    raise exception 'RLS failure: cross-tenant medication insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update public.medications
      set user_id = '10000000-0000-4000-8000-000000000002'
      where id = '20000000-0000-4000-8000-000000000001';
    raise exception 'RLS failure: medication ownership reassignment unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  delete from public.medications where id = '20000000-0000-4000-8000-000000000001';
  if found then raise exception 'History failure: authenticated client hard-deleted a medication'; end if;

  begin
    insert into public.dose_occurrences (medication_id, schedule_version_id, user_id, scheduled_for, timezone)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', now() + interval '1 day', 'UTC');
    raise exception 'Ownership failure: cross-tenant schedule reference unexpectedly succeeded';
  exception when foreign_key_violation or insufficient_privilege then
    null;
  end;

  insert into public.medical_conditions (user_id, display_name, notes)
  values ('10000000-0000-4000-8000-000000000001', 'Synthetic condition A', 'Synthetic test record');
  if (select count(*) from public.medical_conditions) <> 1 then
    raise exception 'Health record RLS failure: user A should see only their own condition';
  end if;

  insert into public.prescriptions (user_id, medication_id, prescriber, prescribed_on, expires_on)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Synthetic clinician', current_date, current_date + 30);
  if (select count(*) from public.prescriptions) <> 1 then
    raise exception 'Prescription RLS failure: user A should see their own prescription';
  end if;

  insert into public.appointments (user_id, title, clinician, starts_at, timezone)
  values ('10000000-0000-4000-8000-000000000001', 'Synthetic appointment A', 'Synthetic clinic', now() + interval '2 days', 'UTC');
  if (select count(*) from public.appointments) <> 1 then
    raise exception 'Appointment RLS failure: user A should see their own appointment';
  end if;
  update public.appointments set title = 'Updated synthetic appointment A'
    where user_id = '10000000-0000-4000-8000-000000000001';
  if not found then raise exception 'Appointment CRUD failure: owner could not update appointment'; end if;

  insert into public.health_measurements (user_id, measurement_type, value, unit, measured_at)
  values ('10000000-0000-4000-8000-000000000001', 'Synthetic measurement', 42, 'unit', now());
  if (select count(*) from public.health_measurements) <> 1 then
    raise exception 'Measurement RLS failure: user A should see their own measurement';
  end if;
  update public.health_measurements set value = 43
    where user_id = '10000000-0000-4000-8000-000000000001';
  if not found then raise exception 'Measurement CRUD failure: owner could not update measurement'; end if;

  insert into storage.objects (bucket_id, name, owner)
  values ('medical-documents', '10000000-0000-4000-8000-000000000001/test.pdf', '10000000-0000-4000-8000-000000000001');
  insert into public.medical_documents (user_id, storage_path, file_name, media_type, byte_size)
  values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001/test.pdf', 'test.pdf', 'application/pdf', 100);
  if (select count(*) from public.medical_documents) <> 1 then
    raise exception 'Document RLS failure: user A should see only their own document metadata';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
  values ('10000000-0000-4000-8000-000000000001', 'https://push.example.invalid/subscription-a', 'synthetic-p256dh', 'synthetic-auth');
  if (select count(*) from public.push_subscriptions) <> 1 then
    raise exception 'Push subscription RLS failure: user A should see only their own subscription';
  end if;

  perform public.set_reminder_preferences(true, null, null, 'UTC');
  perform public.generate_dose_occurrences(current_date, current_date);
  if not exists (
    select 1 from public.dose_occurrences
    where medication_id = '20000000-0000-4000-8000-000000000001'
      and scheduled_for = date_trunc('day', now()) + interval '23 hours 59 minutes'
  ) then
    raise exception 'Schedule generation failure: expected future UTC occurrence was not created';
  end if;
  select id into v_future_occurrence_id from public.dose_occurrences
    where medication_id = '20000000-0000-4000-8000-000000000001'
      and scheduled_for = date_trunc('day', now()) + interval '23 hours 59 minutes';
  if not exists (
    select 1 from public.notification_jobs
    where user_id = '10000000-0000-4000-8000-000000000001'
      and occurrence_id = v_future_occurrence_id
      and status = 'pending'
  ) then
    raise exception 'Notification queue failure: opted-in future occurrence did not enqueue a pending reminder';
  end if;

  perform public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'taken',
    '50000000-0000-4000-8000-000000000001'
  );
  perform public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'taken',
    '50000000-0000-4000-8000-000000000001'
  );
  if (select count(*) from public.dose_events where idempotency_key = '50000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'Idempotency failure: duplicate event was created';
  end if;

  begin
    perform public.record_dose_event(
      '40000000-0000-4000-8000-000000000001',
      'skipped',
      '50000000-0000-4000-8000-000000000001'
    );
  exception when raise_exception or check_violation then
    v_conflict_rejected := true;
  end;
  if not v_conflict_rejected then
    raise exception 'Idempotency failure: conflicting payload reused an existing key';
  end if;

  select id into v_original_event_id from public.dose_events
   where idempotency_key = '50000000-0000-4000-8000-000000000001';
  perform public.record_dose_event(
    '40000000-0000-4000-8000-000000000001',
    'uncertain',
    '50000000-0000-4000-8000-000000000002',
    null,
    v_original_event_id
  );
  perform public.record_dose_event(
    v_future_occurrence_id,
    'taken',
    '50000000-0000-4000-8000-000000000003'
  );
  if (select status from public.notification_jobs where occurrence_id = v_future_occurrence_id) <> 'cancelled' then
    raise exception 'Notification safety failure: a reported dose must cancel its pending reminder';
  end if;

  perform public.revise_medication_schedule(
    '20000000-0000-4000-8000-000000000001',
    '[{"local_time":"12:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb,
    'UTC'
  );
  if (select count(*) from public.medication_schedule_versions
      where medication_id = '20000000-0000-4000-8000-000000000001'
        and effective_until is null) <> 1 then
    raise exception 'Versioning failure: expected exactly one current schedule version';
  end if;

  update public.dose_events set note = 'tampered' where user_id = '10000000-0000-4000-8000-000000000001';
  if found then raise exception 'Append-only failure: authenticated client updated a dose event'; end if;

  delete from public.dose_events where user_id = '10000000-0000-4000-8000-000000000001';
  if found then raise exception 'Append-only failure: authenticated client deleted a dose event'; end if;
end; $$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then raise exception 'RLS failure: user B should see only their own medication, got %', visible_count; end if;
  if (select count(*) from public.push_subscriptions) <> 0 then
    raise exception 'Push subscription RLS failure: user B must not see user A subscriptions';
  end if;
  if (select count(*) from public.medical_conditions) <> 0 then
    raise exception 'Health record RLS failure: user B must not see user A conditions';
  end if;
  if (select count(*) from public.prescriptions) <> 0 then
    raise exception 'Prescription RLS failure: user B must not see user A prescriptions';
  end if;
  if (select count(*) from public.appointments) <> 0 then
    raise exception 'Appointment RLS failure: user B must not see user A appointments';
  end if;
  if (select count(*) from public.health_measurements) <> 0 then
    raise exception 'Measurement RLS failure: user B must not see user A measurements';
  end if;
  update public.appointments set title = 'Cross-tenant tampering'
    where title = 'Updated synthetic appointment A';
  if found then raise exception 'Appointment RLS failure: user B updated user A appointment'; end if;
  delete from public.health_measurements where measurement_type = 'Synthetic measurement';
  if found then raise exception 'Measurement RLS failure: user B deleted user A measurement'; end if;
  if (select count(*) from public.medical_documents) <> 0 then
    raise exception 'Document RLS failure: user B must not see user A metadata';
  end if;
  if (select count(*) from storage.objects) <> 0 then
    raise exception 'Storage RLS failure: user B must not see user A document objects';
  end if;
end; $$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $phase5$
begin
  delete from public.appointments where title = 'Updated synthetic appointment A';
  if not found then raise exception 'Appointment CRUD failure: owner could not delete appointment'; end if;
  delete from public.health_measurements where measurement_type = 'Synthetic measurement';
  if not found then raise exception 'Measurement CRUD failure: owner could not delete measurement'; end if;
end; $phase5$;

do $phase5$
declare v_grant_id uuid;
begin
  begin
    perform public.create_caregiver_access(
      'unverified@example.invalid',
      array['medications:read'],
      now() + interval '30 days'
    );
    raise exception 'Caregiver verification failure: unverified recipient unexpectedly received access';
  exception when check_violation then
    null;
  end;

  select public.create_caregiver_access(
    'medtrack-b@example.invalid',
    array['medications:read', 'documents:read'],
    now() + interval '30 days'
  ) into v_grant_id;
  perform set_config('test.caregiver_grant_id', v_grant_id::text, true);
end; $phase5$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 2 then
    raise exception 'Caregiver RLS failure: medication read scope should expose exactly one shared row plus own row, got %', visible_count;
  end if;
  if (select count(*) from public.dose_events where user_id = '10000000-0000-4000-8000-000000000001') <> 0 then
    raise exception 'Caregiver scope failure: grant exposed dose history without that scope';
  end if;
  if (select count(*) from public.medical_documents where user_id = '10000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'Caregiver scope failure: document read scope did not expose metadata';
  end if;
  if (select count(*) from storage.objects where name like '10000000-0000-4000-8000-000000000001/%') <> 1 then
    raise exception 'Caregiver scope failure: document read scope did not expose the private object';
  end if;

  update public.medications
     set display_name = 'Unauthorized caregiver edit'
   where id = '20000000-0000-4000-8000-000000000001';
  if found then
    raise exception 'Caregiver permission failure: read-only grant allowed a medication update';
  end if;
end; $$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
begin
  perform public.revoke_caregiver_access(current_setting('test.caregiver_grant_id')::uuid);
end; $$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $$
declare visible_count integer;
begin
  select count(*) into visible_count from public.medications;
  if visible_count <> 1 then
    raise exception 'Revocation failure: shared access remained after revocation, got % medication rows', visible_count;
  end if;
end; $$;

reset role;
rollback;

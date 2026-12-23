-- Native AlarmKit snooze is independent of Web Push subscriptions and idempotent.
begin;

insert into auth.users (id, email, email_confirmed_at)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'native-alarm-owner@example.test', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'native-alarm-other@example.test', now());

insert into public.medications (id, user_id, display_name, status)
values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Synthetic native alarm medication', 'active');

insert into public.medication_schedule_versions (
  id, medication_id, user_id, effective_from, schedule_timezone, schedule
) values (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  now() - interval '1 day',
  'UTC',
  '[{"local_time":"08:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb
);

insert into public.dose_occurrences (id, medication_id, schedule_version_id, user_id, scheduled_for, timezone)
values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '1 minute', 'UTC'),
  ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '2 minutes', 'UTC'),
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '3 minutes', 'UTC'),
  ('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '4 minutes', 'UTC');

-- Create a second user's own audit row so the SELECT policy is tested against real foreign data.
insert into public.medications (id, user_id, display_name, status)
values (
  '77777777-7777-4777-8777-777777777777',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'Synthetic second-user medication',
  'active'
);

insert into public.medication_schedule_versions (
  id, medication_id, user_id, effective_from, schedule_timezone, schedule
) values (
  '88888888-8888-4888-8888-888888888888',
  '77777777-7777-4777-8777-777777777777',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  now() - interval '1 day',
  'UTC',
  '[{"local_time":"09:00","days_of_week":[0,1,2,3,4,5,6]}]'::jsonb
);

insert into public.dose_occurrences (id, medication_id, schedule_version_id, user_id, scheduled_for, timezone)
values (
  '99999999-9999-4999-8999-999999999991',
  '77777777-7777-4777-8777-777777777777',
  '88888888-8888-4888-8888-888888888888',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  now() - interval '5 minutes',
  'UTC'
);

insert into public.native_alarm_actions (
  user_id, occurrence_id, action, idempotency_key, snoozed_until
) values (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '99999999-9999-4999-8999-999999999991',
  'snoozed',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  now() + interval '5 minutes'
);

set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
declare
  first_time timestamptz;
  second_time timestamptz;
  action_count integer;
begin
  first_time := public.record_native_alarm_snooze(
    '33333333-3333-4333-8333-333333333333',
    '55555555-5555-4555-8555-555555555555'
  );
  second_time := public.record_native_alarm_snooze(
    '33333333-3333-4333-8333-333333333333',
    '55555555-5555-4555-8555-555555555555'
  );

  if first_time <> second_time then
    raise exception 'Repeated native snooze actions were not idempotent';
  end if;
  if first_time < clock_timestamp() + interval '4 minutes'
     or first_time > clock_timestamp() + interval '6 minutes' then
    raise exception 'Native snooze was not recorded approximately five minutes later';
  end if;
  select count(*) into action_count
  from public.native_alarm_actions
  where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and occurrence_id = '33333333-3333-4333-8333-333333333333';
  if action_count <> 1 then
    raise exception 'Expected one native snooze audit row, got %', action_count;
  end if;
end;
$block$;
reset role;

-- Native Stop records a single taken event and is idempotent on retry.
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
declare
  first_event uuid;
  retry_event uuid;
  event_count integer;
begin
  first_event := public.record_native_alarm_taken(
    '66666666-6666-4666-8666-666666666666',
    '99999999-9999-4999-8999-999999999999'
  );
  retry_event := public.record_native_alarm_taken(
    '66666666-6666-4666-8666-666666666666',
    '99999999-9999-4999-8999-999999999999'
  );
  if first_event <> retry_event then
    raise exception 'Repeated native taken action did not return the same event';
  end if;
  select count(*) into event_count
  from public.dose_events
  where occurrence_id = '66666666-6666-4666-8666-666666666666'
    and user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if event_count <> 1 then
    raise exception 'Expected one native taken event, got %', event_count;
  end if;
  begin
    perform public.record_native_alarm_taken(
      '66666666-6666-4666-8666-666666666666',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    );
    raise exception 'A second native taken action with a different key unexpectedly succeeded';
  exception when check_violation then
    null;
  end;
end;
$block$;
reset role;

-- Reusing the same key for another occurrence is rejected.
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
begin
  begin
    perform public.record_native_alarm_snooze(
      '55555555-5555-4555-8555-555555555555',
      '55555555-5555-4555-8555-555555555555'
    );
    raise exception 'An idempotency key was reused for another occurrence';
  exception when check_violation then
    null;
  end;
end;
$block$;
reset role;

-- A completed dose cannot be snoozed.
insert into public.dose_events (occurrence_id, user_id, event_type, note)
values ('44444444-4444-4444-8444-444444444444', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'taken', 'synthetic native test');
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
begin
  begin
    perform public.record_native_alarm_snooze(
      '44444444-4444-4444-8444-444444444444',
      '66666666-6666-4666-8666-666666666666'
    );
    raise exception 'Native snooze unexpectedly succeeded for a completed dose';
  exception when check_violation then
    null;
  end;
end;
$block$;
reset role;

-- Another authenticated user cannot snooze someone else's occurrence.
set local role authenticated;
set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $block$
begin
  begin
    perform public.record_native_alarm_snooze(
      '33333333-3333-4333-8333-333333333333',
      '77777777-7777-4777-8777-777777777777'
    );
    raise exception 'Cross-user native snooze unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$block$;
reset role;

set local role authenticated;
set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $block$
begin
  if not exists (
    select 1 from public.native_alarm_actions
    where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      and occurrence_id = '99999999-9999-4999-8999-999999999991'
  ) then
    raise exception 'Second user could not read their own native alarm audit row';
  end if;
end;
$block$;
reset role;

-- The audit table is owner-readable only; public/anonymous access is denied.
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
begin
  if not exists (
    select 1 from public.native_alarm_actions
    where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and occurrence_id = '33333333-3333-4333-8333-333333333333'
  ) then
    raise exception 'Owner could not read their own native alarm audit row';
  end if;
  if exists (
    select 1 from public.native_alarm_actions
    where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'Owner could read another user native alarm audit row';
  end if;
end;
$block$;
reset role;

set local role anon;
do $block$
begin
  if has_table_privilege(current_user, 'public.native_alarm_actions', 'SELECT') then
    raise exception 'anon unexpectedly has SELECT privilege on native alarm audit table';
  end if;
  if has_function_privilege(current_user, 'public.record_native_alarm_taken(uuid,uuid)', 'EXECUTE') then
    raise exception 'anon unexpectedly can execute native taken RPC';
  end if;
  if has_function_privilege(current_user, 'public.record_native_alarm_snooze(uuid,uuid)', 'EXECUTE') then
    raise exception 'anon unexpectedly can execute native snooze RPC';
  end if;
end;
$block$;
reset role;

-- Archived medication schedules cannot receive another native snooze.
update public.medications
set status = 'archived', archived_at = now()
where id = '11111111-1111-4111-8111-111111111111';
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
begin
  begin
    perform public.record_native_alarm_snooze(
      '55555555-5555-4555-8555-555555555555',
      '88888888-8888-4888-8888-888888888888'
    );
    raise exception 'Native snooze unexpectedly succeeded for an archived medication';
  exception when insufficient_privilege then
    null;
  end;
end;
$block$;
reset role;



rollback;

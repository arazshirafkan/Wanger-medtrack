-- Regression tests for authenticated, idempotent five-minute medication reminder snooze.
begin;

insert into auth.users (id, email, email_confirmed_at)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'alarm-owner@example.test', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'other-user@example.test', now());

insert into public.medications (id, user_id, display_name, status)
values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Synthetic test medication', 'active');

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
  ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '2 minutes', 'UTC');

insert into public.reminder_preferences (user_id, enabled, timezone)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, 'UTC');

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'https://fcm.googleapis.com/fcm/send/synthetic-test', 'synthetic-p256dh', 'synthetic-auth');

-- A snooze creates exactly one pending follow-up, and repeated taps return
-- the same scheduled instant instead of creating duplicate alarms.
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $block$
declare
  first_time timestamptz;
  second_time timestamptz;
  pending_count integer;
begin
  first_time := public.snooze_reminder('33333333-3333-4333-8333-333333333333');
  second_time := public.snooze_reminder('33333333-3333-4333-8333-333333333333');
  if first_time <> second_time then
    raise exception 'Repeated snooze taps were not idempotent';
  end if;
  if first_time < clock_timestamp() + interval '4 minutes'
     or first_time > clock_timestamp() + interval '6 minutes' then
    raise exception 'Snooze was not scheduled approximately five minutes later';
  end if;
  select count(*) into pending_count
  from public.notification_jobs
  where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and occurrence_id = '33333333-3333-4333-8333-333333333333'
    and status = 'pending';
  if pending_count <> 1 then
    raise exception 'Expected exactly one pending snoozed reminder, got %', pending_count;
  end if;
end;
$block$;
reset role;

-- A reported dose must never be snoozed.
insert into public.dose_events (occurrence_id, user_id, event_type, note)
values ('44444444-4444-4444-8444-444444444444', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'taken', 'synthetic test');
do $block$
begin
  begin
    perform public.snooze_reminder('44444444-4444-4444-8444-444444444444');
    raise exception 'Snooze unexpectedly succeeded for an already-reported dose';
  exception when check_violation then
    null;
  end;
end;
$block$block$;

-- Another authenticated user cannot snooze someone else's occurrence.
set local role authenticated;
set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $block$
begin
  begin
    perform public.snooze_reminder('33333333-3333-4333-8333-333333333333');
    raise exception 'Cross-user snooze unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$block$;
reset role;

rollback;

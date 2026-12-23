begin;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('60000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'ai-limit@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('60000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'ai-global-limit@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
on conflict (id) do nothing;

set local role service_role;
insert into public.ai_request_audit(user_id, provider, model, task_category, outcome)
select '60000000-0000-4000-8000-000000000002', 'openai', 'test-model', 'blocked_prompt', 'rejected'
from generate_series(1, 5);

do $phase6$
declare
  reservation_id uuid;
  request_number integer;
begin
  -- Pre-provider safety refusals count against the user's throttle, but not the global provider budget.
  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000002',
    'explain_term', 'openai', 'test-model', 15, 50, 1
  );
  if reservation_id is null then
    raise exception 'AI global-limit failure: pre-provider refusals incorrectly consumed the global provider budget';
  end if;

  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000002',
    'explain_term', 'openai', 'test-model', 15, 6, 5000
  );
  if reservation_id is not null then
    raise exception 'AI daily-limit failure: a second provider reservation bypassed the daily limit';
  end if;

  -- Per-user hourly limit: request 16 must be rejected.
  for request_number in 1..15 loop
    reservation_id := public.reserve_ai_request(
      '60000000-0000-4000-8000-000000000001',
      'explain_term', 'openai', 'test-model', 15, 50, 5000
    );
    if reservation_id is null then
      raise exception 'AI rate-limit failure: request % was rejected before the hourly limit', request_number;
    end if;
  end loop;

  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000001',
    'explain_term', 'openai', 'test-model', 15, 50, 5000
  );
  if reservation_id is not null then
    raise exception 'AI rate-limit failure: request 16 exceeded the hourly limit';
  end if;

  -- Daily limit: the same user may reserve up to 50 in one UTC day.
  for request_number in 16..50 loop
    reservation_id := public.reserve_ai_request(
      '60000000-0000-4000-8000-000000000001',
      'explain_term', 'openai', 'test-model', 100, 50, 5000
    );
    if reservation_id is null then
      raise exception 'AI daily-limit failure: request % was rejected before the daily limit', request_number;
    end if;
  end loop;

  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000001',
    'explain_term', 'openai', 'test-model', 100, 50, 5000
  );
  if reservation_id is not null then
    raise exception 'AI daily-limit failure: request 51 exceeded the daily limit';
  end if;

  -- Global daily limit applies across different users.
  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000002',
    'explain_term', 'openai', 'test-model', 15, 50, 51
  );
  if reservation_id is not null then
    raise exception 'AI global-limit failure: a second user exceeded the global daily limit';
  end if;
end;
$phase6$;

reset role;
do $phase6_audit$
begin
  if (select count(*) from public.ai_request_audit where user_id = '60000000-0000-4000-8000-000000000001' and outcome = 'started') <> 50 then
    raise exception 'AI audit failure: every reserved request must create one metadata-only audit row';
  end if;
  if (select count(*) from public.ai_request_audit where user_id = '60000000-0000-4000-8000-000000000002' and outcome = 'rejected') <> 5 then
    raise exception 'AI audit failure: safety refusals must remain metadata-only audit events';
  end if;
  if has_function_privilege('authenticated', 'public.reserve_ai_request(uuid,text,text,text,integer,integer,integer)', 'execute')
    or has_function_privilege('anon', 'public.reserve_ai_request(uuid,text,text,text,integer,integer,integer)', 'execute') then
    raise exception 'AI security failure: browser roles must not execute the quota reservation function';
  end if;
end;
$phase6_audit$;

rollback;

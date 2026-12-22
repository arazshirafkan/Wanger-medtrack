begin;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('60000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'ai-limit@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
on conflict (id) do nothing;

set local role service_role;
do $$
declare
  reservation_id uuid;
  request_number integer;
begin
  for request_number in 1..15 loop
    reservation_id := public.reserve_ai_request(
      '60000000-0000-4000-8000-000000000001',
      'explain_term',
      'openai',
      'test-model',
      15
    );
    if reservation_id is null then
      raise exception 'AI rate-limit failure: request % was rejected before the configured limit', request_number;
    end if;
  end loop;

  reservation_id := public.reserve_ai_request(
    '60000000-0000-4000-8000-000000000001',
    'explain_term',
    'openai',
    'test-model',
    15
  );
  if reservation_id is not null then
    raise exception 'AI rate-limit failure: request 16 exceeded the hourly limit';
  end if;

end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.ai_request_audit where user_id = '60000000-0000-4000-8000-000000000001') <> 15 then
    raise exception 'AI audit failure: every reserved request must create one metadata-only audit row';
  end if;
end;
$$;
rollback;

-- Phase 6: bounded AI usage, auditable provider usage, and safe quota reservation.
alter table public.ai_request_audit
  drop constraint if exists ai_request_audit_outcome_check;

alter table public.ai_request_audit
  add constraint ai_request_audit_outcome_check
  check (outcome in ('started', 'allowed', 'blocked', 'error', 'rejected'));

alter table public.ai_request_audit
  add column if not exists input_characters integer
    check (input_characters is null or input_characters between 0 and 10000),
  add column if not exists input_tokens integer
    check (input_tokens is null or input_tokens >= 0),
  add column if not exists output_tokens integer
    check (output_tokens is null or output_tokens >= 0);

create index if not exists ai_request_audit_user_created_idx
  on public.ai_request_audit (user_id, created_at desc);

create index if not exists ai_request_audit_created_idx
  on public.ai_request_audit (created_at desc);

-- Replace the legacy five-argument function. This is called only by the Edge Function
-- using the service role; browser roles must never be able to reserve capacity directly.
drop function if exists public.reserve_ai_request(uuid, text, text, text, integer);

create function public.reserve_ai_request(
  p_user_id uuid,
  p_task_category text,
  p_provider text,
  p_model text,
  p_hourly_limit integer default 15,
  p_daily_limit integer default 50,
  p_global_daily_limit integer default 500
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_hourly_count integer;
  v_daily_count integer;
  v_global_daily_count integer;
  v_audit_id uuid;
  v_utc_day_start timestamptz;
begin
  if p_user_id is null
    or p_task_category is null
    or length(trim(p_task_category)) = 0
    or p_provider is null
    or p_model is null then
    raise exception 'User, task, provider, and model are required';
  end if;

  if p_hourly_limit < 1 or p_hourly_limit > 100
    or p_daily_limit < 1 or p_daily_limit > 500
    or p_global_daily_limit < 1 or p_global_daily_limit > 10000 then
    raise exception 'Invalid AI request limits';
  end if;

  -- Serialize all reservations against the global budget, then the individual user.
  -- Every invocation takes locks in this same order to avoid deadlocks.
  perform pg_advisory_xact_lock(hashtextextended('wanger-medtrack-ai-global-budget', 0));
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  v_utc_day_start := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';

  select count(*) into v_global_daily_count
  from public.ai_request_audit
  where created_at >= v_utc_day_start
    and outcome <> 'rejected';

  if v_global_daily_count >= p_global_daily_limit then
    return null;
  end if;

  select
    count(*) filter (where created_at >= now() - interval '1 hour'),
    count(*) filter (where created_at >= v_utc_day_start)
  into v_hourly_count, v_daily_count
  from public.ai_request_audit
  where user_id = p_user_id
    and created_at >= now() - interval '1 day'
    and outcome <> 'rejected';

  if v_hourly_count >= p_hourly_limit or v_daily_count >= p_daily_limit then
    return null;
  end if;

  insert into public.ai_request_audit(user_id, provider, model, task_category, outcome)
  values (p_user_id, p_provider, p_model, p_task_category, 'started')
  returning id into v_audit_id;

  return v_audit_id;
end;
$function$;

revoke all on function public.reserve_ai_request(uuid, text, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_request(uuid, text, text, text, integer, integer, integer)
  to service_role;

-- The Edge Function uses the service role for consent checks and metadata-only audit updates.
grant select on public.user_preferences to service_role;
grant select, insert, update on public.ai_request_audit to service_role;

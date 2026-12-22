-- Atomic medication schedule version changes.
-- A version is immutable except for closing its effective interval once.
create unique index if not exists medication_one_current_schedule_idx
  on public.medication_schedule_versions (user_id, medication_id)
  where effective_until is null;

create or replace function public.guard_schedule_version_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Medication schedule versions cannot be deleted';
  end if;

  if old.effective_until is not null
     or new.effective_until is null
     or (to_jsonb(new) - 'effective_until') is distinct from (to_jsonb(old) - 'effective_until') then
    raise exception 'Medication schedule versions are immutable; only an open version may be closed';
  end if;

  return new;
end;
$$;

drop trigger if exists medication_schedule_version_immutable on public.medication_schedule_versions;
create trigger medication_schedule_version_immutable
before update or delete on public.medication_schedule_versions
for each row execute function public.guard_schedule_version_update();

create policy "schedule_versions_owner_close"
on public.medication_schedule_versions
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create or replace function public.revise_medication_schedule(
  p_medication_id uuid,
  p_schedule jsonb,
  p_timezone text,
  p_effective_from timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_new_version_id uuid;
  v_time text;
  v_days jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_timezone is null or length(trim(p_timezone)) = 0 or not exists (
    select 1 from pg_timezone_names where name = p_timezone
  ) then
    raise exception 'A valid IANA timezone is required';
  end if;
  if jsonb_typeof(p_schedule) <> 'array' then
    raise exception 'Schedule must be a JSON array';
  end if;

  for v_time, v_days in
    select item->>'local_time', item->'days_of_week'
    from jsonb_array_elements(p_schedule) item
  loop
    if v_time is null or v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]
  end loop;

  if (select count(*) from jsonb_array_elements(p_schedule)) <>
     (select count(distinct item->>'local_time') from jsonb_array_elements(p_schedule) item) then
    raise exception 'Duplicate schedule times are not allowed';
  end if;

  perform 1 from public.medications
   where id = p_medication_id and user_id = v_user_id and status = 'active'
   for update;
  if not found then
    raise exception 'Medication not found or not active';
  end if;

  if exists (
    select 1 from public.medication_schedule_versions
    where medication_id = p_medication_id and user_id = v_user_id
      and effective_from >= p_effective_from
  ) then
    raise exception 'New schedule version must start after the previous version';
  end if;

  update public.medication_schedule_versions
     set effective_until = p_effective_from
   where medication_id = p_medication_id
     and user_id = v_user_id
     and effective_until is null;

  insert into public.medication_schedule_versions (
    medication_id, user_id, effective_from, schedule_timezone, schedule, source
  ) values (
    p_medication_id, v_user_id, p_effective_from, p_timezone, p_schedule, 'user_entered'
  ) returning id into v_new_version_id;

  return v_new_version_id;
end;
$$;

revoke all on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) from public;
grant execute on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) to authenticated;
 then
      raise exception 'Invalid local time in schedule';
    end if;
    if v_days is null or jsonb_typeof(v_days) <> 'array' then
      raise exception 'Each schedule rule must contain a weekday array';
    end if;
    if jsonb_array_length(v_days) <> 7
       or exists (
         select 1 from jsonb_array_elements_text(v_days) day_value
         where day_value !~ '^[0-6]
  end loop;

  if (select count(*) from jsonb_array_elements(p_schedule)) <>
     (select count(distinct item->>'local_time') from jsonb_array_elements(p_schedule) item) then
    raise exception 'Duplicate schedule times are not allowed';
  end if;

  perform 1 from public.medications
   where id = p_medication_id and user_id = v_user_id and status = 'active'
   for update;
  if not found then
    raise exception 'Medication not found or not active';
  end if;

  if exists (
    select 1 from public.medication_schedule_versions
    where medication_id = p_medication_id and user_id = v_user_id
      and effective_from >= p_effective_from
  ) then
    raise exception 'New schedule version must start after the previous version';
  end if;

  update public.medication_schedule_versions
     set effective_until = p_effective_from
   where medication_id = p_medication_id
     and user_id = v_user_id
     and effective_until is null;

  insert into public.medication_schedule_versions (
    medication_id, user_id, effective_from, schedule_timezone, schedule, source
  ) values (
    p_medication_id, v_user_id, p_effective_from, p_timezone, p_schedule, 'user_entered'
  ) returning id into v_new_version_id;

  return v_new_version_id;
end;
$$;

revoke all on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) from public;
grant execute on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) to authenticated;

       )
       or (select count(distinct day_value) from jsonb_array_elements_text(v_days) day_value) <> 7 then
      raise exception 'Each daily rule must contain all seven unique weekday values';
    end if;
  end loop;

  if (select count(*) from jsonb_array_elements(p_schedule)) <>
     (select count(distinct item->>'local_time') from jsonb_array_elements(p_schedule) item) then
    raise exception 'Duplicate schedule times are not allowed';
  end if;

  perform 1 from public.medications
   where id = p_medication_id and user_id = v_user_id and status = 'active'
   for update;
  if not found then
    raise exception 'Medication not found or not active';
  end if;

  if exists (
    select 1 from public.medication_schedule_versions
    where medication_id = p_medication_id and user_id = v_user_id
      and effective_from >= p_effective_from
  ) then
    raise exception 'New schedule version must start after the previous version';
  end if;

  update public.medication_schedule_versions
     set effective_until = p_effective_from
   where medication_id = p_medication_id
     and user_id = v_user_id
     and effective_until is null;

  insert into public.medication_schedule_versions (
    medication_id, user_id, effective_from, schedule_timezone, schedule, source
  ) values (
    p_medication_id, v_user_id, p_effective_from, p_timezone, p_schedule, 'user_entered'
  ) returning id into v_new_version_id;

  return v_new_version_id;
end;
$$;

revoke all on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) from public;
grant execute on function public.revise_medication_schedule(uuid, jsonb, text, timestamptz) to authenticated;

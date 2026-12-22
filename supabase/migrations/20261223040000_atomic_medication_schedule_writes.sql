-- Phase 4: atomic medication and immutable schedule-version writes.
create or replace function public.save_medication_with_schedule(
  p_medication_id uuid,
  p_display_name text,
  p_strength text,
  p_instructions text,
  p_schedule jsonb,
  p_timezone text
)
returns table(id uuid, display_name text, strength text, instructions text)
language plpgsql
security definer
set search_path = public
as $
declare
  target_id uuid;
  effective_time timestamptz := clock_timestamp();
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(p_display_name, ''))) not between 1 and 200 then
    raise exception 'Medication name must contain 1 to 200 characters';
  end if;
  if jsonb_typeof(coalesce(p_schedule, '[]'::jsonb)) <> 'array' then
    raise exception 'Schedule must be a JSON array';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'A valid IANA timezone is required';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_schedule, '[]'::jsonb)) as rule(value)
    where jsonb_typeof(rule.value) <> 'object'
      or not (rule.value ? 'local_time')
      or (rule.value ->> 'local_time') !~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]
    insert into public.medications(user_id, display_name, strength, instructions, status)
    values (auth.uid(), trim(p_display_name), nullif(trim(coalesce(p_strength, '')), ''),
      nullif(trim(coalesce(p_instructions, '')), ''), 'active')
    returning medications.id into target_id;
  else
    update public.medications m
    set display_name = trim(p_display_name),
        strength = nullif(trim(coalesce(p_strength, '')), ''),
        instructions = nullif(trim(coalesce(p_instructions, '')), ''),
        updated_at = effective_time
    where m.id = p_medication_id and m.user_id = auth.uid() and m.status <> 'archived'
    returning m.id into target_id;

    if target_id is null then raise exception 'Medication not found or not editable'; end if;

    delete from public.dose_occurrences o
    using public.medication_schedule_versions old_schedule
    where o.schedule_version_id = old_schedule.id
      and o.user_id = auth.uid()
      and o.medication_id = target_id
      and old_schedule.effective_until is null
      and o.scheduled_for >= effective_time
      and not exists (
        select 1 from public.dose_events de
        where de.occurrence_id = o.id and de.user_id = auth.uid()
      );

    update public.medication_schedule_versions
    set effective_until = effective_time
    where medication_id = target_id and user_id = auth.uid()
      and effective_until is null and effective_from < effective_time;
  end if;

  if jsonb_array_length(coalesce(p_schedule, '[]'::jsonb)) > 0 then
    insert into public.medication_schedule_versions(
      medication_id, user_id, effective_from, schedule_timezone, schedule, source
    ) values (
      target_id, auth.uid(), effective_time, p_timezone, p_schedule, 'user_entered'
    );
  end if;

  return query
    select m.id, m.display_name, m.strength, m.instructions
    from public.medications m
    where m.id = target_id and m.user_id = auth.uid();
end;
$$;

revoke all on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) from public, anon;
grant execute on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) to authenticated;

      or (
        rule.value ? 'days_of_week'
        and (
          jsonb_typeof(rule.value -> 'days_of_week') <> 'array'
          or exists (
            select 1
            from jsonb_array_elements_text(rule.value -> 'days_of_week') as day(value)
            where day.value !~ '^[0-6]
    insert into public.medications(user_id, display_name, strength, instructions, status)
    values (auth.uid(), trim(p_display_name), nullif(trim(coalesce(p_strength, '')), ''),
      nullif(trim(coalesce(p_instructions, '')), ''), 'active')
    returning medications.id into target_id;
  else
    update public.medications m
    set display_name = trim(p_display_name),
        strength = nullif(trim(coalesce(p_strength, '')), ''),
        instructions = nullif(trim(coalesce(p_instructions, '')), ''),
        updated_at = effective_time
    where m.id = p_medication_id and m.user_id = auth.uid() and m.status <> 'archived'
    returning m.id into target_id;

    if target_id is null then raise exception 'Medication not found or not editable'; end if;

    delete from public.dose_occurrences o
    using public.medication_schedule_versions old_schedule
    where o.schedule_version_id = old_schedule.id
      and o.user_id = auth.uid()
      and o.medication_id = target_id
      and old_schedule.effective_until is null
      and o.scheduled_for >= effective_time
      and not exists (
        select 1 from public.dose_events de
        where de.occurrence_id = o.id and de.user_id = auth.uid()
      );

    update public.medication_schedule_versions
    set effective_until = effective_time
    where medication_id = target_id and user_id = auth.uid()
      and effective_until is null and effective_from < effective_time;
  end if;

  if jsonb_array_length(coalesce(p_schedule, '[]'::jsonb)) > 0 then
    insert into public.medication_schedule_versions(
      medication_id, user_id, effective_from, schedule_timezone, schedule, source
    ) values (
      target_id, auth.uid(), effective_time, p_timezone, p_schedule, 'user_entered'
    );
  end if;

  return query
    select m.id, m.display_name, m.strength, m.instructions
    from public.medications m
    where m.id = target_id and m.user_id = auth.uid();
end;
$$;

revoke all on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) from public, anon;
grant execute on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) to authenticated;

          )
        )
      )
  ) then
    raise exception 'Schedule contains an invalid local time or weekday';
  end if;

  if p_medication_id is null then
    insert into public.medications(user_id, display_name, strength, instructions, status)
    values (auth.uid(), trim(p_display_name), nullif(trim(coalesce(p_strength, '')), ''),
      nullif(trim(coalesce(p_instructions, '')), ''), 'active')
    returning medications.id into target_id;
  else
    update public.medications m
    set display_name = trim(p_display_name),
        strength = nullif(trim(coalesce(p_strength, '')), ''),
        instructions = nullif(trim(coalesce(p_instructions, '')), ''),
        updated_at = effective_time
    where m.id = p_medication_id and m.user_id = auth.uid() and m.status <> 'archived'
    returning m.id into target_id;

    if target_id is null then raise exception 'Medication not found or not editable'; end if;

    delete from public.dose_occurrences o
    using public.medication_schedule_versions old_schedule
    where o.schedule_version_id = old_schedule.id
      and o.user_id = auth.uid()
      and o.medication_id = target_id
      and old_schedule.effective_until is null
      and o.scheduled_for >= effective_time
      and not exists (
        select 1 from public.dose_events de
        where de.occurrence_id = o.id and de.user_id = auth.uid()
      );

    update public.medication_schedule_versions
    set effective_until = effective_time
    where medication_id = target_id and user_id = auth.uid()
      and effective_until is null and effective_from < effective_time;
  end if;

  if jsonb_array_length(coalesce(p_schedule, '[]'::jsonb)) > 0 then
    insert into public.medication_schedule_versions(
      medication_id, user_id, effective_from, schedule_timezone, schedule, source
    ) values (
      target_id, auth.uid(), effective_time, p_timezone, p_schedule, 'user_entered'
    );
  end if;

  return query
    select m.id, m.display_name, m.strength, m.instructions
    from public.medications m
    where m.id = target_id and m.user_id = auth.uid();
end;
$$;

revoke all on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) from public, anon;
grant execute on function public.save_medication_with_schedule(uuid,text,text,text,jsonb,text) to authenticated;

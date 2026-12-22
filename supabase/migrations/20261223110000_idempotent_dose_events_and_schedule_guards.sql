-- Phase 5 hardening: idempotent append-only dose event RPC and immutable schedule versions.

alter table public.dose_events
  add column if not exists idempotency_key uuid not null default gen_random_uuid();

create unique index if not exists dose_events_idempotency_key_idx
  on public.dose_events(idempotency_key);

alter table public.dose_events
  add constraint dose_events_id_user_unique unique (id, user_id);

alter table public.dose_events
  drop constraint if exists dose_events_correction_of_fkey;
alter table public.dose_events
  drop constraint if exists dose_events_correction_of_fk;
alter table public.dose_events
  add constraint dose_events_correction_same_owner_fk
  foreign key (correction_of, user_id)
  references public.dose_events(id, user_id)
  on delete cascade;

drop policy if exists dose_events_owner_insert on public.dose_events;

create or replace function public.guard_dose_event_correction()
returns trigger
language plpgsql
set search_path = public
as $guard$
declare
  original public.dose_events%rowtype;
begin
  if new.correction_of is null then
    return new;
  end if;

  select * into original
  from public.dose_events
  where id = new.correction_of and user_id = new.user_id;

  if not found then
    raise exception 'Correction target not found';
  end if;
  if original.occurrence_id <> new.occurrence_id then
    raise exception 'A correction must refer to the same dose occurrence';
  end if;
  if original.event_type = new.event_type then
    raise exception 'A correction must change the reported status';
  end if;
  if new.reported_at <= original.reported_at then
    raise exception 'A correction must have a later reported timestamp';
  end if;
  return new;
end;
$guard$;

drop trigger if exists dose_event_correction_guard on public.dose_events;
create trigger dose_event_correction_guard
before insert on public.dose_events
for each row execute function public.guard_dose_event_correction();

create or replace function public.record_dose_event(
  p_occurrence_id uuid,
  p_event_type text,
  p_idempotency_key uuid,
  p_note text default null,
  p_correction_of uuid default null
)
returns table(event_id uuid, occurrence_id uuid, event_type text, reported_at timestamptz, correction_of uuid)
language plpgsql
security definer
set search_path = public
as $record$
declare
  caller_id uuid := auth.uid();
  saved_id uuid;
  existing public.dose_events%rowtype;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if p_event_type not in ('taken', 'skipped', 'uncertain') then
    raise exception 'Invalid user-reported dose status';
  end if;
  if p_idempotency_key is null then raise exception 'Idempotency key is required'; end if;
  if p_note is not null and length(p_note) > 1000 then raise exception 'Note is too long'; end if;

  perform o.id from public.dose_occurrences as o
  where o.id = p_occurrence_id and o.user_id = caller_id;
  if not found then raise exception 'Dose occurrence not found'; end if;

  insert into public.dose_events (
    occurrence_id, user_id, event_type, idempotency_key, note, correction_of, reported_at
  ) values (
    p_occurrence_id, caller_id, p_event_type::public.dose_event_status, p_idempotency_key, p_note, p_correction_of, clock_timestamp()
  )
  on conflict (idempotency_key) do nothing
  returning dose_events.id into saved_id;

  if saved_id is null then
    select e.* into existing
    from public.dose_events as e
    where e.idempotency_key = p_idempotency_key and e.user_id = caller_id;

    if not found then
      raise exception 'Idempotency key already belongs to another user';
    end if;
    if existing.occurrence_id <> p_occurrence_id
      or existing.event_type <> p_event_type
      or existing.note is distinct from p_note
      or existing.correction_of is distinct from p_correction_of then
      raise exception 'Idempotency key was already used for a different dose event';
    end if;
    saved_id := existing.id;
  end if;

  return query
  select e.id, e.occurrence_id, e.event_type::text, e.reported_at, e.correction_of
  from public.dose_events e
  where e.id = saved_id and e.user_id = caller_id;
end;
$record$;

revoke all on function public.record_dose_event(uuid,text,uuid,text,uuid) from public, anon;
grant execute on function public.record_dose_event(uuid,text,uuid,text,uuid) to authenticated;

-- One open schedule version per medication. Historical versions can only be closed once.
create unique index if not exists medication_one_current_schedule_idx
  on public.medication_schedule_versions(user_id, medication_id)
  where effective_until is null;

create or replace function public.guard_schedule_version_update()
returns trigger
language plpgsql
set search_path = public
as $schedule_guard$
begin
  if old.effective_until is not null
    or new.effective_until is null
    or (to_jsonb(new) - 'effective_until') is distinct from (to_jsonb(old) - 'effective_until') then
    raise exception 'Medication schedule versions are immutable; only an open version may be closed';
  end if;
  return new;
end;
$schedule_guard$;

drop trigger if exists medication_schedule_version_immutable on public.medication_schedule_versions;
create trigger medication_schedule_version_immutable
before update on public.medication_schedule_versions
for each row execute function public.guard_schedule_version_update();

create or replace function public.guard_schedule_version_delete()
returns trigger
language plpgsql
set search_path = public
as $schedule_delete$
begin
  -- Permit parent-driven cascades during account deletion; block direct deletes.
  if pg_trigger_depth() <= 1 then
    raise exception 'Medication schedule versions cannot be deleted directly';
  end if;
  return old;
end;
$schedule_delete$;

drop trigger if exists medication_schedule_version_no_delete on public.medication_schedule_versions;
create trigger medication_schedule_version_no_delete
before delete on public.medication_schedule_versions
for each row execute function public.guard_schedule_version_delete();


-- Ensure full account deletion can cascade through the complete health-data graph.
-- Application clients cannot delete schedule versions or dose events directly; this only
-- changes referential behavior when an authorized parent record is removed.

alter table public.dose_occurrences
  drop constraint if exists dose_occurrences_schedule_version_id_fkey;
alter table public.dose_occurrences
  drop constraint if exists dose_occurrences_schedule_version_id_user_id_fkey;

alter table public.dose_occurrences
  add constraint dose_occurrences_schedule_owner_fk
  foreign key (schedule_version_id, user_id)
  references public.medication_schedule_versions(id, user_id)
  on delete cascade;

alter table public.dose_events
  drop constraint if exists dose_events_correction_of_fkey;

alter table public.dose_events
  add constraint dose_events_correction_of_fk
  foreign key (correction_of)
  references public.dose_events(id)
  on delete cascade;

-- Phase 7: user-entered health conditions. This table stores records only; it does not diagnose.
create table if not exists public.medical_conditions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 200),
  clinical_code text,
  clinical_code_system text,
  status text not null default 'active' check (status in ('active', 'resolved', 'inactive')),
  onset_date date,
  resolved_date date,
  notes text check (notes is null or length(notes) <= 4000),
  source text not null default 'user_entered' check (source in ('user_entered', 'clinician', 'imported')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (resolved_date is null or onset_date is null or resolved_date >= onset_date)
);

create index if not exists medical_conditions_user_status_idx
  on public.medical_conditions(user_id, status, created_at desc);

alter table public.medical_conditions enable row level security;

create policy "conditions_owner_all"
on public.medical_conditions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

comment on table public.medical_conditions is
'User-entered health history. Values are not diagnoses validated by Wanger MedTrack.';

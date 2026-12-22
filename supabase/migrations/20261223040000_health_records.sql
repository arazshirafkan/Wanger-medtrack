-- Phase 7: structured conditions and prescription records.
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
  on public.medical_conditions(user_id, status);

create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  medication_id uuid not null,
  prescriber text,
  pharmacy text,
  prescribed_on date,
  expires_on date,
  instructions text check (instructions is null or length(instructions) <= 4000),
  source_document_id uuid,
  created_at timestamptz not null default now(),
  foreign key (medication_id, user_id)
    references public.medications(id, user_id) on delete restrict,
  check (expires_on is null or prescribed_on is null or expires_on >= prescribed_on)
);

create index if not exists prescriptions_user_date_idx
  on public.prescriptions(user_id, prescribed_on desc);

alter table public.medical_conditions enable row level security;
alter table public.prescriptions enable row level security;

create policy "conditions_owner_all"
on public.medical_conditions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "prescriptions_owner_select"
on public.prescriptions for select to authenticated
using (user_id = (select auth.uid()));

create policy "prescriptions_owner_insert"
on public.prescriptions for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "prescriptions_owner_update"
on public.prescriptions for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

alter table public.medical_documents
  add constraint medical_documents_id_user_unique unique (id, user_id);

alter table public.prescriptions
  add constraint prescriptions_source_document_owner_fk
  foreign key (source_document_id, user_id)
  references public.medical_documents(id, user_id)
  on delete set null (source_document_id);

alter table public.medical_documents
  add constraint medical_documents_allowed_mime_type
  check (media_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'));

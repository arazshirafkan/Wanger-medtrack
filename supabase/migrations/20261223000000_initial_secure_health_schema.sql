-- Wanger MedTrack initial secure data model.
-- Apply only after a dedicated Supabase project has been selected and reviewed.
-- All user-owned records are isolated by auth.uid(); no service-role access is required by the browser.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale text not null default 'en' check (locale in ('en', 'fa')),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  date_format text not null default 'system',
  time_format text not null default '24h' check (time_format in ('12h', '24h')),
  reminder_enabled boolean not null default true,
  ai_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 200),
  active_ingredient text,
  strength text,
  dosage_form text,
  instructions text,
  prescriber text,
  pharmacy text,
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  started_on date,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, user_id),
  check (ended_on is null or started_on is null or ended_on >= started_on)
);

create index if not exists medications_user_status_idx on public.medications(user_id, status);

create table if not exists public.medication_schedule_versions (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  effective_from timestamptz not null,
  effective_until timestamptz,
  schedule_timezone text not null,
  schedule jsonb not null check (jsonb_typeof(schedule) = 'array'),
  source text not null default 'user_entered' check (source in ('user_entered', 'clinician_instruction', 'imported')),
  created_at timestamptz not null default now(),
  foreign key (medication_id, user_id) references public.medications(id, user_id) on delete cascade,
  unique (id, user_id),
  check (effective_until is null or effective_until > effective_from)
);

create index if not exists schedule_versions_lookup_idx on public.medication_schedule_versions(user_id, medication_id, effective_from desc);

create table if not exists public.dose_occurrences (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null,
  schedule_version_id uuid not null references public.medication_schedule_versions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  scheduled_for timestamptz not null,
  timezone text not null,
  state text not null default 'not_recorded' check (state in ('not_recorded', 'taken', 'skipped', 'uncertain')),
  created_at timestamptz not null default now(),
  foreign key (medication_id, user_id) references public.medications(id, user_id) on delete cascade,
  foreign key (schedule_version_id, user_id) references public.medication_schedule_versions(id, user_id) on delete restrict,
  unique (user_id, medication_id, scheduled_for),
  unique (id, user_id)
);

create index if not exists dose_occurrences_user_time_idx on public.dose_occurrences(user_id, scheduled_for desc);

create table if not exists public.dose_events (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('taken', 'skipped', 'uncertain')),
  reported_at timestamptz not null default now(),
  note text check (note is null or length(note) <= 1000),
  correction_of uuid references public.dose_events(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (occurrence_id, user_id) references public.dose_occurrences(id, user_id) on delete cascade
);

create index if not exists dose_events_user_time_idx on public.dose_events(user_id, reported_at desc);

create table if not exists public.reminder_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  quiet_hours_start time,
  quiet_hours_end time,
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now(),
  check ((quiet_hours_start is null) = (quiet_hours_end is null))
);

create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.dose_occurrences(id) on delete cascade,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, occurrence_id, scheduled_for)
);

create index if not exists notification_jobs_due_idx on public.notification_jobs(status, scheduled_for) where status = 'pending';

create table if not exists public.notification_attempts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.notification_jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  outcome text not null check (outcome in ('accepted', 'rejected', 'expired', 'error')),
  provider_code text,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  clinician text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  timezone text not null default 'UTC',
  notes text check (notes is null or length(notes) <= 4000),
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);

create index if not exists appointments_user_start_idx on public.appointments(user_id, starts_at);

create table if not exists public.health_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measurement_type text not null check (length(trim(measurement_type)) between 1 and 80),
  value numeric not null,
  unit text not null check (length(trim(unit)) between 1 and 30),
  measured_at timestamptz not null,
  source text not null default 'user_entered',
  note text check (note is null or length(note) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists measurements_user_time_idx on public.health_measurements(user_id, measured_at desc);

create table if not exists public.medical_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (length(trim(file_name)) between 1 and 255),
  media_type text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 20971520),
  document_date date,
  category text not null default 'other',
  created_at timestamptz not null default now()
);

create table if not exists public.access_grants (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  grantee_user_id uuid not null references auth.users(id) on delete cascade,
  scopes text[] not null check (cardinality(scopes) > 0),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (owner_user_id <> grantee_user_id)
);

create index if not exists access_grants_owner_idx on public.access_grants(owner_user_id, revoked_at, expires_at);

create table if not exists public.ai_request_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  model text not null,
  task_category text not null,
  outcome text not null check (outcome in ('allowed', 'blocked', 'error')),
  created_at timestamptz not null default now()
);

create table if not exists public.security_audit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  resource_type text,
  resource_id uuid,
  created_at timestamptz not null default now()
);

-- Enable RLS on every exposed user-data table.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles','user_preferences','medications','medication_schedule_versions',
    'dose_occurrences','dose_events','reminder_preferences','notification_jobs',
    'notification_attempts','appointments','health_measurements','medical_documents',
    'access_grants','ai_request_audit','security_audit_events'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end $$;

-- Owner-only policies. Caregiver scopes are deliberately not enabled in this baseline.
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "preferences_owner_all" on public.user_preferences for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "medications_owner_select" on public.medications for select to authenticated using (user_id = (select auth.uid()));
create policy "medications_owner_insert" on public.medications for insert to authenticated with check (user_id = (select auth.uid()));
create policy "medications_owner_update" on public.medications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Medication records are archived, not hard-deleted, so their schedule and dose history remain auditable.

create policy "schedule_versions_owner_select" on public.medication_schedule_versions for select to authenticated using (user_id = (select auth.uid()));
create policy "schedule_versions_owner_insert" on public.medication_schedule_versions for insert to authenticated with check (user_id = (select auth.uid()));

create policy "occurrences_owner_select" on public.dose_occurrences for select to authenticated using (user_id = (select auth.uid()));
create policy "occurrences_owner_insert" on public.dose_occurrences for insert to authenticated with check (user_id = (select auth.uid()));

create policy "dose_events_owner_select" on public.dose_events for select to authenticated using (user_id = (select auth.uid()));
create policy "dose_events_owner_insert" on public.dose_events for insert to authenticated with check (user_id = (select auth.uid()));

create policy "reminder_preferences_owner_all" on public.reminder_preferences for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "notification_jobs_owner_select" on public.notification_jobs for select to authenticated using (user_id = (select auth.uid()));
create policy "notification_attempts_owner_select" on public.notification_attempts for select to authenticated using (user_id = (select auth.uid()));

create policy "appointments_owner_all" on public.appointments for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "measurements_owner_all" on public.health_measurements for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "documents_owner_all" on public.medical_documents for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "grants_owner_select" on public.access_grants for select to authenticated using (owner_user_id = (select auth.uid()));
create policy "grants_owner_insert" on public.access_grants for insert to authenticated with check (owner_user_id = (select auth.uid()));
create policy "grants_owner_update" on public.access_grants for update to authenticated using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));

create policy "ai_audit_owner_select" on public.ai_request_audit for select to authenticated using (user_id = (select auth.uid()));
create policy "security_audit_owner_select" on public.security_audit_events for select to authenticated using (user_id = (select auth.uid()));

-- Dose event history is append-only for clients: no UPDATE or DELETE policies are defined. The occurrence state is a cache only; the event ledger is authoritative.
-- Notification queue writes are server-owned: clients receive read-only access.
-- No service-role key or privileged credential belongs in the browser.

-- Private document storage. Object names must start with the authenticated user's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'medical-documents',
  'medical-documents',
  false,
  20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "medical_documents_storage_select_own"
on storage.objects for select to authenticated
using (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "medical_documents_storage_insert_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "medical_documents_storage_update_own"
on storage.objects for update to authenticated
using (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "medical_documents_storage_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

alter table public.user_preferences
  add column if not exists ai_consent_at timestamptz,
  add column if not exists ai_disabled_at timestamptz,
  add column if not exists ai_consent_version text;

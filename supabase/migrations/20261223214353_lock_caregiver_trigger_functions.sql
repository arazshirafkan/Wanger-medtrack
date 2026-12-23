-- Trigger functions are invoked by PostgreSQL, not through the Data API.
-- Supabase project defaults can grant EXECUTE to API roles independently of PUBLIC.
-- Revoke every API-role grant explicitly; trigger execution remains unaffected.

revoke all on function public.audit_caregiver_grant_decision()
  from public, anon, authenticated, service_role;

revoke all on function public.guard_caregiver_grantee_update()
  from public, anon, authenticated, service_role;

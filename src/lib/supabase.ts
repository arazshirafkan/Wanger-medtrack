import { createClient } from '@supabase/supabase-js';

// Supabase publishable keys are designed for browser use. Keep environment
// overrides for other deployments, but make the canonical Pages deployment
// work even when GitHub Actions repository variables have not been configured.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://qjuqhticwgpmpcibtxam.supabase.co';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_uI9RAGL8WyceHS0kOt8i4g_ppm_KDe6';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function getSupabaseNativeConfig() {
  return { supabaseURL: supabaseUrl, publishableKey: supabasePublishableKey };
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
        // Use the SDK's persistent browser storage so the PKCE verifier survives
        // provider redirects and browser tab hand-offs.
      },
    })
  : null;

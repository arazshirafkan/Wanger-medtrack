import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const PRODUCTION_APP_URL = 'https://arazshirafkan.github.io/wanger-medtrack/';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  authError: string;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let pendingCallbackCode: string | null = null;
let pendingCallbackExchange: ReturnType<NonNullable<typeof supabase>['auth']['exchangeCodeForSession']> | null = null;

function exchangeCallbackCode(code: string) {
  if (pendingCallbackCode !== code || !pendingCallbackExchange) {
    pendingCallbackCode = code;
    pendingCallbackExchange = supabase!.auth.exchangeCodeForSession(code);
  }
  return pendingCallbackExchange;
}

function getOAuthRedirectUrl() {
  // Keep local PKCE verification on the same origin that created its verifier.
  // Production always returns to the canonical GitHub Pages deployment.
  if (['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return new URL('/', window.location.origin).toString();
  }
  return PRODUCTION_APP_URL;
}

function cleanCallbackUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('code');
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const callbackCode = new URLSearchParams(window.location.search).get('code');
    const callbackParams = new URLSearchParams(window.location.hash.slice(1));
    const returnedError = callbackParams.get('error_description') || callbackParams.get('error');

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (callbackCode && event === 'INITIAL_SESSION') return;
      setSession(nextSession);
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') setAuthError('');
      setLoading(false);
    });

    if (callbackCode) {
      setLoading(true);
      void exchangeCallbackCode(callbackCode).then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setSession(null);
          setAuthError(`تکمیل ورود ناموفق بود: ${error.message}. دوباره از صفحه اصلی وارد شو.`);
        } else {
          setSession(data.session);
          setAuthError('');
        }
        cleanCallbackUrl();
        setLoading(false);
      }).catch((error: unknown) => {
        if (!mounted) return;
        setSession(null);
        setAuthError(error instanceof Error ? error.message : 'تبادل کد ورود ناموفق بود. دوباره تلاش کن.');
        cleanCallbackUrl();
        setLoading(false);
      });
    } else if (returnedError) {
      setAuthError(returnedError);
      cleanCallbackUrl();
      setLoading(false);
    } else {
      void supabase.auth.getSession().then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setSession(null);
          setAuthError(error.message);
        } else {
          setSession(data.session);
        }
        setLoading(false);
      }).catch((error: unknown) => {
        if (!mounted) return;
        setSession(null);
        setAuthError(error instanceof Error ? error.message : 'بررسی نشست ورود ناموفق بود.');
        setLoading(false);
      });
    }

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    configured: isSupabaseConfigured,
    loading,
    session,
    user: session?.user ?? null,
    authError,
    signInWithGoogle: async () => {
      if (!supabase) return 'اتصال پایگاه هویت پیکربندی نشده است.';
      setAuthError('');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: getOAuthRedirectUrl() },
      });
      return error?.message ?? null;
    },
    signOut: async () => {
      if (!supabase) return 'اتصال پایگاه هویت در دسترس نیست.';
      const { error } = await supabase.auth.signOut();
      return error?.message ?? null;
    },
  }), [authError, loading, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}

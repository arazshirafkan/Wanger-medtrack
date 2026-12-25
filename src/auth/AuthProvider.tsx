import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseNativeConfig, isSupabaseConfigured, supabase } from '../lib/supabase';
import { nativeAlarmPlugin, syncNativeAlarmSession } from '../data/native-alarms';

const PRODUCTION_APP_URL = 'https://arazshirafkan.github.io/Wanger-medtrack/';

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
  if (window.Capacitor?.isNativePlatform?.()) return 'wanger-medtrack://auth-callback';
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
      void (async () => {
        try {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          let restoredSession = data.session;
          const native = nativeAlarmPlugin();
          if (native) {
            const nativeSession = (await native.getSession()).session;
            if (nativeSession && restoredSession && nativeSession.userId !== restoredSession.user.id) {
              try {
                await native.clearSession();
              } catch (clearError) {
                console.error('Could not clear a stale native session from another account.', clearError);
              }
            } else if (nativeSession && (!restoredSession || nativeSession.expiresAt > (restoredSession.expires_at ?? 0))) {
              const restored = await supabase.auth.setSession({
                access_token: nativeSession.accessToken,
                refresh_token: nativeSession.refreshToken,
              });
              if (restored.error) throw restored.error;
              restoredSession = restored.data.session;
            }
          }
          if (!mounted) return;
          setSession(restoredSession);
          setLoading(false);
        } catch (error: unknown) {
          if (!mounted) return;
          setSession(null);
          setAuthError(error instanceof Error ? error.message : 'بررسی نشست ورود ناموفق بود.');
          setLoading(false);
        }
      })();
    }

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    const plugin = nativeAlarmPlugin();
    if (!plugin) return;
    if (!session) {
      void syncNativeAlarmSession(null).catch((error: unknown) => {
        console.error('Could not clear the native alarm session.', error);
      });
      return;
    }
    const config = getSupabaseNativeConfig();
    void syncNativeAlarmSession({
      userId: session.user.id,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600),
      ...config,
    }).catch((error: unknown) => {
      console.error('Could not securely sync the native alarm session.', error);
    });
  }, [loading, session]);

  useEffect(() => {
    const native = nativeAlarmPlugin();
    const authClient = supabase;
    if (!native || !authClient || !session) return;
    let active = true;
    const restoreLatestNativeSession = async () => {
      try {
        const stored = (await native.getSession()).session;
        if (!active || !stored || stored.userId !== session.user.id || stored.expiresAt <= (session.expires_at ?? 0) + 1) return;
        const result = await authClient.auth.setSession({
          access_token: stored.accessToken,
          refresh_token: stored.refreshToken,
        });
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Could not restore the latest native alarm session.', error);
      }
    };
    const onResume = () => {
      if (document.visibilityState === 'visible') void restoreLatestNativeSession();
    };
    window.addEventListener('focus', onResume);
    window.addEventListener('online', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      active = false;
      window.removeEventListener('focus', onResume);
      window.removeEventListener('online', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [session]);

  const value = useMemo<AuthContextValue>(() => ({
    configured: isSupabaseConfigured,
    loading,
    session,
    user: session?.user ?? null,
    authError,
    signInWithGoogle: async () => {
      if (!supabase) return 'اتصال پایگاه هویت پیکربندی نشده است.';
      setAuthError('');
      const native = nativeAlarmPlugin();
      if (native) {
        try {
          const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: getOAuthRedirectUrl(), skipBrowserRedirect: true },
          });
          if (error) return error.message;
          if (!data.url) return 'لینک ورود گوگل ساخته نشد.';
          const callback = await native.authenticate({ url: data.url });
          const code = new URL(callback.url).searchParams.get('code');
          if (!code) return 'گوگل کد بازگشت ورود را ارسال نکرد.';
          const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) return exchangeError.message;
          setSession(exchanged.session);
          return null;
        } catch (error) {
          return error instanceof Error ? error.message : 'ورود امن گوگل در نسخه بومی ناموفق بود.';
        }
      }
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

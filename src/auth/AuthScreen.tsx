import { useState } from 'react';
import { useAuth } from './AuthProvider';

export default function AuthScreen() {
  const { signInWithGoogle, authError } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const message = await signInWithGoogle();
      if (message) {
        setError(message);
        setBusy(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'شروع ورود با Google ناموفق بود. اتصال اینترنت و تنظیمات مرورگر را بررسی کن.');
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen" dir="rtl">
      <section className="auth-card">
        <span className="brand-mark">W</span>
        <span className="eyebrow">WANGER MEDTRACK</span>
        <h1>ورود امن به فضای سلامت</h1>
        <p>برای دسترسی به اطلاعات سلامت، ابتدا با حساب Google وارد شو. اطلاعات حساب و داده‌های سلامت از هم جدا نگهداری می‌شوند.</p>
        <button className="primary-button auth-button" onClick={handleSignIn} disabled={busy}>
          {busy ? 'در حال انتقال به Google…' : 'ادامه با Google'}
        </button>
        {(error || authError) && <p className="auth-error" role="alert">{error || authError}</p>}
        <small>اتصال امن با Supabase Auth · ورود با جریان PKCE</small>
      </section>
    </main>
  );
}

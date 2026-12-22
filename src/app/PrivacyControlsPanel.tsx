import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { exportUserData } from '../data/privacy';

export default function PrivacyControlsPanel({ userId }: { userId: string }) {
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function downloadExport() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await exportUserData(userId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `wanger-medtrack-export-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage('خروجی اطلاعات حساب آماده شد. فایل‌های اصلی مدارک داخل JSON نیستند.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'خروجی اطلاعات آماده نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    if (!supabase || confirmation !== 'DELETE' || !email.trim()) return;
    if (!window.confirm('این کار غیرقابل بازگشت است. تمام سوابق حساب و فایل‌های خصوصی حذف خواهند شد. ادامه می‌دهی؟')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: functionError } = await supabase.functions.invoke('delete-account', {
        body: { confirmEmail: email.trim(), confirmation },
      });
      if (functionError) throw functionError;
      setMessage('حساب حذف شد. در حال بازگشت به صفحه ورود…');
      window.location.assign(import.meta.env.BASE_URL);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'حذف حساب انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel full-panel privacy-controls">
      <span className="eyebrow">کنترل داده و حساب</span>
      <h3>خروجی اطلاعات و حذف حساب</h3>
      <p className="muted">می‌توانی نسخه JSON از سوابق پایگاه داده دریافت کنی. فایل‌های اصلی مدارک پزشکی در این خروجی نیستند و باید جداگانه دریافت شوند.</p>
      <button className="secondary-button" disabled={busy} onClick={() => void downloadExport()}>{busy ? 'در حال آماده‌سازی…' : 'دریافت خروجی اطلاعات من'}</button>
      <div className="account-delete-area">
        <strong>حذف دائمی حساب</strong>
        <p className="muted">برای حذف، نشست باید در ۱۵ دقیقه اخیر دوباره احراز هویت شده باشد. تمام اطلاعات حساب، مجوزهای اشتراک‌گذاری و فایل‌های خصوصی حذف می‌شوند.</p>
        <label>ایمیل حساب<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ایمیل حساب را وارد کن" /></label>
        <label>برای تأیید عبارت DELETE را وارد کن<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label>
        <button className="danger-button" disabled={busy || confirmation !== 'DELETE' || !email.trim()} onClick={() => void deleteAccount()}>حذف دائمی حساب</button>
      </div>
      {message && <p className="settings-message" role="status">{message}</p>}
      {error && <p className="data-error" role="alert">{error}</p>}
    </section>
  );
}

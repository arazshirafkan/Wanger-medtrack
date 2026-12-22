import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

interface Grant {
  id: string;
  grantee_email: string | null;
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

const scopeLabels: Record<string, string> = {
  medications: 'فهرست داروها و برنامه‌ها',
  dose_history: 'سوابق گزارش مصرف',
  appointments: 'قرارهای پزشکی',
  measurements: 'اندازه‌گیری‌ها',
};

export default function CaregiverPanel({ userId, configured }: { userId?: string; configured: boolean }) {
  const [email, setEmail] = useState('');
  const [scopes, setScopes] = useState<string[]>(['medications', 'dose_history']);
  const [expiresAt, setExpiresAt] = useState('');
  const [grants, setGrants] = useState<Grant[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!userId || !supabase) return;
    const { data, error: loadError } = await supabase.from('access_grants')
      .select('id,grantee_email,scopes,expires_at,revoked_at,created_at')
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: false });
    if (loadError) throw loadError;
    setGrants((data ?? []) as Grant[]);
  }, [userId]);

  useEffect(() => {
    if (!userId || !configured) return;
    let active = true;
    void refresh().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'بارگذاری دسترسی‌ها انجام نشد.');
    });
    return () => { active = false; };
  }, [userId, configured, refresh]);

  function toggleScope(scope: string, checked: boolean) {
    setScopes((current) => checked ? [...current, scope] : current.filter((item) => item !== scope));
  }

  async function grantAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || scopes.length === 0) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const { error: invokeError } = await supabase.functions.invoke('manage-caregiver-access', {
        body: { action: 'grant', email, scopes, expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null },
      });
      if (invokeError) throw invokeError;
      setEmail(''); setExpiresAt('');
      await refresh();
      setMessage('دسترسی محدود فعال شد. مراقب اکنون می‌تواند با حساب تأییدشده خود داده‌های انتخاب‌شده را فقط مشاهده کند.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ایجاد دسترسی انجام نشد.');
    } finally { setBusy(false); }
  }

  async function revoke(grantId: string) {
    if (!supabase) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const { error: invokeError } = await supabase.functions.invoke('manage-caregiver-access', {
        body: { action: 'revoke', grantId },
      });
      if (invokeError) throw invokeError;
      await refresh();
      setMessage('دسترسی لغو شد.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'لغو دسترسی انجام نشد.');
    } finally { setBusy(false); }
  }

  if (!configured || !userId) return <section className="panel full-panel"><h3>دسترسی مراقب</h3><div className="empty-state"><strong>حساب امن لازم است</strong><p>اشتراک‌گذاری در حالت پیش‌نمایش غیرفعال است.</p></div></section>;

  return <section className="panel full-panel">
    <span className="eyebrow">اشتراک‌گذاری محدود و قابل لغو</span>
    <h3>دسترسی مراقب</h3>
    <div className="ai-safety-note"><strong>توجه:</strong> دسترسی پس از ثبت، بلافاصله برای حساب موجود و دارای ایمیل تأییدشده فعال می‌شود. هیچ ایمیلی ارسال نمی‌شود. مراقب فقط داده‌های انتخاب‌شده را می‌بیند و امکان ویرایش ندارد. مدارک فایل‌دار و دستیار هوشمند قابل اشتراک نیستند.</div>
    <form className="entry-form" onSubmit={grantAccess}>
      <label className="wide-field">ایمیل حساب مراقب<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="caregiver@example.com" /></label>
      <div className="scope-picker wide-field"><strong>داده‌های قابل مشاهده</strong>{Object.entries(scopeLabels).map(([scope, label]) => <label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={(event) => toggleScope(scope, event.target.checked)} />{label}</label>)}</div>
      <label>انقضای دسترسی (اختیاری)<input type="date" value={expiresAt} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setExpiresAt(event.target.value)} /><small>حداکثر یک سال. خالی یعنی بدون تاریخ انقضای خودکار.</small></label>
      <div className="form-actions"><button className="primary-button" disabled={busy || scopes.length === 0 || !email.trim()}>{busy ? 'در حال ثبت…' : 'فعال‌کردن دسترسی'}</button></div>
    </form>
    {error && <p className="data-error" role="alert">{error}</p>}
    {message && <p className="settings-feedback" role="status">{message}</p>}
    <div className="settings-group"><strong>دسترسی‌های ثبت‌شده</strong>
      {grants.length === 0 ? <p>هنوز دسترسی‌ای ایجاد نشده است.</p> : grants.map((grant) => {
        const expired = grant.expires_at ? Date.parse(grant.expires_at) <= Date.now() : false;
        const active = !grant.revoked_at && !expired;
        return <div className="grant-row" key={grant.id}><div><strong>{grant.grantee_email ?? 'حساب مراقب'}</strong><small>{grant.scopes.map((scope) => scopeLabels[scope] ?? scope).join('، ')}</small><small>{grant.expires_at ? `انقضا: ${new Date(grant.expires_at).toLocaleDateString('fa-IR')}` : 'بدون انقضای خودکار'}</small><span className={active ? 'grant-active' : 'grant-revoked'}>{grant.revoked_at ? 'لغوشده' : expired ? 'منقضی' : 'فعال'}</span></div>{active && <button className="danger-button" disabled={busy} onClick={() => void revoke(grant.id)}>لغو دسترسی</button>}</div>;
      })}
    </div>
  </section>;
}

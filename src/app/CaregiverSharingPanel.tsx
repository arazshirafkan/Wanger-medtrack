import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

const scopeOptions = [
  { value: 'medications:read', label: 'فهرست داروها' },
  { value: 'dose_history:read', label: 'سوابق گزارش مصرف' },
  { value: 'appointments:read', label: 'قرارهای پزشکی' },
  { value: 'measurements:read', label: 'اندازه‌گیری‌ها' },
  { value: 'conditions:read', label: 'سوابق وضعیت سلامت' },
  { value: 'documents:read', label: 'مدارک پزشکی' },
  { value: 'prescriptions:read', label: 'نسخه‌ها' },
];

interface AccessGrant {
  id: string;
  grantee_label: string | null;
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export default function CaregiverSharingPanel({ userId }: { userId: string }) {
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [email, setEmail] = useState('');
  const [scopes, setScopes] = useState<string[]>(['medications:read']);
  const [expiresOn, setExpiresOn] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('access_grants')
      .select('id, grantee_label, scopes, expires_at, revoked_at, created_at')
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    setGrants((data ?? []) as AccessGrant[]);
  }, [userId]);

  useEffect(() => {
    let active = true;
    void refresh().catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'فهرست دسترسی‌ها بارگذاری نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh]);

  function toggleScope(scope: string, checked: boolean) {
    setScopes((current) => checked
      ? [...current, scope]
      : current.filter((value) => value !== scope));
  }

  async function createGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || scopes.length === 0 || !supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const expiresAt = new Date(`${expiresOn}T23:59:59`).toISOString();
      const { error } = await supabase.rpc('create_caregiver_access', {
        p_grantee_email: email.trim(),
        p_scopes: scopes,
        p_expires_at: expiresAt,
      });
      if (error) throw error;
      setEmail('');
      await refresh();
      setMessage('دسترسی محدود ایجاد شد. گیرنده باید با همین ایمیل وارد حساب خود شود.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ایجاد دسترسی انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function revokeGrant(grantId: string) {
    if (!supabase || !window.confirm('دسترسی این فرد فوراً لغو شود؟')) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('revoke_caregiver_access', { p_grant_id: grantId });
      if (error) throw error;
      await refresh();
      setMessage('دسترسی لغو شد.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'لغو دسترسی انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel full-panel caregiver-panel">
      <span className="eyebrow">اشتراک‌گذاری کنترل‌شده</span>
      <h3>دسترسی مراقب یا همراه</h3>
      <p className="muted">فقط کاربران دارای حساب می‌توانند دسترسی بگیرند. مجوزها فقط خواندنی، محدود به دسته‌های انتخابی و حداکثر یک‌ساله هستند. لغو دسترسی فوراً اعمال می‌شود.</p>
      <form className="entry-form caregiver-form" onSubmit={createGrant}>
        <label>ایمیل حساب گیرنده<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="caregiver@example.com" /></label>
        <label>تاریخ انقضا<input type="date" required min={new Date().toISOString().slice(0, 10)} value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} /></label>
        <fieldset className="scope-fieldset">
          <legend>دامنه دسترسی</legend>
          <div className="scope-grid">{scopeOptions.map((option) => <label key={option.value}><input type="checkbox" checked={scopes.includes(option.value)} onChange={(event) => toggleScope(option.value, event.target.checked)} />{option.label}</label>)}</div>
        </fieldset>
        <div className="form-actions"><button className="primary-button" disabled={busy || scopes.length === 0}>{busy ? 'در حال ذخیره…' : 'ایجاد دسترسی محدود'}</button></div>
      </form>
      <div className="grant-list">
        {loading && <p className="loading-note" role="status">در حال بارگذاری…</p>}
        {grants.map((grant) => {
          const revoked = Boolean(grant.revoked_at);
          const expired = Boolean(grant.expires_at && new Date(grant.expires_at).getTime() <= Date.now());
          return <div className="list-row" key={grant.id}>
            <span className="list-icon">♧</span>
            <div><strong>{grant.grantee_label ?? 'حساب گیرنده'}</strong><small>{grant.scopes.map((scope) => scopeOptions.find((option) => option.value === scope)?.label ?? scope).join('، ')}</small><small>{revoked ? 'لغوشده' : expired ? 'منقضی‌شده' : `معتبر تا ${new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(grant.expires_at!))}`}</small></div>
            {!revoked && !expired && <button className="text-button danger-text" disabled={busy} onClick={() => void revokeGrant(grant.id)}>لغو دسترسی</button>}
          </div>;
        })}
        {!loading && grants.length === 0 && <div className="empty-state"><strong>دسترسی مشترکی وجود ندارد</strong><p>تا وقتی خودت مجوز نسازی، هیچ مراقبی به اطلاعاتت دسترسی ندارد.</p></div>}
      </div>
      {message && <p className="settings-message" role="status">{message}</p>}
    </section>
  );
}

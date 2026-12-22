import { useEffect, useState } from 'react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getReminderPreferences,
  isPushSupported,
  updateQuietHours,
} from '../data/notifications';

export default function NotificationSettings({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void getReminderPreferences(userId).then((preferences) => {
      if (!active) return;
      setEnabled(preferences.enabled);
      setQuietStart(preferences.quietHoursStart);
      setQuietEnd(preferences.quietHoursEnd);
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'تنظیمات اعلان بارگذاری نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function toggleNotifications() {
    setBusy(true);
    setMessage('');
    try {
      if (enabled) {
        await disablePushNotifications(userId);
        setEnabled(false);
        setMessage('اعلان‌های وب غیرفعال شدند.');
      } else {
        await enablePushNotifications(userId);
        setEnabled(true);
        setMessage('اعلان‌های وب فعال شدند. ارسال واقعی به تنظیم سرور و زمان‌بند وابسته است.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تغییر تنظیمات اعلان انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function saveQuietHours() {
    setBusy(true);
    setMessage('');
    try {
      await updateQuietHours(userId, enabled, quietStart, quietEnd);
      setMessage('ساعات سکوت ذخیره شد.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیره ساعات سکوت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel full-panel notification-settings">
      <span className="eyebrow">کنترل اعلان‌ها</span>
      <h3>یادآوری‌های وب</h3>
      <p className="muted">اعلان‌ها فقط یادآور رویدادهای ثبت‌شده هستند. متن اعلان شامل نام دارو یا اطلاعات پزشکی نیست.</p>
      {!isPushSupported() && <p className="settings-note" role="status">این مرورگر از Web Push پشتیبانی نمی‌کند یا در محیط امن اجرا نشده است.</p>}
      <div className="settings-row">
        <div><strong>اعلان‌های مرورگر</strong><small>{enabled ? 'فعال' : 'غیرفعال'}</small></div>
        <button className={enabled ? 'secondary-button' : 'primary-button'} onClick={toggleNotifications} disabled={busy || loading || !isPushSupported()}>
          {busy ? 'در حال ذخیره…' : enabled ? 'غیرفعال‌کردن' : 'فعال‌کردن اعلان‌ها'}
        </button>
      </div>
      <div className="quiet-hours">
        <strong>ساعات سکوت</strong>
        <p className="muted">در این بازه، اعلان‌ها به تعویق می‌افتند و پس از پایان بازه دوباره بررسی می‌شوند.</p>
        <div className="quiet-inputs">
          <label>شروع<input type="time" value={quietStart} onChange={(event) => setQuietStart(event.target.value)} /></label>
          <label>پایان<input type="time" value={quietEnd} onChange={(event) => setQuietEnd(event.target.value)} /></label>
          <button className="secondary-button" onClick={saveQuietHours} disabled={busy || loading}>ذخیره ساعات سکوت</button>
        </div>
      </div>
      {message && <p className="settings-message" role="status">{message}</p>}
      <small className="settings-footnote">فعال‌سازی اعلان در مرورگر به‌تنهایی به معنی راه‌اندازی زمان‌بند سمت سرور نیست.</small>
    </section>
  );
}

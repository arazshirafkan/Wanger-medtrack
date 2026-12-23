import { useEffect, useState } from 'react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getReminderPreferences,
  isPushSupported,
  removeCurrentDevicePushSubscription,
  updateQuietHours,
} from '../data/notifications';
import { areNativeAlarmsEnabled, disableNativeDoseAlarms, enableNativeDoseAlarms, getNativeAlarmAuthorization, isNativeAlarmAvailable, requestNativeAlarmAuthorization } from '../data/native-alarms';

export default function NotificationSettings({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [nativeAuthorized, setNativeAuthorized] = useState(false);
  const [nativeEnabled, setNativeEnabled] = useState(areNativeAlarmsEnabled());

  useEffect(() => {
    setNativeAvailable(isNativeAlarmAvailable());
    setNativeEnabled(areNativeAlarmsEnabled());
    void getNativeAlarmAuthorization().then((status) => setNativeAuthorized(status === 'authorized'));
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
        setMessage('مجوز و اشتراک این دستگاه ثبت شد. آلارم نوبت‌های آینده طبق برنامه مصرف ارسال می‌شود.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تغییر تنظیمات اعلان انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const refreshNativeState = () => {
      setNativeEnabled(areNativeAlarmsEnabled());
      void getNativeAlarmAuthorization().then((status) => {
        setNativeAuthorized(status === 'authorized');
      });
    };
    window.addEventListener('medtrack-native-alarm-permission-changed', refreshNativeState);
    window.addEventListener('focus', refreshNativeState);
    document.addEventListener('visibilitychange', refreshNativeState);
    return () => {
      window.removeEventListener('medtrack-native-alarm-permission-changed', refreshNativeState);
      window.removeEventListener('focus', refreshNativeState);
      document.removeEventListener('visibilitychange', refreshNativeState);
    };
  }, []);

  async function enableNativeAlarms() {
    setBusy(true);
    setMessage('');
    try {
      const granted = await requestNativeAlarmAuthorization();
      if (granted) {
        await removeCurrentDevicePushSubscription(userId);
        enableNativeDoseAlarms();
      }
      setNativeAuthorized(granted);
      setNativeEnabled(granted);
      setMessage(granted
        ? 'مجوز آلارم بومی فعال شد؛ نوبت‌های آینده روی دستگاه زمان‌بندی می‌شوند و اشتراک Web Push همین محیط برنامه حذف شد. اگر PWA را جداگانه در Safari فعال کرده‌ای، اعلان‌های آن را نیز از خود Safari خاموش کن.'
        : 'مجوز آلارم بومی داده نشد. یادآور وب همچنان جداگانه قابل استفاده است.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'فعال‌سازی آلارم بومی انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function disableNativeAlarms() {
    setBusy(true);
    setMessage('');
    try {
      await disableNativeDoseAlarms();
      setNativeEnabled(false);
      setMessage('آلارم‌های بومی این دستگاه لغو شدند.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'لغو آلارم‌های بومی انجام نشد.');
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
      <h3>یادآوری و آلارم دارو</h3>
      <p className="muted">در نسخه وب از Web Push استفاده می‌شود. در نسخه بومی iOS، آلارم سیستم با مجوز جداگانه فعال می‌شود. نام دارو و جزئیات پزشکی روی صفحه قفل نمایش داده نمی‌شود.</p>
      <div className="reminder-settings-note"><strong>پاسخ به آلارم</strong><span>خوردم / الان می‌خورم · ۵ دقیقه دیگر</span><small>در نسخه وب، رفتار اعلان به مرورگر وابسته است. در iOS، دکمه توقف سیستم MedTrack را باز می‌کند تا وضعیت نوبت را تأیید کنی؛ گزینه تعویق پنج‌دقیقه‌ای مستقیماً آلارم بومی را تکرار می‌کند.</small></div>
      {nativeAvailable && <div className="settings-row"><div><strong>آلارم بومی iPhone</strong><small>{nativeEnabled ? 'آلارم‌های بومی فعال‌اند؛ برنامه‌ریزی تا ۳۰ روز آینده انجام می‌شود' : nativeAuthorized ? 'مجوز سیستم فعال است؛ زمان‌بندی خاموش است' : 'برای آلارم تمام‌صفحه، مجوز سیستم لازم است'}</small></div>{nativeEnabled ? <button className="secondary-button" onClick={disableNativeAlarms} disabled={busy || loading}>لغو آلارم‌های بومی</button> : <button className="primary-button" onClick={enableNativeAlarms} disabled={busy || loading}>{nativeAuthorized ? 'فعال‌کردن آلارم بومی' : 'دادن مجوز و فعال‌سازی'}</button>}</div>}
      {!nativeAvailable && <p className="settings-note">آلارم بومی فقط پس از نصب نسخه iOS برنامه در دسترس خواهد بود؛ وب‌سایت نمی‌تواند مستقیماً آلارم Clock گوشی را ثبت کند.</p>}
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
      <small className="settings-footnote">اعلان وب و آلارم بومی دو مجوز مستقل دارند. فعال‌کردن یکی، دیگری را فعال نمی‌کند.</small>
    </section>
  );
}

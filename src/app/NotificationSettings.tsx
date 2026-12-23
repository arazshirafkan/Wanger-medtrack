import { useEffect, useState } from 'react';
import {
  enablePushNotifications,
  getReminderPreferences,
  getPushPermissionState,
  hasCurrentDevicePushSubscription,
  isPushSupported,
  removeCurrentDevicePushSubscription,
  updateQuietHours,
} from '../data/notifications';
import { areNativeAlarmsEnabled, disableNativeDoseAlarms, enableNativeDoseAlarms, getNativeAlarmAuthorization, isNativeAlarmAvailable, requestNativeAlarmAuthorization } from '../data/native-alarms';

export default function NotificationSettings({ userId }: { userId: string }) {
  const [devicePushEnabled, setDevicePushEnabled] = useState(false);
  const [pushPermission, setPushPermission] = useState(getPushPermissionState());
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [nativeAuthorized, setNativeAuthorized] = useState(false);
  const [nativeEnabled, setNativeEnabled] = useState(areNativeAlarmsEnabled());

  useEffect(() => {
    let active = true;
    setNativeAvailable(isNativeAlarmAvailable());
    setNativeEnabled(areNativeAlarmsEnabled());
    const syncNativeEnabled = () => setNativeEnabled(areNativeAlarmsEnabled());
    window.addEventListener('medtrack-native-alarm-permission-changed', syncNativeEnabled);
    void getNativeAlarmAuthorization().then((status) => {
      if (active) setNativeAuthorized(status === 'authorized');
    });
    void Promise.all([
      getReminderPreferences(userId),
      hasCurrentDevicePushSubscription(userId),
    ]).then(([preferences, hasSubscription]) => {
      if (!active) return;
      setRemindersEnabled(preferences.enabled);
      setQuietStart(preferences.quietHoursStart);
      setQuietEnd(preferences.quietHoursEnd);
      setDevicePushEnabled(hasSubscription);
      setPushPermission(getPushPermissionState());
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'تنظیمات اعلان بارگذاری نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });

    const refreshNativeState = () => {
      setNativeEnabled(areNativeAlarmsEnabled());
      void getNativeAlarmAuthorization().then((status) => {
        if (active) setNativeAuthorized(status === 'authorized');
      });
    };
    const refreshPushState = () => {
      setPushPermission(getPushPermissionState());
      void hasCurrentDevicePushSubscription(userId).then((hasSubscription) => {
        if (active) setDevicePushEnabled(hasSubscription);
      }).catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : 'وضعیت اعلان این دستگاه بررسی نشد.');
      });
    };
    window.addEventListener('medtrack-native-alarm-permission-changed', refreshNativeState);
    window.addEventListener('medtrack-webpush-subscription-changed', refreshPushState);
    window.addEventListener('focus', refreshNativeState);
    window.addEventListener('focus', refreshPushState);
    document.addEventListener('visibilitychange', refreshNativeState);
    document.addEventListener('visibilitychange', refreshPushState);
    return () => {
      active = false;
      window.removeEventListener('medtrack-native-alarm-permission-changed', refreshNativeState);
      window.removeEventListener('medtrack-webpush-subscription-changed', refreshPushState);
      window.removeEventListener('focus', refreshNativeState);
      window.removeEventListener('focus', refreshPushState);
      document.removeEventListener('visibilitychange', refreshNativeState);
      document.removeEventListener('visibilitychange', refreshPushState);
    };
  }, [userId]);

  async function toggleNotifications() {
    setBusy(true);
    setMessage('');
    try {
      if (devicePushEnabled) {
        await removeCurrentDevicePushSubscription(userId);
        setDevicePushEnabled(false);
        setMessage('اعلان وب فقط روی این دستگاه غیرفعال شد؛ دستگاه‌های دیگر تغییری نکردند.');
      } else {
        if (pushPermission === 'denied') {
          throw new Error('مجوز اعلان در تنظیمات مرورگر مسدود شده است. از تنظیمات سایت، Notifications را روی Allow قرار بده و صفحه را دوباره باز کن.');
        }
        if (nativeAvailable && nativeEnabled) {
          await disableNativeDoseAlarms();
          setNativeEnabled(false);
        }
        await enablePushNotifications(userId);
        setDevicePushEnabled(true);
        setRemindersEnabled(true);
        setPushPermission(getPushPermissionState());
        setMessage('اشتراک اعلان وب این دستگاه فعال شد؛ آلارم بومی همین برنامه برای جلوگیری از اعلان تکراری خاموش شد.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تغییر تنظیمات اعلان انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function enableNativeAlarms() {
    setBusy(true);
    setMessage('');
    try {
      const granted = await requestNativeAlarmAuthorization();
      if (granted) enableNativeDoseAlarms();
      setNativeAuthorized(granted);
      setNativeEnabled(granted);
      setMessage(granted
        ? 'مجوز آلارم بومی فعال شد؛ برنامه ابتدا نوبت‌ها را زمان‌بندی می‌کند و فقط پس از موفقیت، اشتراک Web Push همین محیط برنامه را حذف می‌کند. اگر PWA را جداگانه در Safari نصب کرده‌ای، اعلان‌های آن اشتراک مستقلی دارند و باید جداگانه خاموش شوند.'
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
      setMessage('آلارم‌های بومی این دستگاه لغو شدند. برای دریافت دوباره اعلان روی همین دستگاه، اعلان وب را جداگانه فعال کن.');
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
      await updateQuietHours(userId, remindersEnabled, quietStart, quietEnd);
      setMessage('ساعات سکوت ذخیره شد.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیره ساعات سکوت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  const permissionLabel = ({ unsupported: 'پشتیبانی نمی‌شود', insecure: 'نیازمند HTTPS', default: 'هنوز درخواست نشده', granted: 'مجاز', denied: 'مسدودشده' } as const)[pushPermission];

  return (
    <section className="panel full-panel notification-settings">
      <span className="eyebrow">کنترل اعلان‌ها</span>
      <h3>یادآوری و آلارم دارو</h3>
      <p className="muted">در نسخه وب از Web Push استفاده می‌شود. آلارم بومی به iOS 26.1 یا جدیدتر و مجوز AlarmKit نیاز دارد؛ در فهرست آلارم‌های Clock اپل نمایش داده نمی‌شود، اما توسط خود سیستم‌عامل اجرا می‌شود. برنامه را Hide یا با Face ID قفل نکن؛ iOS ممکن است آلارم برنامه‌های مخفی یا قفل‌شده را اجرا نکند. اگر مجوز AlarmKit را قبلاً رد کردی، آن را از Settings → Apps → Wanger MedTrack → Alarms فعال کن. نام دارو و جزئیات پزشکی روی صفحه قفل نمایش داده نمی‌شود.</p>
      <div className="reminder-settings-note"><strong>پاسخ به آلارم</strong><span>خوردم / الان می‌خورم · ۵ دقیقه دیگر</span><small>در نسخه وب، رفتار اعلان به مرورگر وابسته است. در iOS، دکمه توقف سیستم MedTrack را باز می‌کند تا وضعیت نوبت را تأیید کنی؛ گزینه تعویق پنج‌دقیقه‌ای مستقیماً آلارم بومی را تکرار می‌کند.</small></div>
      {nativeAvailable && <div className="settings-row"><div><strong>آلارم بومی iPhone</strong><small>{nativeEnabled && nativeAuthorized ? 'آلارم‌های بومی فعال‌اند؛ برنامه‌ریزی تا ۳۰ روز آینده انجام می‌شود' : nativeAuthorized ? 'مجوز سیستم فعال است؛ زمان‌بندی خاموش است' : 'برای آلارم تمام‌صفحه، مجوز سیستم لازم است'}</small></div>{nativeEnabled ? <button className="secondary-button" onClick={disableNativeAlarms} disabled={busy || loading}>لغو آلارم‌های بومی</button> : <button className="primary-button" onClick={enableNativeAlarms} disabled={busy || loading}>{nativeAuthorized ? 'فعال‌کردن آلارم بومی' : 'دادن مجوز و فعال‌سازی'}</button>}</div>}
      {!nativeAvailable && <p className="settings-note">آلارم بومی فقط پس از نصب نسخه iOS برنامه در دسترس خواهد بود؛ وب‌سایت نمی‌تواند مستقیماً آلارم Clock گوشی را ثبت کند. آلارم‌های AlarmKit توسط MedTrack مدیریت می‌شوند و در فهرست آلارم‌های اپ Clock اپل ظاهر نمی‌شوند. برنامه را Hide یا با Face ID قفل نکن؛ iOS ممکن است آلارم برنامه‌های مخفی یا قفل‌شده را اجرا نکند.</p>}
      {!isPushSupported() && <p className="settings-note" role="status">این مرورگر از Web Push پشتیبانی نمی‌کند یا در محیط امن اجرا نشده است.</p>}
      <div className="settings-row">
        <div><strong>اعلان وب روی این دستگاه</strong><small>مجوز مرورگر: {permissionLabel} · اشتراک سرور: {devicePushEnabled ? 'ثبت‌شده' : 'ثبت‌نشده'}</small></div>
        <button className={devicePushEnabled ? 'secondary-button' : 'primary-button'} onClick={toggleNotifications} disabled={busy || loading || !isPushSupported()}>
          {busy ? 'در حال ذخیره…' : devicePushEnabled ? 'غیرفعال‌کردن روی این دستگاه' : 'فعال‌کردن روی این دستگاه'}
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
      {pushPermission === 'denied' && <p className="settings-note" role="status">مرورگر قبلاً اعلان را مسدود کرده است. دکمه فعال‌سازی نمی‌تواند این تصمیم را دور بزند؛ مجوز را از تنظیمات سایت در مرورگر به Allow تغییر بده، سپس صفحه را تازه‌سازی کن.</p>}
      {pushPermission === 'default' && <p className="settings-note" role="status">با انتخاب فعال‌سازی، مرورگر درخواست مجوز نمایش اعلان می‌کند. تا وقتی مجوز را تأیید نکنی، اشتراک اعلان ساخته نمی‌شود.</p>}
      {message && <p className="settings-message" role="status">{message}</p>}
      <small className="settings-footnote">اعلان وب و آلارم بومی دو مجوز مستقل دارند. فعال‌کردن یکی، دیگری را فعال نمی‌کند.</small>
    </section>
  );
}

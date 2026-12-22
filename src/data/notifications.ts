import { supabase } from '../lib/supabase';

function decodeVapidKey(value: string): Uint8Array {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function enablePushNotifications(userId: string, quietStart: string | null = null, quietEnd: string | null = null): Promise<void> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('این مرورگر از اعلان وب پشتیبانی نمی‌کند.');
  }
  const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapidKey) throw new Error('کلید عمومی اعلان هنوز در تنظیمات انتشار قرار نگرفته است.');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('مجوز اعلان داده نشد.');

  const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidKey(vapidKey),
    });

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!p256dh || !auth) throw new Error('اطلاعات اشتراک اعلان کامل نیست.');

  const { error } = await client().from('push_subscriptions').upsert({
    user_id: userId,
    endpoint: subscription.endpoint,
    p256dh,
    auth_secret: auth,
    expires_at: subscription.expirationTime ? new Date(subscription.expirationTime).toISOString() : null,
  }, { onConflict: 'endpoint' });

  if (error) {
    await subscription.unsubscribe();
    throw error;
  }

  const preference = await client().rpc('set_reminder_preferences', {
    p_enabled: true,
    p_quiet_hours_start: quietStart,
    p_quiet_hours_end: quietEnd,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (preference.error) throw preference.error;
}

export async function disablePushNotifications(userId: string): Promise<void> {
  const preference = await client().rpc('set_reminder_preferences', {
    p_enabled: false,
    p_quiet_hours_start: null,
    p_quiet_hours_end: null,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (preference.error) throw preference.error;

  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration(`${import.meta.env.BASE_URL}sw.js`);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  const { error } = await client().from('push_subscriptions')
    .delete()
    .eq('user_id', userId)
    .eq('endpoint', subscription.endpoint);
  if (error) throw error;

  await subscription.unsubscribe();
}

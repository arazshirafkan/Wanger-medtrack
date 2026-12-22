import { supabase } from '../lib/supabase';

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

function applicationServerKey(value: string): Uint8Array {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export function isPushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'Notification' in window
    && 'serviceWorker' in navigator
    && 'PushManager' in window;
}

export interface ReminderPreferences {
  enabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export async function getReminderPreferences(userId: string): Promise<ReminderPreferences> {
  const { data, error } = await client()
    .from('reminder_preferences')
    .select('enabled, quiet_hours_start, quiet_hours_end')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return {
    enabled: Boolean(data?.enabled),
    quietHoursStart: data?.quiet_hours_start?.slice(0, 5) ?? '',
    quietHoursEnd: data?.quiet_hours_end?.slice(0, 5) ?? '',
  };
}

export async function updateQuietHours(
  userId: string,
  enabled: boolean,
  start: string,
  end: string,
): Promise<void> {
  const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
  if ((start && !timePattern.test(start)) || (end && !timePattern.test(end)) || Boolean(start) !== Boolean(end)) {
    throw new Error('برای ساعات سکوت باید هر دو زمان معتبر و با قالب ۲۴ ساعته وارد شوند.');
  }
  const { error } = await client().from('reminder_preferences').upsert({
    user_id: userId,
    enabled,
    quiet_hours_start: start || null,
    quiet_hours_end: end || null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function enablePushNotifications(userId: string): Promise<void> {
  if (!isPushSupported()) throw new Error('این مرورگر از اعلان‌های وب پشتیبانی نمی‌کند.');
  if (!window.isSecureContext) throw new Error('اعلان‌ها فقط در اتصال امن HTTPS فعال می‌شوند.');

  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new Error('کلید عمومی اعلان هنوز در تنظیمات انتشار قرار نگرفته است.');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('مجوز اعلان داده نشد.');

  const basePath = import.meta.env.BASE_URL;
  const registration = await navigator.serviceWorker.register(`${basePath}sw.js`, { scope: basePath });
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(publicKey),
    });

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!p256dh || !auth) throw new Error('اطلاعات اشتراک اعلان کامل نیست.');

  const db = client();
  const { error: subscriptionError } = await db.from('push_subscriptions').upsert({
    user_id: userId,
    endpoint: subscription.endpoint,
    p256dh,
    auth_secret: auth,
    expires_at: subscription.expirationTime ? new Date(subscription.expirationTime).toISOString() : null,
    last_seen_at: new Date().toISOString(),
  }, { onConflict: 'endpoint' });
  if (subscriptionError) throw subscriptionError;

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { error: preferenceError } = await db.from('reminder_preferences').upsert({
    user_id: userId,
    enabled: true,
    timezone,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (preferenceError) throw preferenceError;

  const { error: userPreferenceError } = await db.from('user_preferences').upsert({
    user_id: userId,
    reminder_enabled: true,
  }, { onConflict: 'user_id' });
  if (userPreferenceError) throw userPreferenceError;
}

export async function disablePushNotifications(userId: string): Promise<void> {
  if (isPushSupported()) {
    const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) await subscription.unsubscribe();

    if (subscription) {
      const { error } = await client().from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('endpoint', subscription.endpoint);
      if (error) throw error;
    }
  }

  const db = client();
  const { error } = await db.from('reminder_preferences').upsert({
    user_id: userId,
    enabled: false,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;

  const { error: userPreferenceError } = await db.from('user_preferences').upsert({
    user_id: userId,
    reminder_enabled: false,
  }, { onConflict: 'user_id' });
  if (userPreferenceError) throw userPreferenceError;
}

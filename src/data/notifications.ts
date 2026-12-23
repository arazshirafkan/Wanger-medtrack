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

function dispatchPushSubscriptionChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('medtrack-webpush-subscription-changed'));
  }
}

export function isPushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'Notification' in window
    && 'serviceWorker' in navigator
    && 'PushManager' in window;
}

export type PushPermissionState = 'unsupported' | 'insecure' | 'default' | 'granted' | 'denied';

export function getPushPermissionState(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported';
  if (!window.isSecureContext) return 'insecure';
  return Notification.permission;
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
  const { data: authData, error: authError } = await client().auth.getUser();
  if (authError || authData.user?.id !== userId) throw new Error('حساب کاربری برای تغییر تنظیمات اعلان معتبر نیست.');
  const { error } = await client().rpc('set_reminder_preferences', {
    p_enabled: enabled,
    p_quiet_hours_start: start || null,
    p_quiet_hours_end: end || null,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (error) throw error;
}

export async function enablePushNotifications(userId: string): Promise<void> {
  if (!isPushSupported()) throw new Error('این مرورگر از اعلان‌های وب پشتیبانی نمی‌کند.');
  if (!window.isSecureContext) throw new Error('اعلان‌ها فقط در اتصال امن HTTPS فعال می‌شوند.');

  const previous = await getReminderPreferences(userId);
  // Public VAPID key is safe to ship to the browser; keep an env override for key rotation.
  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY || 'BG8xWm5X0VV_aX0GBNpIgpj9XLk7zQa6GNdZ1o4cWYNbvaH0pwnsoM_x5RrULJSz0nEeqvRIutCSq49dhfzO9Ac';
  if (!publicKey) throw new Error('کلید عمومی اعلان هنوز در تنظیمات انتشار قرار نگرفته است.');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('مجوز اعلان داده نشد.');

  const basePath = import.meta.env.BASE_URL;
  const registration = await navigator.serviceWorker.register(`${basePath}sw.js`, { scope: basePath });
  await registration.update();
  const readyRegistration = await navigator.serviceWorker.ready;
  const subscription = await readyRegistration.pushManager.getSubscription()
    ?? await readyRegistration.pushManager.subscribe({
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

  const { error: preferenceError } = await db.rpc('set_reminder_preferences', {
    p_enabled: true,
    p_quiet_hours_start: previous.quietHoursStart || null,
    p_quiet_hours_end: previous.quietHoursEnd || null,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (preferenceError) throw preferenceError;
  dispatchPushSubscriptionChange();
}

export async function hasCurrentDevicePushSubscription(userId: string): Promise<boolean> {
  if (!isPushSupported()) return false;
  const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return false;
  const { data, error } = await client().from('push_subscriptions')
    .select('endpoint')
    .eq('user_id', userId)
    .eq('endpoint', subscription.endpoint)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function removeCurrentDevicePushSubscription(userId: string): Promise<void> {
  if (!isPushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  const { error } = await client().from('push_subscriptions')
    .delete()
    .eq('user_id', userId)
    .eq('endpoint', subscription.endpoint);
  if (error) throw error;
  // Remove server delivery for this device but retain the local subscription object.
  // This lets the app restore Web Push without prompting for permission if AlarmKit fails.
  dispatchPushSubscriptionChange();
}

export async function snoozeDoseReminder(occurrenceId: string): Promise<string> {
  const { data, error } = await client().rpc('snooze_reminder', {
    p_occurrence_id: occurrenceId,
  });
  if (error) throw error;
  return data as string;
}

export async function recordNativeAlarmTaken(
  occurrenceId: string,
  idempotencyKey: string,
): Promise<boolean> {
  const { error } = await client().rpc('record_native_alarm_taken', {
    p_occurrence_id: occurrenceId,
    p_idempotency_key: idempotencyKey,
  });
  if (error?.code === '23514' || error?.code === '42501') return false;
  if (error) throw error;
  return true;
}

export async function recordNativeAlarmSnooze(
  occurrenceId: string,
  idempotencyKey: string,
): Promise<string> {
  const { data, error } = await client().rpc('record_native_alarm_snooze', {
    p_occurrence_id: occurrenceId,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  return data as string;
}

export async function disablePushNotifications(userId: string): Promise<void> {
  const previous = await getReminderPreferences(userId);
  const { error: preferenceError } = await client().rpc('set_reminder_preferences', {
    p_enabled: false,
    p_quiet_hours_start: previous.quietHoursStart || null,
    p_quiet_hours_end: previous.quietHoursEnd || null,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  if (preferenceError) throw preferenceError;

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

  // The RPC has already disabled delivery and cancelled pending jobs atomically.
  dispatchPushSubscriptionChange();
}

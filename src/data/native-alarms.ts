export interface NativeDoseAlarm {
  occurrenceId: string;
  scheduledFor: string;
}

interface NativeAlarmPlugin {
  getAuthorizationStatus(): Promise<{ status: 'authorized' | 'denied' | 'notDetermined' | 'unsupported' }>;
  requestAuthorization(): Promise<{ status: 'authorized' | 'denied' | 'unsupported' }>;
  schedule(options: { occurrenceId: string; fireAt: string }): Promise<void>;
  cancel(options: { occurrenceId: string }): Promise<void>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { MedTrackAlarm?: NativeAlarmPlugin };
    };
  }
}

export function nativeAlarmPlugin(): NativeAlarmPlugin | null {
  if (typeof window === 'undefined' || !window.Capacitor?.isNativePlatform?.()) return null;
  return window.Capacitor.Plugins?.MedTrackAlarm ?? null;
}

export function isNativeAlarmAvailable(): boolean {
  return nativeAlarmPlugin() !== null;
}

export async function getNativeAlarmAuthorization(): Promise<'authorized' | 'denied' | 'notDetermined' | 'unsupported' | 'unavailable'> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) return 'unavailable';
  try {
    return (await plugin.getAuthorizationStatus()).status;
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeAlarmAuthorization(): Promise<boolean> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) throw new Error('آلارم بومی فقط در نسخه نصب‌شده MedTrack در دسترس است.');
  const result = await plugin.requestAuthorization();
  const enabled = result.status === 'authorized';
  if (enabled && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('medtrack-native-alarm-permission-changed'));
  }
  return enabled;
}

export async function syncNativeDoseAlarms(
  occurrences: readonly NativeDoseAlarm[],
  completedOccurrenceIds: ReadonlySet<string>,
): Promise<void> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) return;

  const now = Date.now();
  const horizon = now + 14 * 24 * 60 * 60 * 1000;
  const upcoming = occurrences.filter((item) => {
    const timestamp = Date.parse(item.scheduledFor);
    return !completedOccurrenceIds.has(item.occurrenceId)
      && Number.isFinite(timestamp)
      && timestamp > now
      && timestamp <= horizon;
  });

  await Promise.all(occurrences
    .filter((item) => completedOccurrenceIds.has(item.occurrenceId))
    .map((item) => plugin.cancel({ occurrenceId: item.occurrenceId })));

  await Promise.all(upcoming.map((item) => plugin.schedule({
    occurrenceId: item.occurrenceId,
    fireAt: new Date(item.scheduledFor).toISOString(),
  })));
}

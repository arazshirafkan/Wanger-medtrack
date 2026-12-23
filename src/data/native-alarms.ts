export interface NativeDoseAlarm {
  occurrenceId: string;
  scheduledFor: string;
}

interface NativeAlarmPlugin {
  getAuthorizationStatus(): Promise<{ status: 'authorized' | 'denied' | 'notDetermined' | 'unsupported' }>;
  requestAuthorization(): Promise<{ status: 'authorized' | 'denied' | 'unsupported' }>;
  schedule(options: { occurrenceId: string; fireAt: string }): Promise<void>;
  cancel(options: { occurrenceId: string }): Promise<void>;
  cancelAll(): Promise<void>;
  listScheduled(): Promise<{ occurrenceIds: string[] }>;
  setSession(options: { userId: string; accessToken: string; refreshToken: string; expiresAt: number; supabaseURL: string; publishableKey: string }): Promise<void>;
  clearSession(): Promise<void>;
  getSession(): Promise<{ session: { userId: string; accessToken: string; refreshToken: string; expiresAt: number } | null }>;
  getPendingActions(): Promise<{ actions: NativePendingAlarmAction[] }>;
  queuePendingAction(options: { occurrenceId: string; action: 'taken' | 'snooze' | 'prompt'; idempotencyKey: string }): Promise<void>;
  acknowledgePendingAction(options: { id: string }): Promise<void>;
  authenticate(options: { url: string }): Promise<{ url: string }>;
}

export interface NativePendingAlarmAction {
  id: string;
  occurrenceId: string;
  action: 'taken' | 'snooze' | 'prompt';
  idempotencyKey: string;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { MedTrackAlarm?: NativeAlarmPlugin };
    };
  }
}

let nativeAlarmOperationQueue: Promise<void> = Promise.resolve();

function serializeNativeAlarmOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = nativeAlarmOperationQueue.then(operation, operation);
  nativeAlarmOperationQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function nativeAlarmPlugin(): NativeAlarmPlugin | null {
  if (typeof window === 'undefined' || !window.Capacitor?.isNativePlatform?.()) return null;
  return window.Capacitor.Plugins?.MedTrackAlarm ?? null;
}

export async function scheduleNativeDoseAlarm(
  occurrenceId: string,
  fireAt: string,
): Promise<void> {
  return serializeNativeAlarmOperation(async () => {
    const plugin = nativeAlarmPlugin();
    if (!plugin) throw new Error('Native alarm scheduler is unavailable.');
    await plugin.schedule({ occurrenceId, fireAt: new Date(fireAt).toISOString() });
  });
}
export async function cancelNativeDoseAlarm(occurrenceId: string): Promise<void> {
  return serializeNativeAlarmOperation(async () => {
    const plugin = nativeAlarmPlugin();
    if (plugin) await plugin.cancel({ occurrenceId });
  });
}
export async function getScheduledNativeDoseAlarmIds(): Promise<string[]> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) return [];
  return (await plugin.listScheduled()).occurrenceIds;
}

export async function getPendingNativeAlarmActions(): Promise<NativePendingAlarmAction[]> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) return [];
  return (await plugin.getPendingActions()).actions;
}

export async function queueNativeAlarmAction(action: {
  occurrenceId: string;
  action: 'taken' | 'snooze' | 'prompt';
  idempotencyKey: string;
}): Promise<void> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) throw new Error('Native alarm queue is unavailable.');
  await plugin.queuePendingAction(action);
}

export async function acknowledgeNativeAlarmAction(id: string): Promise<void> {
  const plugin = nativeAlarmPlugin();
  if (plugin) await plugin.acknowledgePendingAction({ id });
}

export async function syncNativeAlarmSession(session: {
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  supabaseURL: string;
  publishableKey: string;
} | null): Promise<void> {
  return serializeNativeAlarmOperation(async () => {
    const plugin = nativeAlarmPlugin();
    if (!plugin) return;
    if (!session) {
      await plugin.clearSession();
      return;
    }
    await plugin.setSession(session);
  });
}

export function areNativeAlarmsEnabled(): boolean {
  return typeof localStorage !== 'undefined' && localStorage.getItem('medtrack.nativeAlarms.enabled') === 'true';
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

export function enableNativeDoseAlarms(): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem('medtrack.nativeAlarms.enabled', 'true');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('medtrack-native-alarm-permission-changed'));
}

export async function requestNativeAlarmAuthorization(): Promise<boolean> {
  const plugin = nativeAlarmPlugin();
  if (!plugin) throw new Error('آلارم بومی فقط در نسخه نصب‌شده MedTrack در دسترس است.');
  const result = await plugin.requestAuthorization();
  const enabled = result.status === 'authorized';
  return enabled;
}

export async function disableNativeDoseAlarms(): Promise<void> {
  return serializeNativeAlarmOperation(async () => {
    const plugin = nativeAlarmPlugin();
    try {
      if (plugin) await plugin.cancelAll();
    } finally {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('medtrack.nativeAlarms.enabled');
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('medtrack-native-alarm-permission-changed'));
    }
  });
}
export function selectUpcomingNativeDoseAlarms(
  occurrences: readonly NativeDoseAlarm[],
  completedOccurrenceIds: ReadonlySet<string>,
  now = Date.now(),
  horizonMs = 30 * 24 * 60 * 60 * 1000,
): NativeDoseAlarm[] {
  const horizon = now + horizonMs;
  return occurrences.filter((item) => {
    const timestamp = Date.parse(item.scheduledFor);
    return !completedOccurrenceIds.has(item.occurrenceId)
      && Number.isFinite(timestamp)
      && timestamp > now
      && timestamp <= horizon;
  });
}

export async function syncNativeDoseAlarms(
  occurrences: readonly NativeDoseAlarm[],
  completedOccurrenceIds: ReadonlySet<string>,
  retainedOccurrenceIds: ReadonlySet<string> = new Set(occurrences.map((item) => item.occurrenceId)),
): Promise<void> {
  return serializeNativeAlarmOperation(async () => {
    const plugin = nativeAlarmPlugin();
    if (!plugin || !areNativeAlarmsEnabled()) return;

    const upcoming = selectUpcomingNativeDoseAlarms(occurrences, completedOccurrenceIds);
    const desiredIds = new Set([
      ...occurrences.filter((item) => !completedOccurrenceIds.has(item.occurrenceId)).map((item) => item.occurrenceId),
      ...retainedOccurrenceIds,
    ]);
    const scheduledIds = (await plugin.listScheduled()).occurrenceIds;

    await Promise.all(scheduledIds
      .filter((id) => !desiredIds.has(id) || completedOccurrenceIds.has(id))
      .map((occurrenceId) => plugin.cancel({ occurrenceId })));

    // Schedule earliest doses first. If iOS reaches its device-defined
    // alarm limit, already accepted alarms remain intact and the nearest doses
    // have priority over distant occurrences.
    const orderedUpcoming = [...upcoming].sort(
      (left, right) => Date.parse(left.scheduledFor) - Date.parse(right.scheduledFor),
    );
    for (const item of orderedUpcoming) {
      await plugin.schedule({
        occurrenceId: item.occurrenceId,
        fireAt: new Date(item.scheduledFor).toISOString(),
      });
    }
  });
}
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { getDoseStatus, type DoseEventStatus, type DoseEvent, type DoseStatus } from '../domain/dose';
import { getCalendarDateKey } from '../domain/calendar';
import { parseDailyTimes } from '../domain/schedule';
import { getUpcomingOccurrences } from '../domain/occurrences';
import { useAuth } from '../auth/AuthProvider';
import AuthScreen from '../auth/AuthScreen';
import { archiveMedication, loadNativeAlarmState, loadWorkspace, reviseMedicationSchedule, saveAppointment, saveDoseEvent, saveMeasurement, saveMedication, updateAppointment, deleteAppointment, updateMeasurement, deleteMeasurement, updateMedication, type WorkspaceDoseOccurrence } from '../data/workspace';
import { enablePushNotifications, isPushSupported, recordNativeAlarmSnooze, recordNativeAlarmTaken, removeCurrentDevicePushSubscription, snoozeDoseReminder } from '../data/notifications';
import { acknowledgeNativeAlarmAction, areNativeAlarmsEnabled, cancelNativeDoseAlarm, disableNativeDoseAlarms, enableNativeDoseAlarms, getNativeAlarmAuthorization, getPendingNativeAlarmActions, getScheduledNativeDoseAlarmIds, isNativeAlarmAvailable, queueNativeAlarmAction, scheduleNativeDoseAlarm, syncNativeDoseAlarms } from '../data/native-alarms';

type Section = 'overview' | 'medications' | 'dose-log' | 'appointments' | 'measurements' | 'documents' | 'shared' | 'reports' | 'assistant' | 'settings';

interface Medication {
  id: string;
  name: string;
  strength: string;
  instructions: string;
  schedule: string;
}

interface Appointment {
  id: string;
  title: string;
  clinician: string;
  startsAt: string;
}

interface Measurement {
  id: string;
  kind: string;
  value: string;
  unit: string;
  measuredAt: string;
}

const navigation: { id: Section; label: string; icon: string }[] = [
  { id: 'overview', label: 'نمای کلی', icon: '⌂' },
  { id: 'settings', label: 'تنظیمات', icon: '⚙' },
  { id: 'medications', label: 'داروها', icon: '+' },
  { id: 'dose-log', label: 'سوابق مصرف', icon: '✓' },
  { id: 'appointments', label: 'قرارها', icon: '▦' },
  { id: 'measurements', label: 'اندازه‌گیری‌ها', icon: '⌁' },
  { id: 'documents', label: 'سوابق سلامت', icon: '▤' },
  { id: 'shared', label: 'اشتراک با من', icon: '♧' },
  { id: 'reports', label: 'گزارش‌ها', icon: '▥' },
  { id: 'assistant', label: 'دستیار هوشمند', icon: '✳' },
];

const NotificationSettings = lazy(() => import('./NotificationSettings'));
const HealthRecordsPanel = lazy(() => import('./HealthRecordsPanel'));
const DoseHistoryPanel = lazy(() => import('./DoseHistoryPanel'));
const AiConsentSettings = lazy(() => import('./AiConsentSettings'));
const AiAssistantPanel = lazy(() => import('./AiAssistantPanel'));
const ReportsPanel = lazy(() => import('./ReportsPanel'));
const CaregiverSharingPanel = lazy(() => import('./CaregiverSharingPanel'));
const PrivacyControlsPanel = lazy(() => import('./PrivacyControlsPanel'));
const SharedWithMePanel = lazy(() => import('./SharedWithMePanel'));

function isTerminalNativeAlarmActionError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  return ['23514', '42501'].includes(String(error.code));
}

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function App() {
  const { configured, loading, user, signOut } = useAuth();
  const [section, setSection] = useState<Section>('overview');
  const [clockNow, setClockNow] = useState(() => new Date());
  const [medications, setMedications] = useState<Medication[]>([]);
  const [events, setEvents] = useState<DoseEvent[]>([]);
  const [pendingOccurrenceIds, setPendingOccurrenceIds] = useState<string[]>([]);
  const doseIdempotencyKeys = useRef(new Map<string, string>());
  const [doseOccurrences, setDoseOccurrences] = useState<WorkspaceDoseOccurrence[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceLoadedUserId, setWorkspaceLoadedUserId] = useState<string | null>(null);
  const [dataError, setDataErrorState] = useState('');
  const [dataMessageTone, setDataMessageTone] = useState<'error' | 'success' | 'info'>('error');

  const setDataError = useCallback((message: string) => {
    setDataErrorState(message);
    setDataMessageTone('error');
  }, []);

  const setDataNotice = useCallback((message: string, tone: 'success' | 'info' = 'info') => {
    setDataErrorState(message);
    setDataMessageTone(tone);
  }, []);
  const [signingOut, setSigningOut] = useState(false);
  const [reminderPromptQueue, setReminderPromptQueue] = useState<string[]>([]);
  const reminderPromptId = reminderPromptQueue[0] ?? null;

  function enqueueReminderPrompt(occurrenceId: string) {
    setReminderPromptQueue((current) => current.includes(occurrenceId) ? current : [...current, occurrenceId]);
  }

  function dismissReminderPrompt(occurrenceId: string) {
    setReminderPromptQueue((current) => current[0] === occurrenceId
      ? current.slice(1)
      : current.filter((id) => id !== occurrenceId));
  }
  const [savingReminderAction, setSavingReminderAction] = useState(false);
  const [nativeAlarmPermissionRevision, setNativeAlarmPermissionRevision] = useState(0);
  const handledNotificationActions = useRef(new Set<string>());
  const handledNativeAlarmActions = useRef(new Set<string>());
  const [showMedicationForm, setShowMedicationForm] = useState(false);
  const [editingMedicationId, setEditingMedicationId] = useState<string | null>(null);
  const [medicationEditDraft, setMedicationEditDraft] = useState({ name: '', strength: '', instructions: '', schedule: '' });
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const [editingMeasurementId, setEditingMeasurementId] = useState<string | null>(null);
  const [medicationDraft, setMedicationDraft] = useState({ name: '', strength: '', instructions: '', schedule: '' });
  const [appointmentDraft, setAppointmentDraft] = useState({ title: '', clinician: '', startsAt: '' });
  const [measurementDraft, setMeasurementDraft] = useState({ kind: '', value: '', unit: '' });

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!configured || !user) {
      setWorkspaceLoadedUserId(null);
      return;
    }
    let active = true;
    setWorkspaceLoadedUserId(null);
    setWorkspaceLoading(true);
    setDataError('');
    void loadWorkspace(user.id).then((workspace) => {
      if (!active) return;
      setMedications(workspace.medications);
      setAppointments(workspace.appointments);
      setMeasurements(workspace.measurements);
      setDoseOccurrences(workspace.doseOccurrences);
      setEvents(workspace.doseEvents);
      setWorkspaceLoadedUserId(user.id);
    }).catch((error: unknown) => {
      if (active) setDataError(error instanceof Error ? error.message : 'بارگذاری اطلاعات با خطا روبه‌رو شد.');
    }).finally(() => {
      if (active) setWorkspaceLoading(false);
    });
    return () => { active = false; };
  }, [configured, user, setDataError, setDataNotice]);

  useEffect(() => {
    if (!configured || !user || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const occurrenceId = url.searchParams.get('occurrence_id');
    const action = url.searchParams.get('medtrack_action');
    const actionId = url.searchParams.get('action_id');
    if (!occurrenceId) return;

    if (!action) {
      if (url.searchParams.get('medtrack_prompt') === '1') enqueueReminderPrompt(occurrenceId);
      return;
    }
    if (!actionId || handledNotificationActions.current.has(actionId)) return;
    if (!['taken', 'snooze'].includes(action)) return;

    handledNotificationActions.current.add(actionId);
    void (async () => {
      try {
        if (action === 'snooze') {
          const scheduledFor = await snoozeDoseReminder(occurrenceId);
          setDataNotice(`یادآور برای ${formatDate(scheduledFor)} دوباره ارسال می‌شود.`, 'success');
        } else {
          await saveDoseEvent(
            occurrenceId,
            'taken',
            actionId,
            'notification_action:taken',
          );
          setDataNotice('وضعیت این نوبت در سوابق مصرف ثبت شد.', 'success');
        }

        const workspace = await loadWorkspace(user.id);
        setMedications(workspace.medications);
        setAppointments(workspace.appointments);
        setMeasurements(workspace.measurements);
        setDoseOccurrences(workspace.doseOccurrences);
        setEvents(workspace.doseEvents);
        dismissReminderPrompt(occurrenceId);
        url.searchParams.delete('medtrack_action');
        url.searchParams.delete('occurrence_id');
        url.searchParams.delete('action_id');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch (error) {
        handledNotificationActions.current.delete(actionId);
        setDataError(error instanceof Error ? error.message : 'ثبت پاسخ آلارم انجام نشد. صفحه را دوباره باز کن و تلاش کن.');
      }
    })();
  }, [configured, user, setDataError, setDataNotice]);


  useEffect(() => {
    const onNativePermissionChange = () => setNativeAlarmPermissionRevision((value) => value + 1);
    window.addEventListener('medtrack-native-alarm-permission-changed', onNativePermissionChange);
    window.addEventListener('online', onNativePermissionChange);
    window.addEventListener('focus', onNativePermissionChange);
    return () => {
      window.removeEventListener('medtrack-native-alarm-permission-changed', onNativePermissionChange);
      window.removeEventListener('online', onNativePermissionChange);
      window.removeEventListener('focus', onNativePermissionChange);
    };
  }, []);

  useEffect(() => {
    if (!configured || !user || workspaceLoadedUserId !== user.id) return;
    let active = true;
    void getNativeAlarmAuthorization().then(async (status) => {
      if (!active) return;
      if (status !== 'authorized') {
        if (areNativeAlarmsEnabled()) {
          let nativeAlarmsCancelled = false;
          try {
            await disableNativeDoseAlarms();
            nativeAlarmsCancelled = true;
          } catch (cancelError) {
            console.error('Could not cancel alarms after AlarmKit permission was revoked.', cancelError);
          }
          if (!nativeAlarmsCancelled) {
            setDataError('مجوز آلارم بومی لغو شده، اما لغو همه آلارم‌های ثبت‌شده تأیید نشد؛ برای جلوگیری از اعلان تکراری، یادآوری وب را خودکار فعال نکردم.');
          } else if (isPushSupported()) {
            try {
              await enablePushNotifications(user.id);
              setDataNotice('مجوز آلارم بومی در دسترس نیست؛ یادآوری وب برای این دستگاه فعال شد.', 'success');
            } catch (fallbackError) {
              setDataError(fallbackError instanceof Error
                ? `مجوز آلارم بومی غیرفعال است و بازگرداندن یادآوری وب ناموفق بود: ${fallbackError.message}`
                : 'مجوز آلارم بومی غیرفعال است و بازگرداندن یادآوری وب ناموفق بود.');
            }
          } else {
            setDataError('مجوز آلارم بومی غیرفعال است و Web Push در این محیط پشتیبانی نمی‌شود؛ مجوز AlarmKit را دوباره فعال کن یا از PWA نصب‌شده در Safari استفاده کن.');
          }
        }
        return;
      }
      if (!areNativeAlarmsEnabled()) return;
      const scheduledIds = await getScheduledNativeDoseAlarmIds();
      const nativeState = await loadNativeAlarmState([
        ...scheduledIds,
        ...doseOccurrences.map((occurrence) => occurrence.id),
      ]);
      if (!active) return;
      const activeIds = new Set(nativeState.activeOccurrenceIds);
      const completed = new Set([
        ...nativeState.completedOccurrenceIds,
        ...doseOccurrences
          .filter((occurrence) => getDoseStatus(events.filter((event) => event.occurrenceId === occurrence.id)) !== 'not_recorded')
          .map((occurrence) => occurrence.id),
      ]);
      try {
        await syncNativeDoseAlarms(
          doseOccurrences
            .filter((occurrence) => activeIds.has(occurrence.id))
            .map((occurrence) => ({
              occurrenceId: occurrence.id,
              scheduledFor: occurrence.scheduledFor,
            })),
          completed,
          new Set(nativeState.activeOccurrenceIds.filter((id) => scheduledIds.includes(id))),
        );
        await removeCurrentDevicePushSubscription(user.id);
      } catch (alarmError) {
        console.error('Native AlarmKit scheduling or push-channel handoff failed.', alarmError);
        let nativeAlarmsCancelled = false;
        try {
          await disableNativeDoseAlarms();
          nativeAlarmsCancelled = true;
        } catch (cancelError) {
          console.error('Could not cancel all native alarms after a failed channel handoff.', cancelError);
        }

        if (!nativeAlarmsCancelled) {
          setDataError('زمان‌بندی آلارم بومی ناموفق بود و لغو همه آلارم‌های ثبت‌شده هم تأیید نشد؛ برای جلوگیری از اعلان تکراری، مسیر وب را خودکار فعال نکردم. وضعیت آلارم‌های دستگاه را بررسی کن.');
        } else if (isPushSupported() && Notification.permission === 'granted') {
          try {
            await enablePushNotifications(user.id);
            setDataError(alarmError instanceof Error
              ? `آلارم بومی فعال نشد؛ آلارم‌های ناقص لغو شدند و یادآوری وب بازگردانده شد. جزئیات: ${alarmError.message}`
              : 'آلارم بومی فعال نشد؛ آلارم‌های ناقص لغو شدند و یادآوری وب بازگردانده شد.');
          } catch (fallbackError) {
            setDataError(fallbackError instanceof Error
              ? `آلارم‌های بومی لغو شدند، اما بازگرداندن یادآوری وب ناموفق بود: ${fallbackError.message}`
              : 'آلارم‌های بومی لغو شدند، اما بازگرداندن یادآوری وب ناموفق بود.');
          }
        } else {
          setDataError('زمان‌بندی آلارم بومی کامل نشد؛ آلارم‌های ناقص لغو شدند. برای یادآوری وب باید اعلان مرورگر را جداگانه فعال کنی.');
        }
      }
    }).catch((error: unknown) => {
      console.error('Native medication alarm synchronization failed.', error);
    });
    return () => { active = false; };
  }, [configured, user, workspaceLoadedUserId, doseOccurrences, events, nativeAlarmPermissionRevision, setDataError, setDataNotice]);

  useEffect(() => {
    if (reminderPromptQueue.length === 0 || workspaceLoading) return;
    const activeOccurrenceIds = new Set(doseOccurrences.map((occurrence) => occurrence.id));
    const completedIds = new Set(doseOccurrences
      .filter((occurrence) => getDoseStatus(events.filter((event) => event.occurrenceId === occurrence.id)) !== 'not_recorded')
      .map((occurrence) => occurrence.id));
    const staleIds = reminderPromptQueue.filter((id) => !activeOccurrenceIds.has(id) || completedIds.has(id));
    if (staleIds.length > 0) {
      void Promise.all(staleIds.map((id) => cancelNativeDoseAlarm(id).catch(() => undefined)));
      setReminderPromptQueue((current) => current.filter((id) => activeOccurrenceIds.has(id) && !completedIds.has(id)));
    }
  }, [reminderPromptQueue.length, workspaceLoading, doseOccurrences, events]);

  useEffect(() => {
    if (!configured || !user || workspaceLoadedUserId !== user.id) return;
    let active = true;
    const processPendingActions = async () => {
      const actions = await getPendingNativeAlarmActions();
      const completedInBatch = new Set<string>();
      let changed = false;
      for (const action of actions) {
        if (!active || handledNativeAlarmActions.current.has(action.id)) continue;
        handledNativeAlarmActions.current.add(action.id);
        try {
          if (action.action === 'prompt') {
            const occurrenceIsActive = doseOccurrences.some((occurrence) => occurrence.id === action.occurrenceId);
            const alreadyCompleted = !occurrenceIsActive
              || completedInBatch.has(action.occurrenceId)
              || getDoseStatus(events.filter((event) => event.occurrenceId === action.occurrenceId)) !== 'not_recorded';
            if (!alreadyCompleted) enqueueReminderPrompt(action.occurrenceId);
            else await cancelNativeDoseAlarm(action.occurrenceId).catch(() => undefined);
          } else if (action.action === 'taken') {
            try {
              const recorded = await recordNativeAlarmTaken(action.occurrenceId, action.idempotencyKey);
              if (!recorded) {
                setDataNotice('این نوبت قبلاً وضعیت دارد؛ پاسخ تکراری آلارم نادیده گرفته شد.');
              }
              completedInBatch.add(action.occurrenceId);
              changed = true;
            } catch (error) {
              if (!isTerminalNativeAlarmActionError(error)) throw error;
              completedInBatch.add(action.occurrenceId);
              await cancelNativeDoseAlarm(action.occurrenceId).catch(() => undefined);
              setDataNotice('این نوبت دیگر فعال نیست؛ پاسخ قدیمی آلارم ثبت نشد.');
              changed = true;
            }
          } else {
            try {
              await recordNativeAlarmSnooze(action.occurrenceId, action.idempotencyKey);
              changed = true;
            } catch (error) {
              if (!isTerminalNativeAlarmActionError(error)) throw error;
              await cancelNativeDoseAlarm(action.occurrenceId).catch(() => undefined);
              setDataNotice('این نوبت دیگر فعال نیست یا قبلاً وضعیت گرفته؛ تعویق قدیمی آلارم حذف شد.');
              changed = true;
            }
          }
          await acknowledgeNativeAlarmAction(action.id);
          handledNativeAlarmActions.current.delete(action.id);
        } catch (error) {
          handledNativeAlarmActions.current.delete(action.id);
          setDataError(error instanceof Error
            ? `همگام‌سازی پاسخ آلارم بومی انجام نشد: ${error.message}`
            : 'همگام‌سازی پاسخ آلارم بومی انجام نشد.');
        }
      }
      if (active && changed) {
        const workspace = await loadWorkspace(user.id);
        if (!active) return;
        setMedications(workspace.medications);
        setAppointments(workspace.appointments);
        setMeasurements(workspace.measurements);
        setDoseOccurrences(workspace.doseOccurrences);
        setEvents(workspace.doseEvents);
      }
    };
    const onResume = () => { void processPendingActions(); };
    void processPendingActions();
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onResume);
    return () => {
      active = false;
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onResume);
    };
  }, [configured, user, workspaceLoadedUserId, doseOccurrences, events, reminderPromptQueue, setDataError, setDataNotice]);

  const todayOccurrences = useMemo(() => doseOccurrences
    .filter((occurrence) => getCalendarDateKey(occurrence.scheduledFor, occurrence.timezone) === getCalendarDateKey(clockNow.toISOString(), occurrence.timezone))
    .sort((left, right) => Date.parse(left.scheduledFor) - Date.parse(right.scheduledFor)), [doseOccurrences, clockNow]);
  const upcomingAppointments = useMemo(() => appointments
    .filter((item) => Date.parse(item.startsAt) >= clockNow.getTime())
    .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))
    .slice(0, 3), [appointments, clockNow]);

  const todayDoseSummary = useMemo(() => {
    const now = clockNow.getTime();
    const statuses = todayOccurrences.map((occurrence) => ({
      occurrence,
      status: getDoseStatus(events.filter((event) => event.occurrenceId === occurrence.id)),
    }));
    return {
      total: statuses.length,
      recorded: statuses.filter(({ status }) => status !== 'not_recorded').length,
      overdue: statuses.filter(({ occurrence, status }) => status === 'not_recorded' && Date.parse(occurrence.scheduledFor) < now).length,
      next: statuses.filter(({ occurrence, status }) => status === 'not_recorded' && Date.parse(occurrence.scheduledFor) >= now).length,
    };
  }, [todayOccurrences, events, clockNow]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setDataError('');
    const nativeAlarmsWereEnabled = areNativeAlarmsEnabled();
    try {
      await disableNativeDoseAlarms();
    } catch (alarmError) {
      setDataError(alarmError instanceof Error
        ? `لغو آلارم‌های بومی تأیید نشد؛ برای جلوگیری از باقی‌ماندن آلارم فعال، از حساب خارج نشدم: ${alarmError.message}`
        : 'لغو آلارم‌های بومی تأیید نشد؛ از حساب خارج نشدم.');
      setSigningOut(false);
      return;
    }
    const error = await signOut();
    if (error) {
      if (nativeAlarmsWereEnabled) enableNativeDoseAlarms();
      setDataError(`خروج انجام نشد: ${error}`);
      setSigningOut(false);
      return;
    }
  }

  async function addMedication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!medicationDraft.name.trim()) return;
    setDataError('');
    try {
      parseDailyTimes(medicationDraft.schedule);
      if (configured && user) {
        await saveMedication(user.id, medicationDraft);
        await refreshWorkspace();
      } else {
        const record = { ...medicationDraft, id: createId() };
        setMedications((current) => [...current, record]);
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت دارو انجام نشد.');
      return;
    }
    setMedicationDraft({ name: '', strength: '', instructions: '', schedule: '' });
    setShowMedicationForm(false);
  }

  async function saveMedicationEdits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMedicationId || !medicationEditDraft.name.trim()) return;
    setDataError('');
    try {
      parseDailyTimes(medicationEditDraft.schedule);
      if (configured && user) {
        await updateMedication(user.id, editingMedicationId, {
          name: medicationEditDraft.name,
          strength: medicationEditDraft.strength,
          instructions: medicationEditDraft.instructions,
        });
        await reviseMedicationSchedule(editingMedicationId, medicationEditDraft.schedule);
        await refreshWorkspace();
      } else {
        setMedications((current) => current.map((item) => item.id === editingMedicationId
          ? { ...item, ...medicationEditDraft }
          : item));
      }
      setEditingMedicationId(null);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ویرایش اطلاعات دارو انجام نشد.');
    }
  }

  function beginMedicationEdit(medication: Medication) {
    setEditingMedicationId(medication.id);
    setMedicationEditDraft({
      name: medication.name,
      strength: medication.strength,
      instructions: medication.instructions,
      schedule: medication.schedule,
    });
    setShowMedicationForm(false);
  }

  async function archiveMedicationEntry(medicationId: string) {
    setDataError('');
    try {
      if (configured && user) {
        await archiveMedication(user.id, medicationId);
        await refreshWorkspace();
      } else {
        setMedications((current) => current.filter((medication) => medication.id !== medicationId));
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'بایگانی دارو انجام نشد.');
    }
  }

  async function refreshWorkspace() {
    if (!configured || !user) return;
    const workspace = await loadWorkspace(user.id);
    setMedications(workspace.medications);
    setAppointments(workspace.appointments);
    setMeasurements(workspace.measurements);
    setDoseOccurrences(workspace.doseOccurrences);
    setEvents(workspace.doseEvents);
  }

  async function recordDose(occurrenceId: string, status: DoseEventStatus, note: string | null = null): Promise<boolean> {
    if (pendingOccurrenceIds.includes(occurrenceId)) return false;
    setPendingOccurrenceIds((current) => [...current, occurrenceId]);
    setDataError('');
    const reportedAt = new Date().toISOString();
    const requestIdentity = `${occurrenceId}:${status}:${note ?? ''}`;
    const idempotencyKey = doseIdempotencyKeys.current.get(requestIdentity) ?? createId();
    doseIdempotencyKeys.current.set(requestIdentity, idempotencyKey);
    try {
      const id = configured && user
        ? await saveDoseEvent(occurrenceId, status, idempotencyKey, note)
        : idempotencyKey;
      doseIdempotencyKeys.current.delete(requestIdentity);
      setEvents((current) => [...current, { id, occurrenceId, status, reportedAt }]);
      return true;
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت رویداد انجام نشد.');
      return false;
    } finally {
      setPendingOccurrenceIds((current) => current.filter((id) => id !== occurrenceId));
    }
  }

  function clearReminderPromptUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('medtrack_prompt');
    url.searchParams.delete('occurrence_id');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }

  async function handleReminderPromptChoice(action: 'taken' | 'snooze') {
    if (!reminderPromptId || savingReminderAction) return;
    if (!user) {
      setDataError('برای ثبت پاسخ آلارم باید وارد حساب شوی.');
      return;
    }
    const occurrenceId = reminderPromptId;
    setSavingReminderAction(true);
    setDataError('');
    try {
      if (isNativeAlarmAvailable() && areNativeAlarmsEnabled()) {
        const idempotencyKey = globalThis.crypto.randomUUID();
        if (action === 'snooze') {
          const fireAt = new Date(Date.now() + 5 * 60_000).toISOString();
          await cancelNativeDoseAlarm(occurrenceId);
          await scheduleNativeDoseAlarm(occurrenceId, fireAt);
          try {
            await recordNativeAlarmSnooze(occurrenceId, idempotencyKey);
            setDataNotice('آلارم این نوبت پنج دقیقه دیگر دوباره فعال می‌شود.', 'success');
          } catch (error) {
            if (isTerminalNativeAlarmActionError(error)) {
              await cancelNativeDoseAlarm(occurrenceId);
              setDataNotice('این نوبت دیگر فعال نیست یا قبلاً وضعیت گرفته؛ آلارم تکراری لغو شد.');
            } else {
              await queueNativeAlarmAction({ occurrenceId, action: 'snooze', idempotencyKey });
              setDataNotice('آلارم پنج‌دقیقه‌ای روی دستگاه تنظیم شد؛ ثبت سرور پس از اتصال دوباره انجام می‌شود.');
            }
          }
        } else {
          try {
            const recorded = await recordNativeAlarmTaken(occurrenceId, idempotencyKey);
            setDataNotice(recorded
              ? 'مصرف این نوبت در سوابق ثبت شد.'
              : 'این نوبت قبلاً وضعیت دارد؛ رویداد تکراری ثبت نشد.', recorded ? 'success' : 'info');
            const workspace = await loadWorkspace(user.id);
            setMedications(workspace.medications);
            setAppointments(workspace.appointments);
            setMeasurements(workspace.measurements);
            setDoseOccurrences(workspace.doseOccurrences);
            setEvents(workspace.doseEvents);
          } catch (error) {
            if (isTerminalNativeAlarmActionError(error)) {
              setDataNotice('این نوبت دیگر فعال نیست؛ مصرف جدیدی ثبت نشد.');
            } else {
              await queueNativeAlarmAction({ occurrenceId, action: 'taken', idempotencyKey });
              setDataNotice('پاسخ شما به‌صورت امن در دستگاه ذخیره شد و پس از اتصال دوباره ثبت می‌شود.');
            }
          }
        }
        dismissReminderPrompt(occurrenceId);
        clearReminderPromptUrl();
        return;
      }

      if (action === 'snooze') {
        const scheduledFor = await snoozeDoseReminder(occurrenceId);
        setDataNotice(`یادآور برای ${formatDate(scheduledFor)} دوباره ارسال می‌شود.`, 'success');
        dismissReminderPrompt(occurrenceId);
        clearReminderPromptUrl();
        return;
      }
      const saved = await recordDose(occurrenceId, 'taken', 'notification_action:taken');
      if (saved) {
        dismissReminderPrompt(occurrenceId);
        clearReminderPromptUrl();
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : action === 'snooze' ? 'تعویق آلارم انجام نشد.' : 'ثبت مصرف انجام نشد.');
    } finally {
      setSavingReminderAction(false);
    }
  }

  async function addAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!appointmentDraft.title.trim() || !appointmentDraft.startsAt) return;
    setDataError('');
    try {
      if (editingAppointmentId) {
        if (configured && user) await updateAppointment(user.id, editingAppointmentId, appointmentDraft);
        setAppointments((current) => current.map((item) => item.id === editingAppointmentId
          ? { ...item, ...appointmentDraft, startsAt: new Date(appointmentDraft.startsAt).toISOString() }
          : item));
      } else {
        const record = configured && user
          ? await saveAppointment(user.id, appointmentDraft)
          : { ...appointmentDraft, id: createId() };
        setAppointments((current) => [...current, record]);
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت قرار انجام نشد.');
      return;
    }
    setAppointmentDraft({ title: '', clinician: '', startsAt: '' });
    setEditingAppointmentId(null);
    setShowAppointmentForm(false);
  }

  function beginAppointmentEdit(item: Appointment) {
    const startsAt = new Date(item.startsAt);
    const localStartsAt = `${startsAt.getFullYear()}-${String(startsAt.getMonth() + 1).padStart(2, '0')}-${String(startsAt.getDate()).padStart(2, '0')}T${String(startsAt.getHours()).padStart(2, '0')}:${String(startsAt.getMinutes()).padStart(2, '0')}`;
    setAppointmentDraft({ title: item.title, clinician: item.clinician, startsAt: localStartsAt });
    setEditingAppointmentId(item.id);
    setShowAppointmentForm(true);
  }

  async function removeAppointment(appointmentId: string) {
    if (!window.confirm('این قرار پزشکی حذف شود؟')) return;
    setDataError('');
    try {
      if (configured && user) await deleteAppointment(user.id, appointmentId);
      setAppointments((current) => current.filter((item) => item.id !== appointmentId));
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'حذف قرار انجام نشد.');
    }
  }

  function beginMeasurementEdit(item: Measurement) {
    setMeasurementDraft({ kind: item.kind, value: item.value, unit: item.unit });
    setEditingMeasurementId(item.id);
    setShowMeasurementForm(true);
  }

  async function removeMeasurement(measurementId: string) {
    if (!window.confirm('این اندازه‌گیری حذف شود؟')) return;
    setDataError('');
    try {
      if (configured && user) await deleteMeasurement(user.id, measurementId);
      setMeasurements((current) => current.filter((item) => item.id !== measurementId));
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'حذف اندازه‌گیری انجام نشد.');
    }
  }

  async function addMeasurement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!measurementDraft.kind.trim() || !measurementDraft.value.trim() || !measurementDraft.unit.trim()) return;
    if (!Number.isFinite(Number(measurementDraft.value))) {
      setDataError('مقدار اندازه‌گیری باید عدد معتبر باشد.');
      return;
    }
    setDataError('');
    try {
      if (editingMeasurementId) {
        if (configured && user) await updateMeasurement(user.id, editingMeasurementId, measurementDraft);
        setMeasurements((current) => current.map((item) => item.id === editingMeasurementId
          ? { ...item, ...measurementDraft, measuredAt: new Date().toISOString() }
          : item));
      } else {
        const record = configured && user
          ? await saveMeasurement(user.id, measurementDraft)
          : { ...measurementDraft, id: createId(), measuredAt: new Date().toISOString() };
        setMeasurements((current) => [...current, record]);
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت اندازه‌گیری انجام نشد.');
      return;
    }
    setMeasurementDraft({ kind: '', value: '', unit: '' });
    setEditingMeasurementId(null);
    setShowMeasurementForm(false);
  }

  if (configured && loading) return <main className="auth-screen"><p>در حال بررسی نشست امن…</p></main>;
  if (configured && !user) return <AuthScreen />;

  const title = navigation.find((item) => item.id === section)?.label ?? 'تنظیمات';

  return (
    <div className="app-shell" dir="rtl">
      <a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setSection('overview')}>
          <span className="brand-mark">W</span>
          <span className="brand-name">Wanger <strong>MedTrack</strong></span>
        </a>
        <div className="sidebar-label">فضای سلامت</div>
        <nav className="main-nav" aria-label="ناوبری اصلی">
          {navigation.map((item) => (
            <button key={item.id} aria-current={section === item.id ? 'page' : undefined} className={section === item.id ? 'nav-item active' : 'nav-item'} onClick={() => setSection(item.id)}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'assistant' && <span className="nav-soon">آزمایشی</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-placeholder"><span className="avatar">؟</span><span><strong>{user?.email ?? 'حساب پیش‌نمایش'}</strong><small>{user ? 'ورود امن فعال است' : 'بدون اتصال حساب'}</small></span></div>
        </div>
      </aside>

      <main className="workspace" id="main-content">
        <header className="page-header">
          <div><span className="breadcrumb">Wanger MedTrack /</span><h1>{title}</h1></div>
          <div className="page-header-actions">
            {user && <button className="secondary-button sign-out-button" onClick={() => void handleSignOut()} disabled={signingOut}>{signingOut ? 'در حال خروج…' : 'خروج از حساب'}</button>}
            <span className="preview-pill"><i /> {user ? 'فضای شخصی' : 'حالت نمایشی'}</span>
          </div>
        </header>

        {reminderPromptId && (
          <section className="panel full-panel reminder-action-panel" role="dialog" aria-labelledby="reminder-action-title">
            <span className="eyebrow">پاسخ به آلارم دارو</span>
            <h2 id="reminder-action-title">برای این نوبت چه اتفاقی افتاد؟</h2>
            <p>{doseOccurrences.find((item) => item.id === reminderPromptId)?.medicationName ?? 'نوبت دارو'} · {doseOccurrences.find((item) => item.id === reminderPromptId) ? formatDate(doseOccurrences.find((item) => item.id === reminderPromptId)!.scheduledFor) : 'نوبت ثبت‌شده'}</p>
            <div className="reminder-action-buttons">
              <button className="primary-button" onClick={() => void handleReminderPromptChoice('taken')} disabled={savingReminderAction}>{savingReminderAction ? 'در حال ثبت…' : 'خوردم / الان می‌خورم'}</button>
              <button className="secondary-button" onClick={() => void handleReminderPromptChoice('snooze')} disabled={savingReminderAction}>{savingReminderAction ? 'در حال ثبت…' : '۵ دقیقه دیگر'}</button>
            </div>
          </section>
        )}
        {dataError && <div className={`data-message data-message-${dataMessageTone}`} role={dataMessageTone === 'error' ? 'alert' : 'status'}>{dataError}</div>}
        {workspaceLoading && <div className="loading-note" role="status">در حال بارگذاری اطلاعات حساب…</div>}
        <div className="preview-warning" role="status">
          <span className="warning-icon">!</span>
          <p><strong>یادآوری:</strong> ثبت وضعیت مصرف فقط گزارش خود کاربر است و اثبات مصرف دارو محسوب نمی‌شود. اعلان‌ها نیز باید از تنظیمات فعال و روی دستگاه مجاز شوند.</p>
        </div>

        {section === 'overview' && (
          <div className="today-dashboard">
            <section className="today-hero">
              <div className="today-hero-copy">
                <span className="eyebrow">YOUR DAILY HEALTH SPACE</span>
                <p className="today-date">{new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' }).format(clockNow)}</p>
                <h2>امروز، سلامتت را ساده‌تر مدیریت کن.</h2>
                <p>برنامه داروها و پیگیری‌های امروزت در یک نگاه. تصمیم‌های درمانی همچنان با تو و تیم درمانت است.</p>
                <div className="today-hero-actions">
                  <button className="hero-primary" onClick={() => { setSection('medications'); setShowMedicationForm(true); }}>＋ افزودن دارو</button>
                  <button className="hero-secondary" onClick={() => setSection('dose-log')}>مشاهده سوابق مصرف</button>
                </div>
              </div>
              <div className="today-hero-orbit" aria-hidden="true"><span>W</span><i>+</i><b>✳</b></div>
            </section>

            <div className="today-metrics">
              <Stat label="نوبت‌های امروز" value={todayDoseSummary.total} detail="بر اساس برنامه ثبت‌شده" />
              <Stat label="ثبت‌شده" value={todayDoseSummary.recorded} detail="گزارش کاربر، نه تأیید پزشکی" />
              <Stat label="نیازمند پیگیری" value={todayDoseSummary.overdue} detail="نوبت‌های بدون ثبت در زمان گذشته" />
              <Stat label="باقی‌مانده امروز" value={todayDoseSummary.next} detail="نوبت‌های آینده بدون ثبت" />
            </div>

            <div className="today-layout">
              <section className="today-card today-timeline-card">
                <div className="today-section-heading">
                  <div><span className="eyebrow">DAILY PLAN</span><h3>برنامه امروز</h3><p>برای هر نوبت، وضعیت واقعی را خودت ثبت کن.</p></div>
                  <span className="today-count">{todayOccurrences.length.toLocaleString('fa-IR')} نوبت</span>
                </div>
                {todayOccurrences.length === 0 ? (
                  <div className="today-empty">
                    <span className="today-empty-icon">✳</span>
                    <strong>{medications.length ? 'برای امروز نوبتی در برنامه پیدا نشد' : 'اولین قدم را بردار'}</strong>
                    <p>{medications.length ? 'اگر برنامه دارویی داری، زمان‌بندی هر دارو را بررسی کن.' : 'داروهای خود را مطابق دستور ثبت‌شده پزشک اضافه کن تا برنامه روزانه‌ات اینجا نمایش داده شود.'}</p>
                    <button className="today-link-button" onClick={() => { setSection('medications'); if (!medications.length) setShowMedicationForm(true); }}>رفتن به مدیریت داروها <span aria-hidden="true">←</span></button>
                  </div>
                ) : (
                  <div className="today-timeline" aria-label="برنامه نوبت‌های امروز" aria-live="polite">
                    {todayOccurrences.map((occurrence) => {
                      const status = getDoseStatus(events.filter((event) => event.occurrenceId === occurrence.id));
                      const isPending = pendingOccurrenceIds.includes(occurrence.id);
                      const isLate = status === 'not_recorded' && Date.parse(occurrence.scheduledFor) < clockNow.getTime();
                      return (
                        <article className={`today-dose-item status-${status}`} key={occurrence.id}>
                          <div className="today-dose-time"><strong>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: occurrence.timezone }).format(new Date(occurrence.scheduledFor))}</strong><span>{occurrence.timezone}</span></div>
                          <div className="today-dose-details"><strong>{occurrence.medicationName}</strong><span>{isLate ? 'زمان برنامه‌ریزی‌شده گذشته' : statusLabel(status)}</span></div>
                          <span className={`today-status-chip ${isLate ? 'is-overdue' : ''}`}>{isLate ? 'نیازمند پیگیری' : statusLabel(status)}</span>
                          <div className="today-dose-actions">
                            <button disabled={isPending || status === 'taken'} aria-label={`ثبت مصرف ${occurrence.medicationName} به‌عنوان مصرف‌شده`} onClick={() => void recordDose(occurrence.id, 'taken')}>مصرف شد</button>
                            <button disabled={isPending || status === 'skipped'} aria-label={`ثبت ${occurrence.medicationName} به‌عنوان مصرف‌نشده`} onClick={() => void recordDose(occurrence.id, 'skipped')}>مصرف نشد</button>
                            <button disabled={isPending || status === 'uncertain'} aria-label={`ثبت وضعیت نامشخص برای ${occurrence.medicationName}`} onClick={() => void recordDose(occurrence.id, 'uncertain')}>نامشخص</button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                <p className="today-safety-note"><span aria-hidden="true">ⓘ</span> وضعیت‌ها فقط گزارش شخصی هستند. اگر درباره نوبت یا دوز مطمئن نیستی، اپلیکیشن برایت تصمیم درمانی نمی‌گیرد.</p>
              </section>

              <aside className="today-side-column">
                <section className="today-card today-quick-card">
                  <div className="today-section-heading compact"><div><span className="eyebrow">QUICK ACCESS</span><h3>دسترسی سریع</h3></div></div>
                  <button className="today-quick-action" onClick={() => { setSection('medications'); setShowMedicationForm(true); }}><span className="quick-icon">＋</span><span><strong>ثبت داروی جدید</strong><small>افزودن به برنامه شخصی</small></span><b>←</b></button>
                  <button className="today-quick-action" onClick={() => { setSection('appointments'); setShowAppointmentForm(true); }}><span className="quick-icon">▦</span><span><strong>ثبت قرار پزشکی</strong><small>نگهداری زمان مراجعه</small></span><b>←</b></button>
                  <button className="today-quick-action" onClick={() => setSection('reports')}><span className="quick-icon">▥</span><span><strong>گزارش سلامت</strong><small>مرور روندهای ثبت‌شده</small></span><b>←</b></button>
                </section>
                <section className="today-card today-appointments-card">
                  <div className="today-section-heading compact"><div><span className="eyebrow">UP NEXT</span><h3>قرارهای پیش رو</h3></div><button className="today-link-button" onClick={() => setSection('appointments')}>همه</button></div>
                  {upcomingAppointments.length === 0
                    ? <p className="today-muted-empty">هنوز قراری ثبت نشده است.</p>
                    : upcomingAppointments.map((item) => (
                      <div className="today-appointment-row" key={item.id}><span>▦</span><div><strong>{item.title}</strong><small>{item.clinician || 'پزشک ثبت نشده'}</small><small>{formatDate(item.startsAt)}</small></div></div>
                    ))}
                </section>
              </aside>
            </div>
          </div>
        )}


        {section === 'medications' && <section className="panel full-panel medication-library"><div className="panel-heading"><div><span className="eyebrow">MEDICATION LIBRARY</span><h3>مدیریت داروها</h3><p className="muted">اطلاعات و زمان‌بندی را دقیقاً مطابق نسخه یا دستور ثبت‌شده وارد کن.</p></div><button className="primary-button" onClick={() => setShowMedicationForm(true)}>＋ افزودن دارو</button></div>
          {editingMedicationId && <form className="entry-form" onSubmit={saveMedicationEdits}><label>نام دارو<input required value={medicationEditDraft.name} onChange={(e) => setMedicationEditDraft({ ...medicationEditDraft, name: e.target.value })} /></label><label>قدرت / شکل دارویی<input value={medicationEditDraft.strength} onChange={(e) => setMedicationEditDraft({ ...medicationEditDraft, strength: e.target.value })} /></label><label>دستور ثبت‌شده<input value={medicationEditDraft.instructions} onChange={(e) => setMedicationEditDraft({ ...medicationEditDraft, instructions: e.target.value })} /></label><label>ساعت‌های برنامه روزانه<input value={medicationEditDraft.schedule} onChange={(e) => setMedicationEditDraft({ ...medicationEditDraft, schedule: e.target.value })} placeholder="08:00, 20:00" /><small>ویرایش زمان‌بندی یک نسخه جدید می‌سازد و نسخه قبلی را نگه می‌دارد.</small></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => setEditingMedicationId(null)}>انصراف</button><button className="primary-button">ذخیره تغییرات</button></div></form>}
          {showMedicationForm && <form className="entry-form" onSubmit={addMedication}><label>نام دارو<input required value={medicationDraft.name} onChange={(e) => setMedicationDraft({ ...medicationDraft, name: e.target.value })} /></label><label>قدرت / شکل دارویی<input value={medicationDraft.strength} onChange={(e) => setMedicationDraft({ ...medicationDraft, strength: e.target.value })} placeholder="مثلاً ۵۰ میلی‌گرم" /></label><label>دستور ثبت‌شده<input value={medicationDraft.instructions} onChange={(e) => setMedicationDraft({ ...medicationDraft, instructions: e.target.value })} placeholder="عین دستور پزشک" /></label><label>ساعت‌های برنامه روزانه<input value={medicationDraft.schedule} onChange={(e) => setMedicationDraft({ ...medicationDraft, schedule: e.target.value })} placeholder="08:00, 20:00" /><small>ساعت‌ها را با قالب ۲۴ ساعته و با ویرگول جدا کن؛ این برنامه به‌صورت روزانه تکرار می‌شود. برای دریافت اعلان، اعلان‌های دستگاه را از تنظیمات فعال کن.</small></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowMedicationForm(false)}>انصراف</button><button className="primary-button">ثبت دارو</button></div></form>}
          {medications.length === 0 ? <EmptyState title="فهرست داروها خالی است" text="داروها را مطابق برنامه ثبت‌شده وارد کن. زمان‌بندی و تغییرات بعدی در سوابق دارو نگهداری می‌شود." /> : medications.map((med) => <MedicationRow key={med.id} medication={med} events={events.filter((e) => doseOccurrences.some((occurrence) => occurrence.id === e.occurrenceId && occurrence.medicationId === med.id))} occurrences={doseOccurrences.filter((occurrence) => occurrence.medicationId === med.id)} pendingOccurrenceIds={pendingOccurrenceIds} now={clockNow.getTime()} onRecord={recordDose} onArchive={archiveMedicationEntry} onEdit={beginMedicationEdit} />)}
        </section>}

        {section === 'dose-log' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری سوابق…</div>}><DoseHistoryPanel userId={user.id} /></Suspense>
          : <Placeholder title="سوابق مصرف" text="برای مشاهده تاریخچه کامل مصرف، ابتدا وارد حساب امن شو." />)}

        {section === 'appointments' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">مراجعه و پیگیری</span><h3>قرارهای پزشکی</h3></div><button className="primary-button" onClick={() => { setAppointmentDraft({ title: '', clinician: '', startsAt: '' }); setEditingAppointmentId(null); setShowAppointmentForm(true); }}>＋ ثبت قرار</button></div>
          {showAppointmentForm && <form className="entry-form" onSubmit={addAppointment}><label>عنوان قرار<input required value={appointmentDraft.title} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, title: e.target.value })} /></label><label>پزشک / مرکز<input value={appointmentDraft.clinician} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, clinician: e.target.value })} /></label><label>تاریخ و زمان<input required type="datetime-local" value={appointmentDraft.startsAt} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, startsAt: e.target.value })} /></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => { setShowAppointmentForm(false); setEditingAppointmentId(null); setAppointmentDraft({ title: '', clinician: '', startsAt: '' }); }}>انصراف</button><button className="primary-button">{editingAppointmentId ? 'ذخیره تغییرات' : 'ثبت قرار'}</button></div></form>}
          {appointments.length === 0 ? <EmptyState title="قراری ثبت نشده" text="قرار بعدی خود را با تاریخ، زمان و نام پزشک یا مرکز ثبت کن تا در برنامه‌ات نمایش داده شود." /> : appointments.map((item) => <div className="list-row" key={item.id}><span className="list-icon">▦</span><div><strong>{item.title}</strong><small>{item.clinician || 'پزشک ثبت نشده'} · {formatDate(item.startsAt)}</small></div><div className="dose-actions"><button onClick={() => beginAppointmentEdit(item)}>ویرایش</button><button onClick={() => void removeAppointment(item.id)}>حذف</button></div></div>)}
        </section>}

        {section === 'measurements' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">روندهای شخصی</span><h3>اندازه‌گیری‌ها</h3></div><button className="primary-button" onClick={() => { setMeasurementDraft({ kind: '', value: '', unit: '' }); setEditingMeasurementId(null); setShowMeasurementForm(true); }}>＋ ثبت اندازه‌گیری</button></div>
          {showMeasurementForm && <form className="entry-form" onSubmit={addMeasurement}><label>نوع اندازه‌گیری<input required value={measurementDraft.kind} onChange={(e) => setMeasurementDraft({ ...measurementDraft, kind: e.target.value })} placeholder="مثلاً فشار خون" /></label><label>مقدار<input required value={measurementDraft.value} onChange={(e) => setMeasurementDraft({ ...measurementDraft, value: e.target.value })} /></label><label>واحد<input required value={measurementDraft.unit} onChange={(e) => setMeasurementDraft({ ...measurementDraft, unit: e.target.value })} /></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => { setShowMeasurementForm(false); setEditingMeasurementId(null); setMeasurementDraft({ kind: '', value: '', unit: '' }); }}>انصراف</button><button className="primary-button">{editingMeasurementId ? 'ذخیره تغییرات' : 'ثبت اندازه‌گیری'}</button></div></form>}
          {measurements.length === 0 ? <EmptyState title="اندازه‌گیری‌ای ثبت نشده" text="اندازه‌گیری‌ها را همراه با مقدار، واحد و زمان ثبت کن. MedTrack اطلاعات را سازمان‌دهی می‌کند و تشخیص پزشکی ارائه نمی‌دهد." /> : measurements.map((item) => <div className="list-row" key={item.id}><span className="list-icon">⌁</span><div><strong>{item.kind}: {item.value} {item.unit}</strong><small>{formatDate(item.measuredAt)}</small></div><div className="dose-actions"><button onClick={() => beginMeasurementEdit(item)}>ویرایش</button><button onClick={() => void removeMeasurement(item.id)}>حذف</button></div></div>)}
        </section>}

        {section === 'documents' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری…</div>}><HealthRecordsPanel userId={user.id} /></Suspense>
          : <Placeholder title="سوابق سلامت" text="مدیریت سوابق و مدارک پس از اتصال حساب امن فعال می‌شود." />)}
        {section === 'shared' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری…</div>}><SharedWithMePanel userId={user.id} /></Suspense>
          : <Placeholder title="اطلاعات اشتراکی" text="برای دیدن دسترسی‌های دریافتی ابتدا وارد حساب امن شو." />)}
        {section === 'reports' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری…</div>}><ReportsPanel userId={user.id} /></Suspense>
          : <Placeholder title="گزارش‌ها و روندها" text="گزارش‌ها پس از اتصال حساب امن فعال می‌شوند." />)}
        {section === 'assistant' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری…</div>}><AiAssistantPanel userId={user.id} onOpenSettings={() => setSection('settings')} /></Suspense>
          : <Placeholder title="دستیار هوشمند" text="برای استفاده از دستیار، ابتدا باید وارد حساب امن شوی." />)}
        {section === 'settings' && (user
          ? <Suspense fallback={<div className="loading-note" role="status">در حال بارگذاری تنظیمات…</div>}><div className="settings-stack"><NotificationSettings userId={user.id} /><AiConsentSettings userId={user.id} /><CaregiverSharingPanel userId={user.id} /><PrivacyControlsPanel userId={user.id} /></div></Suspense>
          : <Placeholder title="تنظیمات و حریم خصوصی" text="مدیریت حساب و اعلان‌ها پس از اتصال سرویس هویت فعال می‌شوند." />)}
        <footer className="app-footer"><span>Wanger MedTrack</span><span>ابزار سازمان‌دهی اطلاعات، نه جایگزین مراقبت پزشکی</span></footer>
      </main>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <article className="stat-card"><span>{label}</span><strong>{value.toLocaleString('fa-IR')}</strong><small>{detail}</small></article>;
}

function EmptyState({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><span className="empty-mark">＋</span><strong>{title}</strong><p>{text}</p>{action && onAction && <button className="text-button" onClick={onAction}>{action}</button>}</div>;
}

function MedicationRow({ medication, events, occurrences, pendingOccurrenceIds, now, onRecord, onArchive, onEdit }: { medication: Medication; events: DoseEvent[]; occurrences: WorkspaceDoseOccurrence[]; pendingOccurrenceIds: string[]; now: number; onRecord: (id: string, status: DoseEventStatus) => void; onArchive: (id: string) => void; onEdit: (medication: Medication) => void }) {
  const nextOccurrences = getUpcomingOccurrences(occurrences, now, 3);

  return <div className="medication-row">
    <div className="med-icon">＋</div>
    <div className="med-info">
      <strong>{medication.name}</strong>
      <small>{[medication.strength, medication.schedule, medication.instructions].filter(Boolean).join(' · ') || 'دستور و زمان‌بندی ثبت نشده'}</small>
      <span className="dose-state">{occurrences.length ? `${occurrences.length.toLocaleString('fa-IR')} نوبت در بازه برنامه‌ریزی‌شده` : 'برای این دارو نوبت زمان‌بندی‌شده‌ای در دسترس نیست'}</span>
    </div>
    <div className="dose-actions">
      <button onClick={() => onEdit(medication)} aria-label={`ویرایش ${medication.name}`}>ویرایش</button>
      <button onClick={() => onArchive(medication.id)} aria-label={`بایگانی ${medication.name}`}>بایگانی</button>
    </div>
    {nextOccurrences.length === 0
      ? <p className="medication-no-upcoming">نوبت آینده‌ای در برنامه موجود نیست.</p>
      : nextOccurrences.map((occurrence) => {
        const occurrenceEvents = events.filter((event) => event.occurrenceId === occurrence.id);
        const status = getDoseStatus(occurrenceEvents);
        return <div className="dose-occurrence" key={occurrence.id}>
          <div>
            <strong>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: occurrence.timezone }).format(new Date(occurrence.scheduledFor))}</strong>
            <small>{statusLabel(status)} · {occurrence.timezone}</small>
          </div>
          <div className="dose-actions">
            <button disabled={pendingOccurrenceIds.includes(occurrence.id) || status === 'taken'} onClick={() => onRecord(occurrence.id, 'taken')}>مصرف شد</button>
            <button disabled={pendingOccurrenceIds.includes(occurrence.id) || status === 'skipped'} onClick={() => onRecord(occurrence.id, 'skipped')}>مصرف نشد</button>
            <button disabled={pendingOccurrenceIds.includes(occurrence.id) || status === 'uncertain'} onClick={() => onRecord(occurrence.id, 'uncertain')}>نامشخص</button>
          </div>
        </div>;
      })}
  </div>;
}

function statusLabel(status: DoseStatus) {
  return ({ taken: 'مصرف شد', skipped: 'مصرف نشد', uncertain: 'نامشخص', not_recorded: 'ثبت نشده' })[status];
}

function Placeholder({ title, text }: { title: string; text: string }) {
  return <section className="panel full-panel"><span className="eyebrow">در نقشه توسعه محصول</span><h3>{title}</h3><div className="empty-state"><span className="empty-mark">✳</span><strong>این بخش هنوز فعال نشده</strong><p>{text}</p></div></section>;
}

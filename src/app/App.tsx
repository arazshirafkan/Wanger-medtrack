import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { getDoseStatus, type DoseEventStatus, type DoseEvent, type DoseOccurrence, type DoseStatus } from '../domain/dose';
import { useAuth } from '../auth/useAuth';
import AuthScreen from '../auth/AuthScreen';
import DocumentsPanel from './DocumentsPanel';
import AssistantPanel from './AssistantPanel';
import ReportsPanel from './ReportsPanel';
import CaregiverPanel from './CaregiverPanel';
import SharedCarePanel from './SharedCarePanel';
import ConditionsPanel from './ConditionsPanel';
import { archiveMedication, deleteAppointment, deleteMeasurement, loadWorkspace, recordDoseEvent, saveAppointment, saveMeasurement, saveMedication } from '../data/workspace';
import { disablePushNotifications, enablePushNotifications } from '../data/notifications';
import { deleteMyAccount, exportUserHealthData } from '../data/privacy';

type Section = 'overview' | 'medications' | 'dose-log' | 'appointments' | 'measurements' | 'documents' | 'conditions' | 'reports' | 'assistant' | 'sharing' | 'shared' | 'settings';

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
  { id: 'medications', label: 'داروها', icon: '+' },
  { id: 'dose-log', label: 'سوابق مصرف', icon: '✓' },
  { id: 'appointments', label: 'قرارها', icon: '▦' },
  { id: 'measurements', label: 'اندازه‌گیری‌ها', icon: '⌁' },
  { id: 'documents', label: 'مدارک پزشکی', icon: '▤' },
  { id: 'conditions', label: 'سوابق سلامت', icon: '✚' },
  { id: 'reports', label: 'گزارش‌ها', icon: '▥' },
  { id: 'assistant', label: 'دستیار هوشمند', icon: '✳' },
  { id: 'sharing', label: 'مدیریت دسترسی', icon: '♧' },
  { id: 'shared', label: 'فضاهای اشتراکی', icon: '▧' },
];

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function App() {
  const { configured, loading, user, signOut } = useAuth();
  const [section, setSection] = useState<Section>('overview');
  const [medications, setMedications] = useState<Medication[]>([]);
  const [events, setEvents] = useState<DoseEvent[]>([]);
  const [occurrences, setOccurrences] = useState<DoseOccurrence[]>([]);
  const pendingDoseKeys = useRef(new Map<string, string>());
  const pendingDoseOccurrences = useRef(new Set<string>());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleteEmail, setDeleteEmail] = useState('');
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showMedicationForm, setShowMedicationForm] = useState(false);
  const [editingMedicationId, setEditingMedicationId] = useState<string | null>(null);
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const [medicationDraft, setMedicationDraft] = useState({ name: '', strength: '', instructions: '', schedule: '' });
  const [appointmentDraft, setAppointmentDraft] = useState({ title: '', clinician: '', startsAt: '' });
  const [measurementDraft, setMeasurementDraft] = useState({ kind: '', value: '', unit: '' });

  const userId = user?.id;

  useEffect(() => {
    if (!configured || !userId) return;
    let active = true;
    setWorkspaceLoading(true);
    setDataError('');
    void loadWorkspace(userId).then((workspace) => {
      if (!active) return;
      setMedications(workspace.medications);
      setAppointments(workspace.appointments);
      setMeasurements(workspace.measurements);
      setOccurrences(workspace.occurrences);
      setEvents(workspace.events);
    }).catch((error: unknown) => {
      if (active) setDataError(error instanceof Error ? error.message : 'بارگذاری اطلاعات با خطا روبه‌رو شد.');
    }).finally(() => {
      if (active) setWorkspaceLoading(false);
    });
    return () => { active = false; };
  }, [configured, userId]);

  const todayEvents = useMemo(() => events.filter((event) => {
    const eventDate = new Date(event.reportedAt);
    const today = new Date();
    return eventDate.toDateString() === today.toDateString();
  }), [events]);

  async function deleteAccount() {
    if (!user?.email || deletePhrase !== 'حذف حساب من' || deleteEmail.trim().toLowerCase() !== user.email.toLowerCase()) return;
    setDeleteBusy(true);
    setPushMessage('');
    try {
      await deleteMyAccount(deleteEmail.trim());
      await signOut();
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : 'حذف حساب انجام نشد.');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function updatePushNotifications(enable: boolean) {
    if (!user || !configured) {
      setPushMessage('برای فعال‌کردن اعلان‌ها ابتدا اتصال امن حساب را پیکربندی کن.');
      return;
    }
    setPushBusy(true);
    setPushMessage('');
    try {
      if (enable && Boolean(quietStart) !== Boolean(quietEnd)) {
        throw new Error('برای ساعت سکوت، هر دو زمان شروع و پایان را وارد کن.');
      }
      if (enable) await enablePushNotifications(user.id, quietStart || null, quietEnd || null);
      else await disablePushNotifications(user.id);
      setPushMessage(enable ? 'اشتراک اعلان این مرورگر فعال شد.' : 'اشتراک اعلان این مرورگر غیرفعال شد.');
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : 'تغییر تنظیم اعلان انجام نشد.');
    } finally {
      setPushBusy(false);
    }
  }

  async function addMedication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!medicationDraft.name.trim()) return;
    setDataError('');
    try {
      const record = configured && user
        ? await saveMedication(user.id, medicationDraft, editingMedicationId ?? undefined)
        : { ...medicationDraft, id: editingMedicationId ?? createId() };
      setMedications((current) => editingMedicationId
        ? current.map((item) => item.id === record.id ? record : item)
        : [...current, record]);
      if (configured && user) {
        const workspace = await loadWorkspace(user.id);
        setOccurrences(workspace.occurrences);
        setEvents(workspace.events);
      }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت دارو انجام نشد.');
      return;
    }
    setMedicationDraft({ name: '', strength: '', instructions: '', schedule: '' });
    setEditingMedicationId(null);
    setShowMedicationForm(false);
  }

  async function removeAppointment(appointmentId: string) {
    if (!window.confirm('این قرار حذف شود؟')) return;
    if (configured && user) {
      try { await deleteAppointment(user.id, appointmentId); }
      catch (error) { setDataError(error instanceof Error ? error.message : 'حذف قرار انجام نشد.'); return; }
    }
    setAppointments((current) => current.filter((item) => item.id !== appointmentId));
  }

  async function removeMeasurement(measurementId: string) {
    if (!window.confirm('این اندازه‌گیری حذف شود؟')) return;
    if (configured && user) {
      try { await deleteMeasurement(user.id, measurementId); }
      catch (error) { setDataError(error instanceof Error ? error.message : 'حذف اندازه‌گیری انجام نشد.'); return; }
    }
    setMeasurements((current) => current.filter((item) => item.id !== measurementId));
  }

  function editMedicationEntry(medication: Medication) {
    setEditingMedicationId(medication.id);
    setMedicationDraft({
      name: medication.name,
      strength: medication.strength,
      instructions: medication.instructions,
      schedule: medication.schedule,
    });
    setShowMedicationForm(true);
    setSection('medications');
  }

  async function archiveMedicationEntry(medicationId: string) {
    setDataError('');
    try {
      if (configured && user) await archiveMedication(user.id, medicationId);
      setMedications((current) => current.filter((medication) => medication.id !== medicationId));
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'بایگانی دارو انجام نشد.');
    }
  }

  async function recordDose(occurrenceId: string, status: DoseEventStatus) {
    if (pendingDoseOccurrences.current.has(occurrenceId)) return;
    const previousEvent = [...events]
      .filter((event) => event.occurrenceId === occurrenceId)
      .sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))[0];
    if (previousEvent?.status === status) {
      setDataError('همین وضعیت قبلاً ثبت شده است. برای اصلاح، وضعیت درست را انتخاب کن.');
      return;
    }
    pendingDoseOccurrences.current.add(occurrenceId);
    setDataError('');
    const keyName = `${occurrenceId}:${status}`;
    const idempotencyKey = pendingDoseKeys.current.get(keyName) ?? crypto.randomUUID();
    pendingDoseKeys.current.set(keyName, idempotencyKey);
    try {
      const event = configured && user
        ? await recordDoseEvent(user.id, occurrenceId, status, '', previousEvent?.id, idempotencyKey)
        : { id: createId(), occurrenceId, status, reportedAt: new Date().toISOString() };
      pendingDoseKeys.current.delete(keyName);
      setEvents((current) => current.some((item) => item.id === event.id) ? current : [...current, event]);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت رویداد انجام نشد. تلاش دوباره همین درخواست را با همان کلید امن تکرار می‌کند.');
    } finally {
      pendingDoseOccurrences.current.delete(occurrenceId);
    }
  }

  async function addAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!appointmentDraft.title.trim() || !appointmentDraft.startsAt) return;
    setDataError('');
    try {
      const record = configured && user
        ? await saveAppointment(user.id, appointmentDraft)
        : { ...appointmentDraft, id: createId() };
      setAppointments((current) => [...current, record]);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت قرار انجام نشد.');
      return;
    }
    setAppointmentDraft({ title: '', clinician: '', startsAt: '' });
    setShowAppointmentForm(false);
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
      const record = configured && user
        ? await saveMeasurement(user.id, measurementDraft)
        : { ...measurementDraft, id: createId(), measuredAt: new Date().toISOString() };
      setMeasurements((current) => [...current, record]);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'ثبت اندازه‌گیری انجام نشد.');
      return;
    }
    setMeasurementDraft({ kind: '', value: '', unit: '' });
    setShowMeasurementForm(false);
  }

  if (configured && loading) return <main className="auth-screen"><p>در حال بررسی نشست امن…</p></main>;
  if (configured && !user) return <AuthScreen />;

  const title = navigation.find((item) => item.id === section)?.label ?? 'تنظیمات';

  return (
    <main className="app-shell" dir="rtl">
      <a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setSection('overview')}>
          <span className="brand-mark">W</span>
          <span className="brand-name">Wanger <strong>MedTrack</strong></span>
        </a>
        <div className="sidebar-label">فضای سلامت</div>
        <nav className="main-nav" aria-label="ناوبری اصلی">
          {navigation.map((item) => (
            <button key={item.id} className={section === item.id ? 'nav-item active' : 'nav-item'} aria-current={section === item.id ? 'page' : undefined} onClick={() => setSection(item.id)}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'assistant' && <span className="nav-soon">آزمایشی</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className={section === 'settings' ? 'nav-item active' : 'nav-item'} aria-current={section === 'settings' ? 'page' : undefined} onClick={() => setSection('settings')}>
            <span className="nav-icon" aria-hidden="true">⚙</span>
            <span>تنظیمات</span>
          </button>
          <div className="profile-placeholder"><span className="avatar">؟</span><span><strong>{user?.email ?? 'حساب پیش‌نمایش'}</strong><small>{user ? 'ورود امن فعال است' : 'بدون اتصال حساب'}</small></span>{user && <button className="text-button" onClick={() => void signOut()}>خروج</button>}</div>
        </div>
      </aside>

      <section className="workspace" id="main-content" tabIndex={-1}>
        <header className="page-header">
          <div><span className="breadcrumb">Wanger MedTrack /</span><h1>{title}</h1></div>
          <span className="preview-pill"><i /> {configured ? 'حساب متصل' : 'پیش‌نمایش توسعه'}</span>
        </header>

        {dataError && <div className="data-error" role="alert">{dataError}</div>}
        {workspaceLoading && <div className="loading-note" role="status">در حال بارگذاری اطلاعات حساب…</div>}
        {!configured && <div className="preview-warning" role="status">
          <span className="warning-icon">!</span>
          <p><strong>حالت پیش‌نمایش:</strong> داده‌ها فقط در حافظه همین صفحه می‌مانند و با بارگذاری مجدد پاک می‌شوند. اطلاعات واقعی سلامت را تا اتصال پایگاه داده وارد نکن.</p>
        </div>}

        {section === 'overview' && (
          <>
            <section className="welcome-panel">
              <div><span className="eyebrow">مدیریت سلامت، بدون شلوغی</span><h2>سلامتت را منظم‌تر دنبال کن.</h2><p>داروها، رویدادهای مصرف، قرارهای پزشکی و اندازه‌گیری‌ها را در یک فضای یکپارچه مدیریت کن.</p></div>
              <div className="welcome-art" aria-hidden="true"><span>✳</span><b>+</b><i>⌁</i></div>
            </section>
            <div className="stats-grid">
              <Stat label="داروهای فعال" value={medications.length} detail={configured ? 'داروهای ذخیره‌شده در حساب' : 'داروهای ثبت‌شده در این پیش‌نمایش'} />
              <Stat label="رویدادهای امروز" value={todayEvents.length} detail="گزارش‌های ثبت‌شده توسط کاربر" />
              <Stat label="قرارهای آینده" value={appointments.filter((a) => new Date(a.startsAt).getTime() >= Date.now()).length} detail="قرارهای ثبت‌شده" />
              <Stat label="اندازه‌گیری‌ها" value={measurements.length} detail="اندازه‌گیری‌های ثبت‌شده" />
            </div>
            <div className="content-grid">
              <section className="panel"><div className="panel-heading"><div><span className="eyebrow">پیگیری روزانه</span><h3>داروهای من</h3></div><button className="text-button" onClick={() => setSection('medications')}>مشاهده همه</button></div>
                {medications.length === 0 ? <EmptyState title="هنوز دارویی ثبت نشده" text="بعد از اتصال امن حساب، می‌توانی فهرست داروهایت را مدیریت کنی." action="افزودن دارو" onAction={() => { setSection('medications'); setShowMedicationForm(true); }} /> : medications.slice(0, 4).map((med) => <MedicationRow key={med.id} medication={med} occurrences={occurrences.filter((o) => o.medicationId === med.id && Date.parse(o.scheduledFor) >= Date.now() - 12 * 60 * 60 * 1000)} events={events.filter((e) => occurrences.some((o) => o.medicationId === med.id && o.id === e.occurrenceId))} onRecord={recordDose} onArchive={archiveMedicationEntry} onEdit={editMedicationEntry} />)}
              </section>
              <section className="panel"><div className="panel-heading"><div><span className="eyebrow">برنامه‌ریزی</span><h3>قرارهای پیش رو</h3></div><button className="text-button" onClick={() => setSection('appointments')}>مشاهده همه</button></div>
                {appointments.length === 0 ? <EmptyState title="قراری ثبت نشده" text="قرارهای پزشکی و زمان مراجعه را یکجا نگه دار." action="ثبت قرار" onAction={() => { setSection('appointments'); setShowAppointmentForm(true); }} /> : appointments.slice(0, 3).map((item) => <div className="list-row" key={item.id}><span className="list-icon">▦</span><div><strong>{item.title}</strong><small>{item.clinician || 'پزشک ثبت نشده'} · {formatDate(item.startsAt)}</small></div></div>)}
              </section>
            </div>
          </>
        )}

        {section === 'medications' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">فهرست درمان</span><h3>داروها</h3><p className="muted">اطلاعات دارو را مطابق دستور پزشک یا برچسب دارو ثبت کن.</p></div><button className="primary-button" onClick={() => { setEditingMedicationId(null); setMedicationDraft({ name: '', strength: '', instructions: '', schedule: '' }); setShowMedicationForm(true); }}>＋ افزودن دارو</button></div>
          {showMedicationForm && <form className="entry-form" onSubmit={addMedication}><label>نام دارو<input required value={medicationDraft.name} onChange={(e) => setMedicationDraft({ ...medicationDraft, name: e.target.value })} /></label><label>قدرت / شکل دارویی<input value={medicationDraft.strength} onChange={(e) => setMedicationDraft({ ...medicationDraft, strength: e.target.value })} placeholder="مثلاً ۵۰ میلی‌گرم" /></label><label>دستور ثبت‌شده<input value={medicationDraft.instructions} onChange={(e) => setMedicationDraft({ ...medicationDraft, instructions: e.target.value })} placeholder="عین دستور پزشک" /></label><label>ساعت‌های برنامه روزانه<input value={medicationDraft.schedule} onChange={(e) => setMedicationDraft({ ...medicationDraft, schedule: e.target.value })} placeholder="08:00, 20:00" /><small>ساعت‌ها را با قالب ۲۴ ساعته و با ویرگول جدا کن. پس از فعال‌سازی اعلان‌ها در تنظیمات، یادآوری‌های این برنامه ارسال می‌شوند.</small></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => { setShowMedicationForm(false); setEditingMedicationId(null); }}>انصراف</button><button className="primary-button">{editingMedicationId ? 'ذخیره تغییرات' : 'ثبت دارو'}</button></div></form>}
          {medications.length === 0 ? <EmptyState title="فهرست داروها خالی است" text="با اتصال حساب امن، داروها و نسخه‌های زمانی با تاریخچه تغییرات ذخیره می‌شوند." /> : medications.map((med) => <MedicationRow key={med.id} medication={med} occurrences={occurrences.filter((o) => o.medicationId === med.id && Date.parse(o.scheduledFor) >= Date.now() - 12 * 60 * 60 * 1000)} events={events.filter((e) => occurrences.some((o) => o.medicationId === med.id && o.id === e.occurrenceId))} onRecord={recordDose} onArchive={archiveMedicationEntry} onEdit={editMedicationEntry} />)}
        </section>}

        {section === 'dose-log' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">تاریخچه رویدادها</span><h3>سوابق مصرف</h3><p className="muted">وضعیت‌ها فقط گزارش کاربر هستند و اثبات مصرف دارو محسوب نمی‌شوند.</p></div></div>
          {events.length === 0 ? <EmptyState title="هنوز رویدادی ثبت نشده" text="برای هر دارو می‌توانی وضعیت گزارش‌شده را ثبت کنی." /> : [...events].reverse().map((event) => <div className="list-row" key={event.id}><span className="list-icon">✓</span><div><strong>{medications.find((m) => m.id === occurrences.find((occurrence) => occurrence.id === event.occurrenceId)?.medicationId)?.name ?? 'دارو'}</strong><small>{statusLabel(event.status)} · {formatDate(event.reportedAt)}</small></div></div>)}
        </section>}

        {section === 'appointments' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">مراجعه و پیگیری</span><h3>قرارهای پزشکی</h3></div><button className="primary-button" onClick={() => setShowAppointmentForm(true)}>＋ ثبت قرار</button></div>
          {showAppointmentForm && <form className="entry-form" onSubmit={addAppointment}><label>عنوان قرار<input required value={appointmentDraft.title} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, title: e.target.value })} /></label><label>پزشک / مرکز<input value={appointmentDraft.clinician} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, clinician: e.target.value })} /></label><label>تاریخ و زمان<input required type="datetime-local" value={appointmentDraft.startsAt} onChange={(e) => setAppointmentDraft({ ...appointmentDraft, startsAt: e.target.value })} /></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowAppointmentForm(false)}>انصراف</button><button className="primary-button">ثبت قرار</button></div></form>}
          {appointments.length === 0 ? <EmptyState title="قراری ثبت نشده" text="قرارهای آینده اینجا نمایش داده می‌شوند؛ اعلان مستقل قرارها هنوز فعال نیست." /> : appointments.map((item) => <div className="list-row" key={item.id}><span className="list-icon">▦</span><div><strong>{item.title}</strong><small>{item.clinician} · {formatDate(item.startsAt)}</small></div><button className="text-button danger-text" onClick={() => void removeAppointment(item.id)}>حذف</button></div>)}
        </section>}

        {section === 'measurements' && <section className="panel full-panel"><div className="panel-heading"><div><span className="eyebrow">روندهای شخصی</span><h3>اندازه‌گیری‌ها</h3></div><button className="primary-button" onClick={() => setShowMeasurementForm(true)}>＋ ثبت اندازه‌گیری</button></div>
          {showMeasurementForm && <form className="entry-form" onSubmit={addMeasurement}><label>نوع اندازه‌گیری<input required value={measurementDraft.kind} onChange={(e) => setMeasurementDraft({ ...measurementDraft, kind: e.target.value })} placeholder="مثلاً فشار خون" /></label><label>مقدار<input required value={measurementDraft.value} onChange={(e) => setMeasurementDraft({ ...measurementDraft, value: e.target.value })} /></label><label>واحد<input required value={measurementDraft.unit} onChange={(e) => setMeasurementDraft({ ...measurementDraft, unit: e.target.value })} /></label><div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowMeasurementForm(false)}>انصراف</button><button className="primary-button">ثبت اندازه‌گیری</button></div></form>}
          {measurements.length === 0 ? <EmptyState title="اندازه‌گیری‌ای ثبت نشده" text="با ثبت اندازه‌گیری، سوابق اینجا و در گزارش‌ها نمایش داده می‌شوند؛ تفسیر پزشکی انجام نمی‌شود." /> : measurements.map((item) => <div className="list-row" key={item.id}><span className="list-icon">⌁</span><div><strong>{item.kind}: {item.value} {item.unit}</strong><small>{formatDate(item.measuredAt)}</small></div><button className="text-button danger-text" onClick={() => void removeMeasurement(item.id)}>حذف</button></div>)}
        </section>}

        {section === 'documents' && <DocumentsPanel userId={user?.id} configured={configured} />}
        {section === 'conditions' && <ConditionsPanel userId={user?.id} configured={configured} />}
        {section === 'reports' && <ReportsPanel medications={medications} occurrences={occurrences} events={events} measurements={measurements} />}
        {section === 'assistant' && <AssistantPanel userId={user?.id} configured={configured} />}
        {section === 'sharing' && <CaregiverPanel userId={user?.id} configured={configured} />}
        {section === 'shared' && <SharedCarePanel userId={user?.id} configured={configured} />}
        {section === 'settings' && <section className="panel full-panel"><span className="eyebrow">حساب و ترجیحات</span><h3>تنظیمات و حریم خصوصی</h3><div className="settings-group"><div><strong>اعلان‌های مرورگر</strong><p>برای یادآوری‌های عمومی برنامه. متن اعلان شامل نام دارو یا اطلاعات حساس نیست. ساعت سکوت اختیاری است.</p></div><div className="quiet-hours"><label>شروع ساعت سکوت<input type="time" value={quietStart} onChange={(event) => setQuietStart(event.target.value)} /></label><label>پایان ساعت سکوت<input type="time" value={quietEnd} onChange={(event) => setQuietEnd(event.target.value)} /></label></div><div className="form-actions"><button className="primary-button" disabled={pushBusy || !configured || !user} onClick={() => void updatePushNotifications(true)}>فعال‌سازی اعلان‌ها</button><button className="secondary-button" disabled={pushBusy || !configured || !user} onClick={() => void updatePushNotifications(false)}>غیرفعال‌سازی</button></div>{pushMessage && <p className="settings-feedback" role="status">{pushMessage}</p>}</div><div className="settings-group"><strong>حساب کاربری</strong><p>{user?.email ?? 'حساب هنوز متصل نشده است.'}</p>{user && <button className="secondary-button" onClick={() => void signOut()}>خروج امن</button>}</div><div className="settings-group"><strong>حریم خصوصی و قابلیت انتقال داده</strong><p>یک نسخه JSON از سوابق حساب خود دریافت کن. فایل خروجی شامل اطلاعات حساس سلامت و فراداده مدارک است؛ فایل‌های پزشکی را جداگانه از بخش مدارک دانلود کن.</p><button className="secondary-button" disabled={!configured || !user} onClick={() => user && void exportUserHealthData(user.id).catch((error: unknown) => setPushMessage(error instanceof Error ? error.message : 'خروجی اطلاعات انجام نشد.'))}>دریافت خروجی اطلاعات من</button></div><div className="settings-group"><strong>کنترل‌های محافظتی</strong><p>اشتراک‌گذاری با مراقب و پردازش هوش مصنوعی تا تکمیل رضایت آگاهانه، مجوزهای محدود و آزمون‌های امنیتی غیرفعال می‌ماند.</p></div><div className="settings-group danger-zone"><strong>حذف حساب و داده‌ها</strong><p>این کار دائمی است. فایل‌های خصوصی ابتدا حذف می‌شوند و سپس حساب و سوابق وابسته پاک می‌شوند. برای جلوگیری از حذف تصادفی، ورود مجدد در ۱۵ دقیقه اخیر، تأیید عبارت و واردکردن ایمیل حساب لازم است.</p><label>برای تأیید، بنویس: حذف حساب من<input value={deletePhrase} onChange={(event) => setDeletePhrase(event.target.value)} placeholder="حذف حساب من" /></label><label>ایمیل حساب را دوباره وارد کن<input type="email" value={deleteEmail} onChange={(event) => setDeleteEmail(event.target.value)} placeholder={user?.email ?? 'ایمیل حساب'} /></label><button className="danger-button" disabled={!user?.email || deleteBusy || deletePhrase !== 'حذف حساب من' || deleteEmail.trim().toLowerCase() !== user.email.toLowerCase()} onClick={() => void deleteAccount()}>{deleteBusy ? 'در حال حذف…' : 'حذف دائمی حساب من'}</button></div></section>}
        <footer className="app-footer"><span>Wanger MedTrack</span><span>ابزار سازمان‌دهی اطلاعات، نه جایگزین مراقبت پزشکی</span></footer>
      </section>
    </main>
  );
}

function Stat({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <article className="stat-card"><span>{label}</span><strong>{value.toLocaleString('fa-IR')}</strong><small>{detail}</small></article>;
}

function EmptyState({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><span className="empty-mark">＋</span><strong>{title}</strong><p>{text}</p>{action && onAction && <button className="text-button" onClick={onAction}>{action}</button>}</div>;
}

function MedicationRow({ medication, occurrences, events, onRecord, onArchive, onEdit }: { medication: Medication; occurrences: DoseOccurrence[]; events: DoseEvent[]; onRecord: (id: string, status: DoseEventStatus) => void; onArchive: (id: string) => void; onEdit: (medication: Medication) => void }) {
  const nextOccurrences = occurrences.slice(0, 2);
  return <div className="medication-row"><div className="med-icon">＋</div><div className="med-info"><strong>{medication.name}</strong><small>{[medication.strength, medication.schedule, medication.instructions].filter(Boolean).join(' · ') || 'دستور ثبت‌شده‌ای وارد نشده'}</small>
    {nextOccurrences.length === 0 ? <span className="dose-state">برای این دارو نوبت زمان‌بندی‌شده‌ای ثبت نشده است.</span> : nextOccurrences.map((occurrence) => {
      const occurrenceEvents = events.filter((event) => event.occurrenceId === occurrence.id);
      const status = getDoseStatus(occurrenceEvents);
      return <div className="dose-occurrence" key={occurrence.id}><span>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: occurrence.timezone }).format(new Date(occurrence.scheduledFor))} · {statusLabel(status)}</span>
        <div className="dose-actions"><button onClick={() => onRecord(occurrence.id, 'taken')} aria-label={`گزارش مصرف برای ${medication.name}`}>مصرف شد</button><button onClick={() => onRecord(occurrence.id, 'skipped')} aria-label={`گزارش عدم مصرف برای ${medication.name}`}>مصرف نشد</button><button onClick={() => onRecord(occurrence.id, 'uncertain')} aria-label={`گزارش وضعیت نامشخص برای ${medication.name}`}>نامشخص</button></div>
      </div>;
    })}
  </div><div className="medication-row-actions"><button className="text-button" onClick={() => onEdit(medication)}>ویرایش</button><button className="text-button danger-text" onClick={() => onArchive(medication.id)} aria-label={`بایگانی ${medication.name}`}>بایگانی</button></div></div>;
}

function statusLabel(status: DoseStatus) {
  return ({ taken: 'مصرف شد', skipped: 'مصرف نشد', uncertain: 'نامشخص', not_recorded: 'ثبت نشده' })[status];
}


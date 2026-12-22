import { useEffect, useState, type FormEvent } from 'react';
import { askAssistant, getAiConsent, setAiConsent } from '../data/ai';
import { buildBlockedAiMessage, buildCrisisMessage, isAllowedAiTask, isCrisisRequest, isProhibitedAiOutput, isProhibitedMedicalRequest } from '../domain/ai-safety';

export default function AssistantPanel({ userId, configured }: { userId?: string; configured: boolean }) {
  const [consent, setConsent] = useState(false);
  const [loadingConsent, setLoadingConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [task, setTask] = useState('explain_term');
  const [prompt, setPrompt] = useState('');
  const [context, setContext] = useState('');
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId || !configured) { setLoadingConsent(false); return; }
    let active = true;
    void getAiConsent(userId).then((enabled) => { if (active) setConsent(enabled); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'خواندن تنظیم رضایت انجام نشد.'); })
      .finally(() => { if (active) setLoadingConsent(false); });
    return () => { active = false; };
  }, [userId, configured]);

  async function changeConsent(enabled: boolean) {
    if (!userId) return;
    setBusy(true);
    setError('');
    try {
      await setAiConsent(userId, enabled);
      setConsent(enabled);
      setAnswer('');
      setNotice('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ذخیره رضایت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim()) return;
    if (isCrisisRequest(prompt)) {
      setError(buildCrisisMessage());
      return;
    }
    if (!consent) return;
    if (!isAllowedAiTask(task)) {
      setError('این نوع درخواست پشتیبانی نمی‌شود.');
      return;
    }
    if (isProhibitedMedicalRequest(prompt)) {
      setError(buildBlockedAiMessage(prompt));
      return;
    }
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const result = await askAssistant(task, prompt, context);
      setAnswer(isProhibitedAiOutput(result.answer) ? buildBlockedAiMessage(prompt) : result.answer);
      setNotice(result.notice);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'درخواست دستیار انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (!configured || !userId) {
    return <section className="panel full-panel"><h3>دستیار اطلاعاتی</h3><div className="empty-state"><strong>اتصال امن لازم است</strong><p>دستیار تا راه‌اندازی حساب و درگاه امن سرور فعال نمی‌شود.</p></div></section>;
  }

  return <section className="panel full-panel">
    <span className="eyebrow">ابزار توضیح و سازمان‌دهی</span>
    <h3>دستیار اطلاعاتی</h3>
    <div className="ai-safety-note"><strong>محدوده استفاده:</strong> توضیح اصطلاحات عمومی، خلاصه‌سازی متن انتخابی و آماده‌کردن پرسش برای پزشک. تشخیص، تجویز، تغییر دوز و راهنمایی درباره دوز فراموش‌شده ممنوع است.</div>
    <label className="consent-toggle"><input type="checkbox" checked={consent} disabled={busy || loadingConsent} onChange={(event) => void changeConsent(event.target.checked)} /><span>می‌پذیرم فقط متنی را که خودم وارد می‌کنم برای پردازش به ارائه‌دهنده هوش مصنوعی پیکربندی‌شده ارسال شود. هیچ سابقه‌ای خودکار به اشتراک گذاشته نمی‌شود. فقط پس از اعلام نام ارائه‌دهنده و شرایط نگهداری در اطلاعیه حریم خصوصی این گزینه را فعال کن.</span></label>
    {loadingConsent && <p className="muted">در حال بررسی رضایت…</p>}
    {consent && <form className="entry-form ai-form" onSubmit={submit}>
      <label>نوع درخواست<select value={task} onChange={(event) => setTask(event.target.value)}><option value="explain_term">توضیح اصطلاح</option><option value="summarize_record">خلاصه‌سازی متن</option><option value="prepare_questions">آماده‌سازی پرسش برای پزشک</option><option value="organize_information">مرتب‌سازی اطلاعات</option></select></label>
      <label>درخواست<textarea required rows={3} maxLength={3000} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="درخواستت را بدون درخواست تشخیص یا تصمیم درمانی بنویس." /></label>
      <label className="wide-field">متن یا زمینه انتخابی (اختیاری)<textarea rows={5} maxLength={8000} value={context} onChange={(event) => setContext(event.target.value)} placeholder="فقط متنی را وارد کن که آگاهانه می‌خواهی پردازش شود." /></label>
      <div className="form-actions"><button className="primary-button" disabled={busy || !prompt.trim()}>{busy ? 'در حال پردازش…' : 'ارسال درخواست'}</button></div>
    </form>}
    {error && <p className="data-error" role="alert">{error}</p>}
    {answer && <div className="ai-answer"><strong>پاسخ</strong><p>{answer}</p><small>{notice}</small></div>}
    {!consent && <p className="muted">پردازش هوش مصنوعی خاموش است. فعال‌سازی نیازمند رضایت صریح است و هر زمان می‌توان آن را لغو کرد.</p>}
  </section>;
}

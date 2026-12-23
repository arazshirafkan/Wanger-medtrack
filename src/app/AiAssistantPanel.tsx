import { useEffect, useState, type FormEvent } from 'react';
import { askAiAssistant, getAiEnabled, type AiRequest } from '../data/ai';

type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string; blocked?: boolean };

export default function AiAssistantPanel({ userId, onOpenSettings }: { userId: string; onOpenSettings: () => void }) {
  const [enabled, setEnabled] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [task, setTask] = useState<AiRequest['task']>('explain_term');
  const [message, setMessage] = useState('');
  const [selectedContext, setSelectedContext] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void getAiEnabled(userId).then((value) => {
      if (active) setEnabled(value);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'بررسی تنظیم AI انجام نشد.');
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || busy) return;
    const prompt = message.trim();
    const context = selectedContext.trim();
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'user', text: prompt }]);
    setMessage('');
    setBusy(true);
    setError('');
    try {
      const history: Array<{ role: 'user' | 'assistant'; text: string }> = [];
      let historyCharacters = 0;
      for (const item of messages.slice(-4).reverse()) {
        if (historyCharacters + item.text.length > 4000) break;
        history.unshift({ role: item.role, text: item.text });
        historyCharacters += item.text.length;
      }
      const reply = await askAiAssistant({
        task,
        message: prompt,
        ...(history.length ? { history } : {}),
        ...(context ? { selectedContext: context } : {}),
      });
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: reply.text,
        blocked: reply.blocked,
      }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دستیار در دسترس نیست.');
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <div className="loading-note" role="status">در حال بررسی رضایت AI…</div>;
  if (!enabled) return (
    <section className="panel full-panel">
      <span className="eyebrow">دستیار هوشمند</span>
      <h3>پردازش AI غیرفعال است</h3>
      <p className="muted">برای ارسال درخواست به ارائه‌دهنده AI، ابتدا باید رضایت پردازش را در تنظیمات حریم خصوصی فعال کنی.</p>
      <button className="primary-button" onClick={onOpenSettings}>رفتن به تنظیمات رضایت</button>
    </section>
  );

  return (
    <section className="panel full-panel ai-panel">
      <span className="eyebrow">دستیار اطلاعات سلامت</span>
      <h3>پرسش، تحلیل و سازمان‌دهی اطلاعات</h3>
      <p className="muted">برای توضیح اصطلاحات عمومی، خلاصه‌سازی یا تحلیل متن انتخابی و آماده‌کردن پرسش برای پزشک. هیچ سابقه‌ای خودکار خوانده نمی‌شود و دستیار تشخیص، تصمیم درمانی یا توصیه دوز ارائه نمی‌کند.</p>
      <div className="ai-task-select">
        <label>نوع درخواست<select value={task} onChange={(event) => setTask(event.target.value as AiRequest['task'])}>
          <option value="explain_term">توضیح اصطلاح پزشکی</option>
          <option value="summarize_selected_context">خلاصه‌سازی متن انتخابی</option>
          <option value="analyze_selected_context">تحلیل متن و اطلاعات انتخابی</option>
          <option value="prepare_clinician_questions">آماده‌کردن پرسش برای پزشک</option>
        </select></label>
      </div>
      <label className="ai-context-label">زمینه انتخابی (اختیاری)<textarea rows={3} value={selectedContext} onChange={(event) => setSelectedContext(event.target.value)} maxLength={5000} placeholder="فقط متنی را وارد کن که آگاهانه می‌خواهی برای پردازش ارسال شود." /></label>
      <div className="ai-messages" aria-live="polite">
        {messages.map((item) => <article key={item.id} className={item.role === 'user' ? 'ai-message user-message' : 'ai-message assistant-message'}>
          <strong>{item.role === 'user' ? 'درخواست تو' : item.blocked ? 'محدودیت ایمنی' : 'دستیار'}</strong>
          <p>{item.text}</p>
        </article>)}
        {busy && <p className="loading-note" role="status">در حال آماده‌سازی پاسخ…</p>}
      </div>
      <form className="ai-compose" onSubmit={submit}>
        <label>پیام<input value={message} onChange={(event) => setMessage(event.target.value)} maxLength={2000} placeholder="سؤالت را بنویس…" /></label>
        <button className="primary-button" disabled={busy || !message.trim()}>ارسال درخواست</button>
      </form>
      {error && <p className="data-error" role="alert">{error}</p>}
      <small className="settings-footnote">این گفتگو فقط در حافظه همین صفحه نگه داشته می‌شود؛ حداکثر ۴ پیام قبلی همراه درخواست بعدی ارسال می‌شوند و در سرور برنامه ذخیره نمی‌شوند. از واردکردن اطلاعاتی که قصد ارسال آن را نداری خودداری کن. سقف مصرف برای هر حساب ۱۵ درخواست در ساعت و ۵۰ درخواست در روز است؛ سقف سراسری نیز برای کنترل هزینه فعال است.</small>
    </section>
  );
}

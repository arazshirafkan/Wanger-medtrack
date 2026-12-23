import { useEffect, useState } from 'react';
import { getAiEnabled, setAiEnabled } from '../data/ai';

export default function AiConsentSettings({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void getAiEnabled(userId).then((value) => {
      if (active) setEnabled(value);
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'وضعیت رضایت AI بارگذاری نشد.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function toggle() {
    if (!enabled && !window.confirm('با فعال‌سازی، متن درخواست، حداکثر ۴ پیام قبلی همین صفحه و زمینه‌ای که خودت انتخاب می‌کنی برای پردازش به OpenAI ارسال می‌شوند. هیچ سابقه سلامت خودکار واکشی نمی‌شود. ادامه می‌دهی؟')) return;
    setBusy(true);
    setMessage('');
    try {
      await setAiEnabled(userId, !enabled);
      setEnabled(!enabled);
      setMessage(!enabled ? 'رضایت پردازش AI فعال شد.' : 'رضایت پردازش AI غیرفعال شد.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیره تنظیم رضایت انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel full-panel ai-consent-panel">
      <span className="eyebrow">حریم خصوصی هوش مصنوعی</span>
      <h3>پردازش درخواست با AI</h3>
      <p className="muted">در صورت فعال‌سازی، پیام فعلی، حداکثر ۴ پیام قبلی همین صفحه و زمینه‌ای که خودت وارد می‌کنی به OpenAI ارسال می‌شوند. سوابق سلامت به‌صورت خودکار خوانده نمی‌شوند. متن گفتگو در این برنامه ذخیره نمی‌شود؛ فقط فراداده فنی درخواست برای امنیت و محدودیت نرخ ثبت می‌شود. پردازش تابع شرایط و سیاست داده API ارائه‌دهنده نیز هست. محدودیت مصرف: ۱۵ درخواست در ساعت و ۵۰ درخواست در روز برای هر حساب، به‌علاوه سقف سراسری ۵۰۰ درخواست در روز؛ پاسخ نیز حداکثر ۷۰۰ توکن خروجی دارد.</p>
      <div className="settings-row">
        <div><strong>رضایت پردازش AI</strong><small>{enabled ? 'فعال' : 'غیرفعال'}</small></div>
        <button className={enabled ? 'secondary-button' : 'primary-button'} onClick={() => void toggle()} disabled={busy || loading}>
          {busy ? 'در حال ذخیره…' : enabled ? 'لغو رضایت' : 'فعال‌سازی با رضایت'}
        </button>
      </div>
      {message && <p className="settings-message" role="status">{message}</p>}
      <small className="settings-footnote">دستیار برای تشخیص، تجویز، تغییر دوز یا تصمیم درباره نوبت فراموش‌شده طراحی نشده است.</small>
    </section>
  );
}

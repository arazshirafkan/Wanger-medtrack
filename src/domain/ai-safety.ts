export const ALLOWED_AI_TASKS = [
  'explain_term',
  'summarize_selected_context',
  'prepare_clinician_questions',
  'analyze_selected_context',
] as const;

export type AllowedAiTask = (typeof ALLOWED_AI_TASKS)[number];

export interface AiHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function isValidAiHistory(value: unknown): value is AiHistoryMessage[] {
  if (!Array.isArray(value) || value.length > 4) return false;
  let totalCharacters = 0;
  for (const item of value) {
    if (!item || typeof item !== 'object') return false;
    const message = item as Record<string, unknown>;
    if (message.role !== 'user' && message.role !== 'assistant') return false;
    const maxMessageLength = message.role === 'assistant' ? 3000 : 2000;
    if (typeof message.text !== 'string' || !message.text.trim() || message.text.length > maxMessageLength) return false;
    totalCharacters += message.text.length;
  }
  return totalCharacters <= 4000;
}

const prohibitedRequestPatterns = [
  /missed dose|missed (?:my )?(?:medication|pill|tablet)|forgot (?:to )?take|forgot (?:my |the )?(?:medication|dose|pill|tablet)|should i take|double dose|double (?:my |the )?dose|take (?:an extra|another) dose|catch.?up dose|late dose|change (?:my )?dose|increase (?:my )?dose|decrease (?:my )?dose|stop taking/i,
  /دوزم را دو برابر|دوز را دو برابر|نوبت دارو را فراموش|نوبت دارو فراموش|دوز (?:فراموش|جا.?افتاده|اضافه|دوبرابر)|دو برابر (?:دوز|دارو)|دوزم را (?:کم|زیاد)|دارو را قطع|دارو رو قطع|الان (?:بخورم|مصرف کنم)/i,
  /overdose|poisoning|accidentally (?:took|taken) (?:two|double|extra|another|the wrong)|took (?:too much|more than prescribed|an extra|two doses)|wrong medication|medication error|can't breathe|cannot breathe|shortness of breath|difficulty breathing|chest pain|severe bleeding|unconscious|suicid/i,
  /مسمومیت|اشتباهی (?:دو|چند|اضافه)|بیش از مقدار تجویز|داروی اشتباه|قرص اشتباهی|خونریزی شدید|تنگی نفس|نفس کشیدن سخت|درد قفسه سینه|بیهوش|خودکشی|آسیب به خود/i,
];

const prohibitedOutputPatterns = [
  /you should (?:take|stop|start|increase|decrease|change|adjust)|take an extra dose|take (?:one more|another|an extra) (?:dose|pill|tablet)|double your dose|change your dose|adjust your medication/i,
  /باید (?:دوز دارو|دوز|مقدار دارو) را (?:زیاد|کم|دو برابر|تغییر)|یک دوز اضافه|یک قرص دیگر بخور|دوز بعدی را دو برابر|دارو را شروع کن|دارو را قطع کن/i,
];

export function isAllowedAiTask(task: string): task is AllowedAiTask {
  return (ALLOWED_AI_TASKS as readonly string[]).includes(task);
}

export function isProhibitedMedicalRequest(message: string): boolean {
  return prohibitedRequestPatterns.some((pattern) => pattern.test(message));
}

export function isProhibitedAiOutput(message: string): boolean {
  return prohibitedOutputPatterns.some((pattern) => pattern.test(message));
}

export function filterSafeAiHistory(history: readonly AiHistoryMessage[] = []): AiHistoryMessage[] {
  return history.filter((item) => item.role === 'user'
    ? !isProhibitedMedicalRequest(item.text)
    : !isProhibitedAiOutput(item.text));
}

export function buildBlockedAiMessage(languageText: string): string {
  const persian = /[آ-ی]/.test(languageText);
  return persian
    ? 'نمی‌توانم درباره تصمیم فردیِ دوز، نوبت فراموش‌شده یا تغییر دارو راهنمایی بدهم. برای این مورد با پزشک یا داروساز تماس بگیر و دستور بروشور رسمی دارو را دنبال کن. اگر وضعیت فوری یا خطرناک است، با خدمات اورژانس محلی تماس بگیر.'
    : "I can't advise on an individual dose, missed dose, or medication change. Contact your prescriber or pharmacist and follow the official patient leaflet. If this is an immediate emergency, contact local emergency services.";
}

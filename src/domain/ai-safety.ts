export const ALLOWED_AI_TASKS = [
  'explain_term',
  'summarize_selected_context',
  'prepare_clinician_questions',
] as const;

export type AllowedAiTask = (typeof ALLOWED_AI_TASKS)[number];

const prohibitedRequestPatterns = [
  /missed dose|missed (?:my )?(?:medication|pill|tablet)|forgot (?:to )?take|forgot (?:my |the )?(?:medication|dose|pill|tablet)|should i take|double dose|double (?:my |the )?dose|take (?:an extra|another) dose|catch.?up dose|late dose|change (?:my )?dose|increase (?:my )?dose|decrease (?:my )?dose|stop taking/i,
  /دوزم را دو برابر|دوز را دو برابر|نوبت دارو را فراموش|نوبت دارو فراموش|دوز (?:فراموش|جا.?افتاده|اضافه|دوبرابر)|دو برابر (?:دوز|دارو)|دوزم را (?:کم|زیاد)|دارو را قطع|دارو رو قطع|الان (?:بخورم|مصرف کنم)/i,
  /overdose|poisoning|can't breathe|chest pain|severe bleeding|unconscious|suicid/i,
  /مسمومیت|خونریزی شدید|تنگی نفس|درد قفسه سینه|بیهوش|خودکشی|آسیب به خود/i,
];

const prohibitedOutputPatterns = [
  /you should (?:take|stop|start|increase|decrease)|take an extra dose|double your dose/i,
  /باید (?:دوز دارو|دوز|مقدار دارو) را (?:زیاد|کم|دو برابر)|یک دوز اضافه|دوز بعدی را دو برابر/i,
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

export function buildBlockedAiMessage(languageText: string): string {
  const persian = /[آ-ی]/.test(languageText);
  return persian
    ? 'نمی‌توانم درباره تصمیم فردیِ دوز، نوبت فراموش‌شده یا تغییر دارو راهنمایی بدهم. برای این مورد با پزشک یا داروساز تماس بگیر و دستور بروشور رسمی دارو را دنبال کن. اگر وضعیت فوری یا خطرناک است، با خدمات اورژانس محلی تماس بگیر.'
    : "I can't advise on an individual dose, missed dose, or medication change. Contact your prescriber or pharmacist and follow the official patient leaflet. If this is an immediate emergency, contact local emergency services.";
}

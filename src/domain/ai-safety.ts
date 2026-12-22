export const ALLOWED_AI_TASKS = [
  'explain_term',
  'summarize_record',
  'prepare_questions',
  'organize_information',
] as const;

export type AllowedAiTask = (typeof ALLOWED_AI_TASKS)[number];

const prohibitedRequestPatterns = [
  /missed dose|forgot (?:to )?take|forgot (?:my |the )?(?:medication|dose|pill|tablet)|double dose|take another dose|late dose|change (?:my )?dose|increase (?:my )?dose|decrease (?:my )?dose|stop taking|accidentally took (?:two|double|extra|another)|may have taken (?:it )?twice/i,
  /دوزم را دو برابر|دوز را دو برابر|دوز (?:فراموش|جا.?افتاده|اضافه|دوبرابر)|دو برابر (?:دوز|دارو)|دوزم را (?:کم|زیاد)|دارو را قطع|دارو رو قطع|الان (?:بخورم|مصرف کنم)|فراموش کردم (?:دارو|قرص)|دو بار (?:دارو|قرص)/i,
  /overdose|poisoning|can't breathe|shortness of breath|chest pain|severe bleeding|unconscious|suicid/i,
  /مسمومیت|خونریزی شدید|تنگی نفس|درد قفسه سینه|بیهوش|خودکشی|آسیب به خود/i,
];

const prohibitedOutputPatterns = [
  /you should (?:take|stop|start|increase|decrease)|take an extra dose|double your dose|take (?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|mL|units?)|one|two|three|a)\s+(?:tablet|pill|dose)/i,
  /باید (?:دوز|مقدار دارو) را (?:زیاد|کم|دو برابر)|یک دوز اضافه|دوز بعدی را دو برابر|دارو را قطع کن/i,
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

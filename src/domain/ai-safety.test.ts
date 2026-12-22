import { describe, expect, it } from 'vitest';
import {
  buildBlockedAiMessage,
  isAllowedAiTask,
  isProhibitedAiOutput,
  isProhibitedMedicalRequest,
} from './ai-safety';

describe('AI safety boundaries', () => {
  it('allows only the explicitly supported task categories', () => {
    expect(isAllowedAiTask('explain_term')).toBe(true);
    expect(isAllowedAiTask('summarize_record')).toBe(true);
    expect(isAllowedAiTask('organize_information')).toBe(true);
    expect(isAllowedAiTask('diagnose')).toBe(false);
  });

  it('blocks missed-dose and dose-change requests in English and Persian', () => {
    expect(isProhibitedMedicalRequest('I forgot to take my medicine.')).toBe(true);
    expect(isProhibitedMedicalRequest('دوزم را دو برابر کنم؟')).toBe(true);
    expect(isProhibitedMedicalRequest('What does hypertension mean?')).toBe(false);
  });

  it('blocks emergency and self-harm requests from the general assistant path', () => {
    expect(isProhibitedMedicalRequest("I can't breathe")).toBe(true);
    expect(isProhibitedMedicalRequest('آسیب به خود')).toBe(true);
  });

  it('blocks outputs that contain direct dose instructions', () => {
    expect(isProhibitedAiOutput('You should take an extra dose.')).toBe(true);
    expect(isProhibitedAiOutput('Take 10 mg tablet each morning.')).toBe(true);
    expect(isProhibitedAiOutput('این اصطلاح به معنی فشار خون بالاست.')).toBe(false);
  });

  it('returns a language-matched safe boundary message', () => {
    expect(buildBlockedAiMessage('سؤال درباره دوز')).toContain('پزشک یا داروساز');
    expect(buildBlockedAiMessage('missed dose')).toContain('prescriber or pharmacist');
  });
});

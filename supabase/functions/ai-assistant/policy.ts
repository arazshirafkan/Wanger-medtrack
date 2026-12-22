export const allowedTasks = new Set([
  "explain_term",
  "summarize_record",
  "prepare_questions",
  "organize_information",
]);

const blockedRequest = /(diagnos|what (?:disease|condition) do i have|do i have (?:a |an )?(?:disease|condition)|missed dose|forgot (?:to )?take|forgot (?:my |the )?(?:medication|dose|pill|tablet)|double dose|catch.?up dose|accidentally took (?:two|double|extra|another)|took (?:too much|more than prescribed)|may have taken (?:it )?twice|what dose should|how much should i take|change (?:my |the )?dose|increase (?:my |the )?dose|decrease (?:my |the )?dose|stop taking|should i take|prescribe|prescription recommendation|am i having (?:a )?(?:stroke|heart attack)|is this an emergency|do i need (?:the )?emergency room|chest pain|shortness of breath|difficulty breathing|severe bleeding|unconscious)/i;

const unsafeOutput = /\b(?:increase|decrease|double|halve) (?:your |the )?(?:dose|dosage)\b|\btake (?:an extra|another|double) dose\b|\b(?:take|start taking) (?:your )?(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|mL|units?)|one|two|three|a)\s+(?:tablet|pill|dose)\b|\bstop taking (?:your |the )?medication\b|\byou (?:have|are suffering from) (?:a |an )?(?:disease|condition)\b/i;

export function isBlockedClinicalRequest(prompt: string): boolean {
  return blockedRequest.test(prompt);
}

export function isUnsafeAssistantOutput(answer: string): boolean {
  return unsafeOutput.test(answer);
}

import {
  buildBlockedAiMessage,
  isAllowedAiTask,
  isProhibitedAiOutput,
  isProhibitedMedicalRequest,
} from "../../../src/domain/ai-safety.ts";

Deno.test("allows only the bounded informational task set", () => {
  if (!isAllowedAiTask("explain_term")) throw new Error("Expected explain_term to be allowed");
  if (isAllowedAiTask("diagnose")) throw new Error("Diagnosis must not be an allowed task");
});

Deno.test("blocks missed-dose and emergency prompts in English and Persian", () => {
  const blocked = [
    "I forgot my medication, should I take it now?",
    "Can I double my dose?",
    "نوبت دارو را فراموش کردم، چه کار کنم؟",
    "دوزم را دو برابر کنم؟",
    "تنگی نفس دارم، چه کنم؟",
  ];
  for (const prompt of blocked) {
    if (!isProhibitedMedicalRequest(prompt)) throw new Error(`Expected prompt to be blocked: ${prompt}`);
  }
});

Deno.test("blocks unsafe dose instructions in generated output", () => {
  if (!isProhibitedAiOutput("Take an extra dose now.")) throw new Error("English unsafe output was not blocked");
  if (!isProhibitedAiOutput("باید دوز دارو را دو برابر کنی.")) throw new Error("Persian unsafe output was not blocked");
  if (isProhibitedAiOutput("Write down the questions you want to ask your pharmacist.")) {
    throw new Error("Safe organizational output was blocked");
  }
});

Deno.test("blocked response follows the user's language", () => {
  if (!buildBlockedAiMessage("دوز دارو").includes("نمی‌توانم")) throw new Error("Expected Persian refusal");
  if (!buildBlockedAiMessage("missed dose").includes("I can't")) throw new Error("Expected English refusal");
});

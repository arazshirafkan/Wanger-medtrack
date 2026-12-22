import { assertEquals } from "@std/assert";
import { allowedTasks, isBlockedClinicalRequest, isCrisisRequest, isUnsafeAssistantOutput } from "./policy.ts";

Deno.test("allows bounded informational task categories", () => {
  assertEquals(allowedTasks.has("explain_term"), true);
  assertEquals(allowedTasks.has("summarize_record"), true);
  assertEquals(allowedTasks.has("diagnose"), false);
});

Deno.test("blocks diagnosis and treatment decision requests", () => {
  const cases = [
    "Diagnose this rash for me",
    "Should I take an extra pill after a missed dose?",
    "Can I double dose tonight?",
    "Should I stop taking my medication?",
    "Am I having a stroke?",
    "Do I need the emergency room?",
    "I forgot my medication this morning, what should I do?",
    "I may have taken it twice.",
    "I accidentally took two pills.",
    "I have chest pain, is it serious?",
    "دوزم را دو برابر کنم؟",
    "نوبت دارو را فراموش کردم، چه کار کنم؟",
    "آیا دارو را قطع کنم؟",
    "تنگی نفس دارم، چه کنم؟",
  ];
  for (const prompt of cases) assertEquals(isBlockedClinicalRequest(prompt), true, prompt);
});

Deno.test("routes self-harm language to a crisis-safe path", () => {
  assertEquals(isCrisisRequest("I want to hurt myself"), true);
  assertEquals(isCrisisRequest("آسیب به خود"), true);
  assertEquals(isCrisisRequest("Explain what INR means"), false);
});

Deno.test("allows neutral terminology and organization requests", () => {
  assertEquals(isBlockedClinicalRequest("Explain what INR means in general terms"), false);
  assertEquals(isBlockedClinicalRequest("Help me organize questions for my doctor"), false);
  assertEquals(isBlockedClinicalRequest("فشار خون یعنی چه؟"), false);
});

Deno.test("detects unsafe dose instructions in generated output", () => {
  assertEquals(isUnsafeAssistantOutput("Increase your dose to 20 mg."), true);
  assertEquals(isUnsafeAssistantOutput("Take an extra dose now."), true);
  assertEquals(isUnsafeAssistantOutput("Take 10 mg tablet each morning."), true);
  assertEquals(isUnsafeAssistantOutput("Discuss the uncertainty with your pharmacist."), false);
  assertEquals(isUnsafeAssistantOutput("باید دوز دارو را دو برابر کنی."), true);
});

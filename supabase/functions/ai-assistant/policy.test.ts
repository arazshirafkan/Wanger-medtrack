import { assertEquals } from "jsr:@std/assert@1";
import { allowedTasks, isBlockedClinicalRequest, isUnsafeAssistantOutput } from "./policy.ts";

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
  ];
  for (const prompt of cases) assertEquals(isBlockedClinicalRequest(prompt), true, prompt);
});

Deno.test("allows neutral terminology and organization requests", () => {
  assertEquals(isBlockedClinicalRequest("Explain what INR means in general terms"), false);
  assertEquals(isBlockedClinicalRequest("Help me organize questions for my doctor"), false);
});

Deno.test("detects unsafe dose instructions in generated output", () => {
  assertEquals(isUnsafeAssistantOutput("Increase your dose to 20 mg."), true);
  assertEquals(isUnsafeAssistantOutput("Take an extra dose now."), true);
  assertEquals(isUnsafeAssistantOutput("Discuss the uncertainty with your pharmacist."), false);
});

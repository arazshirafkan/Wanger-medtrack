import { isAllowedPushEndpoint } from "./policy.ts";

Deno.test("accepts known browser push providers", () => {
  const valid = [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2.notify.windows.com/?token=abc",
  ];
  for (const endpoint of valid) {
    if (!isAllowedPushEndpoint(endpoint)) throw new Error(`Expected endpoint to be allowed: ${endpoint}`);
  }
});

Deno.test("rejects arbitrary and local endpoints", () => {
  const invalid = [
    "http://127.0.0.1:8080/admin",
    "https://localhost/admin",
    "https://169.254.169.254/latest/meta-data",
    "https://attacker.example/push",
    "https://fcm.googleapis.com.attacker.example/push",
    "https://user:pass@fcm.googleapis.com/push",
    "https://fcm.googleapis.com:8443/push",
  ];
  for (const endpoint of invalid) {
    if (isAllowedPushEndpoint(endpoint)) throw new Error(`Expected endpoint to be rejected: ${endpoint}`);
  }
});

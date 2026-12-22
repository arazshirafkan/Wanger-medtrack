import { assertEquals } from "@std/assert";
import { isAllowedPushEndpoint } from "./policy.ts";

Deno.test("allows known HTTPS browser push providers", () => {
  assertEquals(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
  assertEquals(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"), true);
  assertEquals(isAllowedPushEndpoint("https://web.push.apple.com/abc"), true);
});

Deno.test("blocks arbitrary endpoints and SSRF targets", () => {
  assertEquals(isAllowedPushEndpoint("http://127.0.0.1:8080/admin"), false);
  assertEquals(isAllowedPushEndpoint("https://localhost/admin"), false);
  assertEquals(isAllowedPushEndpoint("https://169.254.169.254/latest/meta-data"), false);
  assertEquals(isAllowedPushEndpoint("https://attacker.example/push"), false);
  assertEquals(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.example/push"), false);
  assertEquals(isAllowedPushEndpoint("https://user:pass@fcm.googleapis.com/push"), false);
  assertEquals(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/push"), false);
});

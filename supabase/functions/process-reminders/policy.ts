const allowedHosts = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  "wns.windows.com",
]);

export function isAllowedPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    const windowsHost = url.hostname === "notify.windows.com" || url.hostname.endsWith(".notify.windows.com");
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && (url.port === "" || url.port === "443")
      && (allowedHosts.has(url.hostname.toLowerCase()) || windowsHost);
  } catch {
    return false;
  }
}

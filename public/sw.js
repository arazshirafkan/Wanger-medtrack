/* global self, URL */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'یادآور Wanger MedTrack', body: 'برای بررسی برنامه ثبت‌شده، برنامه را باز کن.' };
  }
  event.waitUntil(self.registration.showNotification(payload.title || 'یادآور Wanger MedTrack', {
    body: payload.body || 'برای بررسی برنامه ثبت‌شده، برنامه را باز کن.',
    icon: './icon.svg',
    badge: './icon.svg',
    tag: payload.tag || 'wanger-medtrack-reminder',
    data: { url: payload.url || self.registration.scope },
    renotify: false,
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || self.registration.scope, self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

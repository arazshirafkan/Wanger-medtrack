/* global self, URL, crypto */
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }

  const title = payload.title || 'وقت دارو';
  const options = {
    body: payload.body || 'زمان نوبت ثبت‌شده مصرف دارو رسیده است.',
    data: {
      url: payload.url || './',
      occurrenceId: payload.occurrence_id || null,
    },
    tag: payload.tag || 'wanger-medtrack-reminder',
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 450],
    timestamp: Number.isFinite(payload.timestamp) ? payload.timestamp : Date.now(),
    actions: [
      { action: 'taken', title: 'خوردم' },
      { action: 'taking', title: 'الان می‌خورم' },
      { action: 'snooze', title: '۵ دقیقه دیگر' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const occurrenceId = event.notification.data?.occurrenceId;
  event.notification.close();

  event.waitUntil((async () => {
    let target;
    try {
      target = new URL(event.notification.data?.url || './', self.registration.scope);
    } catch {
      target = new URL(self.registration.scope);
    }

    // Never let push payloads navigate the service worker to another origin.
    if (target.origin !== self.location.origin) {
      target = new URL(self.registration.scope);
    }

    if (occurrenceId && ['taken', 'taking', 'snooze'].includes(action)) {
      target.searchParams.set('medtrack_action', action);
      target.searchParams.set('occurrence_id', occurrenceId);
      target.searchParams.set('action_id', crypto.randomUUID());
    } else if (occurrenceId) {
      // The app provides all three choices when a platform hides notification actions.
      target.searchParams.set('medtrack_prompt', '1');
      target.searchParams.set('occurrence_id', occurrenceId);
    }

    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target.href);
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});

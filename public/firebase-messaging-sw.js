/* Service Worker PWA + Push (FCM) — Calc Sistemas (Portal do Contador) */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Mantém a rede como fonte principal e habilita a instalação PWA.
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    const text = event.data ? event.data.text() : '';
    payload = { notification: { title: 'Calc Sistemas', body: text } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'Calc Sistemas';
  const body = notif.body || data.body || 'Você tem uma nova atualização no sistema.';
  const targetUrl =
    data.url ||
    (payload.fcmOptions && payload.fcmOptions.link) ||
    '/?page=dashboard';

  const options = {
    body,
    icon: notif.icon || '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || notif.tag || `calc-notif-${Date.now()}`,
    renotify: true,
    requireInteraction: data.priority === 'high',
    data: {
      url: targetUrl,
      page: data.page || '',
      recordId: data.recordId || '',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/?page=dashboard';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        const absoluteTarget = new URL(targetUrl, self.location.origin).href;
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            if ('navigate' in client && data.url) {
              return client.navigate(absoluteTarget).then(() => client.focus()).catch(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(absoluteTarget);
        }
        return undefined;
      })
  );
});

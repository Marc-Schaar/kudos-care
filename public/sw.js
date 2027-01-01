/*
 * Service Worker von Kudos Care: zeigt Nachrichten an, auch wenn die App zu ist. Mehr nicht, er
 * speichert keine Seiten zwischen. Angemeldet wird er erst, wenn jemand Nachrichten einschaltet
 * (`shared/services/device-notices`). Die Nachricht baut der Server (`app_notifications`).
 */

const START = '/app/dashboard';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function read(data) {
  try {
    return data?.json() ?? {};
  } catch {
    return {};
  }
}

self.addEventListener('push', (event) => {
  const message = read(event.data);
  // Jede Nachricht muss etwas zeigen, sonst entzieht der Browser die Erlaubnis.
  event.waitUntil(
    self.registration.showNotification(message.title || 'Kudos Care', {
      body: message.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      // Eine neue ersetzt die von gestern.
      tag: 'kudos-daily',
      data: { path: message.path },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const asked = event.notification.data?.path;
  const path = typeof asked === 'string' && asked.startsWith('/app/') ? asked : START;
  event.waitUntil(open(path));
});

async function open(path) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const running = windows[0];
  if (!running) return self.clients.openWindow(path);
  // Die App wechselt selbst die Seite, ohne neu zu laden; mitten in einer Fahrt bleibt sie stehen.
  running.postMessage({ type: 'kudos-open', path });
  return running.focus();
}

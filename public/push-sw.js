/* LiftLog: Mitteilung bei Pausenende vom Push-Server (push/). Der Service Worker lädt diese Datei per importScripts. */
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = {};
  }
  // iOS verlangt zu jedem Push eine sichtbare Mitteilung
  event.waitUntil(
    self.registration.showNotification(d.title || 'LiftLog', {
      body: d.body || '',
      tag: d.tag || 'liftlog',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (wins.length) return wins[0].focus();
      return self.clients.openWindow(self.registration.scope);
    })(),
  );
});

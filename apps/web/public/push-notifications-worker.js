self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('Watch Together', {
    body: 'You have a new notification.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'watch-together-notification',
    renotify: false,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = new URL('/notifications', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        try {
          const navigated = await existing.navigate(destination);
          return (navigated ?? existing).focus();
        } catch {
          return existing.focus();
        }
      }
      return self.clients.openWindow(destination);
    }),
  );
});

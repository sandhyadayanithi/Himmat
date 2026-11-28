const CACHE_NAME = 'hershield-shell-v3';
const SHELL_URLS = ['/auth', '/dashboard', '/contacts', '/profile', '/manifest.json', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Do not intercept Next.js static assets, HMR, hot updates, or API routes
  if (url.pathname.startsWith('/_next/') || url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

// Appwrite Push Notifications & Web Push event listener
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let title = 'HERShield Emergency Alert';
  let options = {
    body: 'Immediate safety attention required.',
    icon: '/icons/icon.svg',
    badge: '/icons/icon.svg',
    vibrate: [200, 100, 200, 100, 200],
    tag: 'hershield-emergency-alert',
    renotify: true,
    data: {},
  };

  try {
    const payload = event.data.json();
    title = payload.title || payload.name || title;
    options.body = payload.body || payload.message || options.body;
    options.data = payload.data || payload;
  } catch (err) {
    options.body = event.data.text() || options.body;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

// Deep link to dashboard on alert interaction
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const alertUrl = '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/dashboard') && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(alertUrl);
      }
    })
  );
});

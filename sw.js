const cacheName = 'stock-textil-web-v12';
const shell = ['./', './index.html', './styles.css', './bootstrap.mjs', './app.mjs', './android-icons.mjs', './data.mjs', './firebase-config.mjs', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(key => key.startsWith('stock-textil-web-') && key !== cacheName).map(key => caches.delete(key)))
)));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else if (shell.some(path => new URL(path, self.registration.scope).pathname === url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
  }
});
// Service Worker básico para permitir la instalación PWA de Andora Bakery
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Deja pasar todas las peticiones directo a la red (ideal para Supabase siempre actualizado)
  event.respondWith(fetch(event.request));
});

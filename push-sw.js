// Service worker solo para las notificaciones de Pompis (no cachea nada de la app).
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  var datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch (e) {
    datos = { cuerpo: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo || 'Pompis', {
      body: datos.cuerpo || 'Hay novedades de precio en Pompis.',
      icon: '/icons/Icon-192.png',
      badge: '/icons/Icon-192.png',
      tag: 'pompis-precio',
      data: { url: datos.url || '/' }
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var ruta = (event.notification.data && event.notification.data.url) || '/';
  var destino = new URL(ruta, self.location.origin).href;
  event.waitUntil(self.clients.openWindow(destino));
});

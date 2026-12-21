/* Service Worker: Offline-Cache und Push. Der Server schickt nur "am" oder "pm";
   was in der Benachrichtigung steht, wird hier aus den lokalen Daten berechnet. */
importScripts('plan.js', 'store.js');

var CACHE = 'hautplan-v2';
var SHELL = ['./', 'index.html', 'app.css', 'app.js', 'plan.js', 'store.js', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.indexOf('/api/') >= 0) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () {
    return caches.match(e.request).then(function (r) { return r || caches.match('index.html'); });
  }));
});

self.addEventListener('push', function (e) {
  var slot = 'pm';
  try { slot = (e.data && e.data.json().slot) || slot; } catch (err) { /* leere Nachricht */ }
  e.waitUntil(Store.get('state').catch(function () { return null; }).then(function (st) {
    var msg;
    if (slot === 'test') msg = { title: 'Hautplan', body: 'Die Erinnerungen funktionieren.' };
    else if (st) msg = Plan.slotMessage(st, Plan.fmt(new Date()), slot);
    else msg = { title: 'Hautplan', body: 'Zeit für deine Hautpflege.' };
    // iOS verlangt zu jeder Push-Nachricht eine sichtbare Benachrichtigung.
    return self.registration.showNotification(msg.title, {
      body: msg.body, tag: 'hautplan-' + slot, data: { go: msg.go || 'heute' }, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png'
    });
  }));
});

// Antippen oeffnet die App gleich beim passenden Schritt.
self.addEventListener('notificationclick', function (e) {
  var go = (e.notification.data && e.notification.data.go) || 'heute';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if ('focus' in list[i]) { list[i].postMessage({ go: go }); return list[i].focus(); }
    }
    return self.clients.openWindow('./?go=' + go);
  }));
});

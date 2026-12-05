/* Guarda la app en el celular para abrir sin señal. Firebase guarda los datos aparte (también sin señal). */
const CACHE = 'eurotrip-1.0.1';
const ARCHIVOS = ['./', './index.html', './app.css', './app.js', './config.js', './manifest.webmanifest', './icono-192.png', './icono-512.png', './icono-180.png', './favicon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('eurotrip-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin !== location.origin) {             // tipografías y Firebase: red primero, si no hay señal lo guardado
    if (/fonts\.(googleapis|gstatic)\.com|gstatic\.com\/firebasejs/.test(u.href))
      e.respondWith(caches.open(CACHE).then(c => fetch(e.request).then(r => { c.put(e.request, r.clone()); return r; }).catch(() => c.match(e.request))));
    return;
  }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(x => { const c2 = x.clone(); caches.open(CACHE).then(c => c.put(e.request, c2)); return x; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});

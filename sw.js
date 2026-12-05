/* Guarda la app en el celular para abrir sin señal. Firebase guarda los datos aparte (también sin señal). */
const CACHE = 'eurotrip-1.0.0';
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
  e.respondWith(caches.match(e.request).then(r => { const red = fetch(e.request).then(x => { caches.open(CACHE).then(c => c.put(e.request, x.clone())); return x; }).catch(() => r || caches.match('./index.html')); return r || red; }));
});

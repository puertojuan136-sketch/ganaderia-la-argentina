// Service worker: guarda la app en el celular para que abra sin internet.
// Al publicar cambios, suba el número de VERSION para que los celulares se actualicen.
const VERSION = 'v2';
const CACHE = 'ganaderia-' + VERSION;
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './datos.js',
  './db.js',
  './logica.js',
  './fechas.js',
  './ejemplo.js',
  './nube.js',
  './nube-config.js',
  './carpeta.js',
  './logo.js',
  './icons/logo.svg',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('ganaderia-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', e => {
  if (e.data === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(resp => {
      if (resp.ok) {
        const copia = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
      }
      return resp;
    }).catch(() => (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))),
  );
});

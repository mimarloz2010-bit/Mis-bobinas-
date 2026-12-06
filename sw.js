/* =========================================================
   SERVICE WORKER — sw.js
   Es un pequeño programa que el navegador ejecuta "por detrás".
   Guarda una copia de los archivos de la web (caché) para que
   funcione aunque no haya internet.

   Estrategia "primero la red":
     - Si hay internet, descarga la versión más nueva (y la guarda).
     - Si no hay internet, usa la copia guardada.
   Así, mientras programas, siempre ves tus últimos cambios.
   ========================================================= */

// Si cambias la lista de archivos, sube el número (v2, v3...)
const CACHE = 'mis-bobinas-v4';

const ARCHIVOS = [
  './',
  './index.html',
  './style.css',
  './config.js',
  './app.js',
  './pedidos.js',
  './nube.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'
];

// 1) INSTALAR: guardamos los archivos en la caché
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ARCHIVOS))
  );
  self.skipWaiting(); // activar la versión nueva sin esperar
});

// 2) ACTIVAR: borramos cachés de versiones antiguas
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then(nombres => Promise.all(
      nombres.filter(n => n !== CACHE).map(n => caches.delete(n))
    ))
  );
  self.clients.claim();
});

// 3) PEDIR ARCHIVOS: primero la red, si falla, la caché
self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;

  // MUY IMPORTANTE: solo guardamos copia de NUESTROS archivos y de las
  // librerías de jsDelivr. Lo que viene de Supabase (tus datos privados)
  // no se toca: va directo de la red, sin copias.
  const url = new URL(evento.request.url);
  if (url.origin !== self.location.origin && url.hostname !== 'cdn.jsdelivr.net') return;

  evento.respondWith(
    fetch(evento.request)
      .then(respuesta => {
        // Guardamos una copia de lo que ha llegado bien
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE).then(cache => cache.put(evento.request, copia));
        }
        return respuesta;
      })
      .catch(() =>
        // ignoreSearch: "index.html?b=3" usa la copia de "index.html"
        caches.match(evento.request, { ignoreSearch: true })
      )
  );
});

// Service worker de MotivFit : l'app s'ouvre même sans réseau.
// Incrémenter CACHE_NAME à chaque livraison.
const CACHE_NAME = 'motivfit-v24';
// Photos d'exercices (GitHub) : cache à part, gardé d'une version à l'autre (mêmes noms dans js/photos.js).
const CACHE_PHOTOS = 'motivfit-photos';
const ORIGINE_PHOTOS = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/';
const FICHIERS = ['./', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/modele.js', './js/catalogue.js', './js/seance.js', './js/corps.js', './js/sauvegarde.js', './js/db.js',
  './js/deroule.js', './js/sons.js', './js/seance-en-cours.js', './js/musique.js', './js/musique-db.js', './js/progres.js', './js/planning.js', './js/proposer.js', './js/programmes.js', './js/ressenti.js', './js/photos.js', './js/fit.js', './sons/coach-thierry.mp3', './sons/coach-severine.mp3',
  './icones/icone-192.png', './icones/apple-touch-icon.png',
  // Bibliothèque d'exercices (photos : cache à part ci-dessous).
  './donnees/index.json', ...['abdos', 'barres-dips', 'bras', 'complements', 'corps-entier', 'dos', 'epaules', 'espalier', 'jambes', 'mobilite', 'poitrine']
    .map((z) => `./donnees/exercices-${z}.json`)];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(FICHIERS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('motivfit-') && k !== CACHE_NAME && k !== CACHE_PHOTOS).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Réseau d'abord (mises à jour immédiates), cache en secours hors ligne.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (e.request.url.startsWith(ORIGINE_PHOTOS)) { e.respondWith(photo(e.request.url)); return; }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copie = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});

// Photo : le cache d'abord (elle ne change jamais), sinon le réseau en mode CORS (GitHub le permet) et on la garde.
async function photo(url) {
  const cache = await caches.open(CACHE_PHOTOS);
  const gardee = await cache.match(url);
  if (gardee) return gardee;
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) await cache.put(url, r.clone());
  return r;
}

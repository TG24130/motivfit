// Photos d'exercices hors ligne : elles viennent de free-exercise-db (GitHub) ; le service worker (sw.js) les garde
// dans un cache à part, conservé d'une version à l'autre. Logique pure ici (testée avec node --test).
export const CACHE_PHOTOS = 'motivfit-photos';      // même nom dans sw.js
export const ORIGINE_PHOTOS = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/'; // idem

export const estPhoto = (url) => String(url ?? '').startsWith(ORIGINE_PHOTOS);

// Photos des exercices de toutes les séances données (sans doublon), dans l'ordre des séances.
// `parId` : Map id → exercice de la bibliothèque ({ images: [...] }).
export function photosDesSeances(seances, parId) {
  const vues = new Set();
  for (const s of seances || []) {
    for (const x of s?.series || []) {
      for (const e of x?.exercices || []) {
        for (const u of parId?.get(e?.id)?.images || []) if (estPhoto(u)) vues.add(u);
      }
    }
  }
  return [...vues];
}

// Toutes les photos de la bibliothèque.
export function toutesLesPhotos(exercices) {
  const vues = new Set();
  for (const e of exercices || []) for (const u of e?.images || []) if (estPhoto(u)) vues.add(u);
  return [...vues];
}

// Taille approximative à télécharger (environ 50 Ko par photo), en Mo arrondis.
export const moEstimes = (n) => Math.max(1, Math.round(n * 0.05));

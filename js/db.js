// Stockage sur le téléphone (IndexedDB) : un seul document « etat ».
// « ?ecrans » dans l'adresse : base à part pour les tests d'écrans (tests/ecrans.html), sans toucher aux vraies données.
export const NOM_BASE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('ecrans') ? 'motivfit-ecrans' : 'motivfit';
const MAGASIN = 'donnees';
const CLE = 'etat';

let basePromise = null;
function base() {
  if (!basePromise) {
    basePromise = new Promise((ok, ko) => {
      const r = indexedDB.open(NOM_BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }
  return basePromise;
}

export async function charger() {
  const db = await base();
  return new Promise((ok, ko) => {
    const r = db.transaction(MAGASIN).objectStore(MAGASIN).get(CLE);
    r.onsuccess = () => ok(r.result || null);
    r.onerror = () => ko(r.error);
  });
}

export async function enregistrer(etat) {
  const db = await base();
  return new Promise((ok, ko) => {
    const t = db.transaction(MAGASIN, 'readwrite');
    t.objectStore(MAGASIN).put(etat, CLE);
    t.oncomplete = () => ok();
    t.onerror = () => ko(t.error);
  });
}

// Demande à iOS de ne pas effacer les données en cas de manque de place.
export async function protegerStockage() {
  try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; }
  catch { return false; }
}

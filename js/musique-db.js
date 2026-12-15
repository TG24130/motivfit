// Nos MP3, gardés sur le téléphone (IndexedDB), par profil. Trop gros pour l'export JSON : ils n'y sont pas.
// Base « motivfit-musique », magasin « morceaux » : { id: 'profil/nom', profil, nom, blob, taille, ajouteLe }.
const NOM_BASE = 'motivfit-musique';
const MAGASIN = 'morceaux';
const DRAPEAU_REPRISE = 'motivfit-mf-son-repris';

let basePromise = null;
function base() {
  basePromise ??= new Promise((ok, ko) => {
    const r = indexedDB.open(NOM_BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, { keyPath: 'id' }).createIndex('profil', 'profil');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { basePromise = null; ko(r.error); };
  });
  return basePromise;
}

const requete = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

export async function morceauxDe(profil) {
  const db = await base();
  const l = await requete(db.transaction(MAGASIN).objectStore(MAGASIN).index('profil').getAll(profil));
  return l.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

// Garde un fichier ; rejette avec QuotaExceededError si le téléphone refuse la place.
export async function ajouter(profil, fichier) {
  const db = await base();
  return new Promise((ok, ko) => {
    const t = db.transaction(MAGASIN, 'readwrite');
    t.objectStore(MAGASIN).put({ id: `${profil}/${fichier.name}`, profil, nom: fichier.name, blob: fichier, taille: fichier.size, ajouteLe: new Date().toISOString() });
    t.oncomplete = () => ok();
    t.onerror = () => ko(t.error);
    t.onabort = () => ko(t.error);
  });
}

export async function supprimer(id) {
  const db = await base();
  return new Promise((ok, ko) => {
    const t = db.transaction(MAGASIN, 'readwrite');
    t.objectStore(MAGASIN).delete(id);
    t.oncomplete = () => ok();
    t.onerror = () => ko(t.error);
  });
}

// Une seule fois par téléphone : copie les MP3 de la page test-son (base « mf-son », commune) dans le profil actif.
// La base « mf-son » n'est pas effacée (la page test-son s'en sert encore).
export async function reprendreAnciens(profil, max) {
  try { if (localStorage.getItem(DRAPEAU_REPRISE)) return 0; } catch { return 0; }
  const anciens = await new Promise((ok) => {
    const r = indexedDB.open('mf-son', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('mp3', { keyPath: 'name' });
    r.onerror = () => ok(null);
    r.onsuccess = () => {
      const db = r.result;
      try {
        const q = db.transaction('mp3').objectStore('mp3').getAll();
        q.onsuccess = () => { db.close(); ok(q.result || []); };
        q.onerror = () => { db.close(); ok(null); };
      } catch { db.close(); ok(null); }
    };
  });
  if (!anciens) return 0; // lecture impossible : on réessaiera au prochain lancement
  const deja = new Set((await morceauxDe(profil)).map((m) => m.nom.toLowerCase()));
  let n = 0;
  for (const a of anciens) {
    if (!a?.blob || deja.has(String(a.name).toLowerCase()) || deja.size + n >= max) continue;
    const blob = a.blob instanceof File ? a.blob : new File([a.blob], a.name, { type: a.blob.type || 'audio/mpeg' });
    await ajouter(profil, blob); n++;
  }
  try { localStorage.setItem(DRAPEAU_REPRISE, new Date().toISOString()); } catch { /* rien */ }
  return n;
}

// Place prise et autorisée par le navigateur pour toute l'app (octets), et stockage protégé ou non.
export async function place() {
  const s = navigator.storage;
  const est = s?.estimate ? await s.estimate().catch(() => null) : null;
  const protege = s?.persisted ? await s.persisted().catch(() => false) : false;
  return { prise: est?.usage, autorisee: est?.quota, protege };
}

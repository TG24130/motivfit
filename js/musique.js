// Musique : logique pure (filtre des fichiers, limite de 60 morceaux, ordre de lecture), testée par node --test.
// Le stockage des MP3 est dans js/musique-db.js, la lecture dans js/sons.js.

export const MAX_MORCEAUX = 60;
export const ORDRES = [{ id: 'aleatoire', nom: 'Au hasard' }, { id: 'suite', nom: 'À la suite' }];
// Pas d'accept="audio/*" sur le champ fichier (iPhone grise alors les MP3) : on filtre ici par extension.
const EXTENSIONS = /\.(mp3|m4a|aac|wav|aiff?)$/i;

export const estMorceau = (nom) => EXTENSIONS.test(String(nom || ''));
export const titreMorceau = (nom) => String(nom || '').replace(EXTENSIONS, '').replace(/[_]+/g, ' ').trim() || String(nom || '');
export const ordreValide = (o) => (ORDRES.some((x) => x.id === o) ? o : 'aleatoire');

// Trie les fichiers choisis : ceux à garder, ceux ignorés (pas un son), déjà présents, ou au-delà de la limite.
// existants : noms déjà gardés pour ce profil ; fichiers : [{ name }].
export function trierImports(existants, fichiers, max = MAX_MORCEAUX) {
  const vus = new Set(existants.map((n) => n.toLowerCase()));
  const r = { gardes: [], ignores: [], doublons: [], tropNombreux: [] };
  for (const f of fichiers) {
    const nom = f.name;
    if (!estMorceau(nom)) r.ignores.push(f);
    else if (vus.has(nom.toLowerCase())) r.doublons.push(f);
    else if (vus.size >= max) r.tropNombreux.push(f);
    else { vus.add(nom.toLowerCase()); r.gardes.push(f); }
  }
  return r;
}

// Ordre de lecture : indices 0..n-1, mélangés (Fisher-Yates) ou à la suite à partir de « depart ».
export function ordreLecture(n, ordre = 'aleatoire', hasard = Math.random, depart = 0) {
  const l = Array.from({ length: n }, (_, i) => i);
  if (ordre === 'suite') return n ? [...l.slice(depart % n), ...l.slice(0, depart % n)] : [];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

// Morceau suivant dans la liste ; en fin de liste on recommence (nouveau mélange au hasard, en évitant de rejouer
// tout de suite le dernier morceau). Renvoie { liste, pos }.
export function suivant(liste, pos, ordre = 'aleatoire', hasard = Math.random) {
  if (!liste.length) return { liste, pos: 0 };
  if (pos + 1 < liste.length) return { liste, pos: pos + 1 };
  if (ordre === 'suite' || liste.length < 2) return { liste, pos: 0 };
  const dernier = liste[pos];
  const l = ordreLecture(liste.length, 'aleatoire', hasard);
  if (l[0] === dernier) [l[0], l[1]] = [l[1], l[0]];
  return { liste: l, pos: 0 };
}

export function taille(octets) {
  if (!Number.isFinite(octets) || octets < 0) return '?';
  if (octets >= 1e9) return (octets / 1e9).toFixed(1).replace('.', ',') + ' Go';
  if (octets >= 1e6) return Math.round(octets / 1e6) + ' Mo';
  return Math.max(1, Math.round(octets / 1e3)) + ' ko';
}

// ---------- source de la musique choisie au lancement de la séance ----------
// MotivFit ne pilote pas Spotify ni Deezer (impossible depuis une app web sur iPhone) et ne garde aucun mot de passe :
// on ouvre leur app (déjà connectée sur le téléphone), sur la playlist dont le lien a été collé une fois.
export const SOURCES = [
  { id: 'mp3', nom: 'Mes MP3' },
  { id: 'spotify', nom: 'Spotify' },
  { id: 'deezer', nom: 'Deezer' },
  { id: 'aucune', nom: 'Sans musique' }
];
export const sourceValide = (s) => (SOURCES.some((x) => x.id === s) ? s : 'mp3');

// Lien de playlist collé par l'utilisateur : gardé seulement s'il vient bien du service (sinon chaîne vide).
export function lienValide(source, lien) {
  const t = String(lien || '').trim();
  if (!t) return '';
  try {
    const u = new URL(t);
    const ok = source === 'spotify' ? /(^|\.)spotify\.(com|link)$/.test(u.hostname) : source === 'deezer' ? /(^|\.)deezer\.(com|page\.link)$|^dzr\.page\.link$|^link\.deezer\.com$/.test(u.hostname) : false;
    return ok && u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}

// Adresse qui ouvre l'app sur le téléphone : sur la playlist si on la connaît, sinon l'app à son accueil.
export function lienApp(source, lien = '') {
  const l = lienValide(source, lien);
  if (source === 'spotify') {
    const m = l.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|artist|track)\/([A-Za-z0-9]+)/);
    return m ? `spotify:${m[1]}:${m[2]}` : l || 'spotify:';
  }
  if (source === 'deezer') {
    const m = l.match(/deezer\.com\/(?:[a-z]{2}\/)?(playlist|album|artist|track)\/(\d+)/);
    return m ? `deezer://www.deezer.com/${m[1]}/${m[2]}` : l || 'deezer://';
  }
  return '';
}

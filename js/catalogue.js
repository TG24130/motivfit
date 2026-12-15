// Logique pure du catalogue d'exercices : recherche, filtres, version douce, variantes.
// Aucun accès au DOM ni au réseau ici (testé avec node --test).

// Minuscules sans accents, pour chercher « epaule » comme « Épaule ».
export const normaliser = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Prépare la bibliothèque : index par id + nom normalisé pour la recherche.
export function preparer(exercices) {
  const liste = exercices.map((e) => ({ ...e, _cle: normaliser(e.nom) }))
    .sort((a, b) => a._cle.localeCompare(b._cle));
  return { liste, parId: new Map(liste.map((e) => [e.id, e])) };
}

// Tous les mots tapés doivent apparaître dans le nom (ordre libre, accents ignorés).
export function correspondRecherche(ex, texte) {
  const mots = normaliser(texte).split(/\s+/).filter(Boolean);
  const cle = ex._cle ?? normaliser(ex.nom);
  return mots.every((m) => cle.includes(m));
}

// Faisable si chaque matériel demandé est dans la sélection.
export const faisableAvec = (ex, materiel) => ex.materiel.every((m) => materiel.includes(m));

export const estSensible = (ex, zonesSensibles) => ex.sollicite.some((z) => zonesSensibles.includes(z));

// Filtres : { texte, zones: [], materiel: [] | null, categorie, niveau, doux, zonesSensibles: [] }
// Avec « doux », un exercice qui sollicite une zone sensible est remplacé par son alternative douce
// (si elle passe les autres filtres et n'est pas elle-même sensible), sinon il est caché.
// Renvoie [{ ex, remplace }] où `remplace` est l'exercice d'origine quand on montre sa version douce.
export function filtrer(bib, f = {}) {
  const sens = f.zonesSensibles || [];
  const passe = (e) =>
    (!f.zones?.length || e.zones.some((z) => f.zones.includes(z))) &&
    (!f.materiel || faisableAvec(e, f.materiel)) &&
    (!f.categorie || e.categorie === f.categorie) &&
    (!f.niveau || e.niveau === Number(f.niveau));
  const vus = new Set(), out = [];
  for (const e of bib.liste) {
    if (!passe(e) || !correspondRecherche(e, f.texte)) continue;
    if (f.doux && sens.length && estSensible(e, sens)) {
      const alt = alternativeDouce(bib, e, sens);
      if (alt && passe(alt) && !vus.has(alt.id)) { vus.add(alt.id); out.push({ ex: alt, remplace: e }); }
      continue;
    }
    if (!vus.has(e.id)) { vus.add(e.id); out.push({ ex: e, remplace: null }); }
  }
  return out;
}

// Alternative douce utilisable pour ce profil (null si absente ou elle-même sensible).
export function alternativeDouce(bib, ex, zonesSensibles = []) {
  const alt = ex.alternativeDouce && bib.parId.get(ex.alternativeDouce);
  return alt && !estSensible(alt, zonesSensibles) ? alt : null;
}

// Variantes : même catégorie, même muscle principal, niveau juste en dessous / au-dessus.
// Le matériel disponible est préféré, puis les zones communes.
export function variantes(bib, ex, { materiel = null, max = 3 } = {}) {
  const principal = ex.muscles[0];
  const score = (e) => (materiel && faisableAvec(e, materiel) ? 2 : 0) + (e.zones.some((z) => ex.zones.includes(z)) ? 1 : 0);
  const choisir = (niveau) => bib.liste
    .filter((e) => e.id !== ex.id && e.niveau === niveau && e.categorie === ex.categorie && e.muscles[0] === principal)
    .sort((a, b) => score(b) - score(a))
    .slice(0, max);
  return { faciles: choisir(ex.niveau - 1), difficiles: choisir(ex.niveau + 1) };
}

// Zones sensibles du profil sollicitées par l'exercice.
export const zonesTouchees = (ex, zonesSensibles = []) => ex.sollicite.filter((z) => zonesSensibles.includes(z));

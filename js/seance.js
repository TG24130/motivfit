// Logique pure des séances : une séance = suite de séries enchaînées
// (échauffement → A → B → C → retour au calme). Aucun accès au DOM ici (testé avec node --test).

export const ROLES = [
  { id: 'echauffement', nom: 'Échauffement' },
  { id: 'principale', nom: 'Série' },
  { id: 'retour', nom: 'Retour au calme' }
];

// Formats de série et réglages utilisés par chacun (durées en secondes, sauf `duree` en minutes).
export const FORMATS = [
  { id: 'circuit', nom: 'Circuit', reglages: ['effort', 'repos', 'tours', 'reposTour'] },
  { id: 'series', nom: 'Séries × répétitions', reglages: ['series', 'reps', 'repos', 'charge'] },
  { id: 'tabata', nom: 'Tabata', reglages: ['effort', 'repos', 'tours'] },
  { id: 'duree', nom: 'Durée fixe', reglages: ['duree'] }
];

export const REGLAGES = {
  effort: { nom: 'Effort (s)', min: 5, max: 600 },
  repos: { nom: 'Repos (s)', min: 0, max: 600 },
  tours: { nom: 'Tours', min: 1, max: 20 },
  reposTour: { nom: 'Repos entre tours (s)', min: 0, max: 600 },
  series: { nom: 'Séries', min: 1, max: 10 },
  reps: { nom: 'Répétitions', min: 1, max: 100 },
  duree: { nom: 'Durée (min)', min: 1, max: 120 }
};

const DEFAUTS = {
  circuit: { effort: 40, repos: 20, tours: 3, reposTour: 60 },
  series: { series: 3, reps: 10, repos: 60, charge: '' },
  tabata: { effort: 20, repos: 10, tours: 8 },
  duree: { duree: 5 }
};

export const SECONDES_PAR_REP = 3; // estimation d'une répétition
export const TRANSITION = 30;      // pause entre deux séries de la séance
export const ECHAUFFEMENT_MIN = 300; // 5 min, obligatoire pour le public 50-55 ans

const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function nouvelleSerie(role = 'principale', format = role === 'principale' ? 'circuit' : 'duree', nouvelId = genId) {
  const nom = role === 'echauffement' ? 'Échauffement' : role === 'retour' ? 'Retour au calme' : 'Circuit';
  return { id: nouvelId(), nom, role, format, reglages: { ...DEFAUTS[format] }, exercices: [] };
}

// Modèle prêt à remplir : échauffement 5 min, un circuit, retour au calme.
export function nouvelleSeance(nom = 'Ma séance', nouvelId = genId) {
  const maintenant = new Date().toISOString();
  return { id: nouvelId(), nom, creeLe: maintenant, majLe: maintenant,
    series: [nouvelleSerie('echauffement', 'duree', nouvelId), nouvelleSerie('principale', 'circuit', nouvelId), nouvelleSerie('retour', 'duree', nouvelId)] };
}

// Change le format d'une série en gardant ses exercices ; réglages par défaut du nouveau format.
export function changerFormat(serie, format) {
  if (!DEFAUTS[format] || serie.format === format) return serie;
  return { ...serie, format, reglages: { ...DEFAUTS[format] } };
}

export function dupliquer(seance, nouvelId = genId) {
  const maintenant = new Date().toISOString();
  return { ...structuredClone(seance), id: nouvelId(), nom: `${seance.nom} (copie)`, creeLe: maintenant, majLe: maintenant,
    series: seance.series.map((s) => ({ ...structuredClone(s), id: nouvelId() })) };
}

// Déplace l'élément d'indice i de `delta` places ; renvoie une nouvelle liste.
export function deplacer(liste, i, delta) {
  const j = i + delta;
  if (i < 0 || i >= liste.length || j < 0 || j >= liste.length) return liste;
  const l = [...liste];
  [l[i], l[j]] = [l[j], l[i]];
  return l;
}

// Durée estimée d'une série, en secondes.
export function dureeSerie(s) {
  const r = { ...DEFAUTS[s.format], ...s.reglages };
  const n = s.exercices.length;
  switch (s.format) {
    case 'duree': return r.duree * 60;
    case 'circuit': return n ? r.tours * (n * r.effort + (n - 1) * r.repos) + (r.tours - 1) * r.reposTour : 0;
    case 'tabata': return n ? r.tours * r.effort + (r.tours - 1) * r.repos : 0;
    case 'series': return n ? n * (r.series * r.reps * SECONDES_PAR_REP + (r.series - 1) * r.repos) + (n - 1) * r.repos : 0;
    default: return 0;
  }
}

export function dureeSeance(seance) {
  const actives = seance.series.filter((s) => dureeSerie(s) > 0);
  return actives.reduce((t, s) => t + dureeSerie(s), 0) + Math.max(0, actives.length - 1) * TRANSITION;
}

// « 38 min », « 45 s », « 1 h 05 ».
export function formaterDuree(sec) {
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

// Étiquette de chaque série : 1 pour l'échauffement, A, B, C… pour les séries, 2 pour le retour au calme.
export function etiquettes(seance) {
  let lettre = 0;
  return seance.series.map((s) => s.role === 'echauffement' ? '1' : s.role === 'retour' ? '2' : String.fromCharCode(65 + lettre++ % 26));
}

// Résumé court d'une série : « Circuit 40/20 · 3 tours · 4 exercices ».
export function resumeSerie(s) {
  const r = { ...DEFAUTS[s.format], ...s.reglages }, n = s.exercices.length;
  const nb = n ? `${n} exercice${n > 1 ? 's' : ''}` : 'aucun exercice';
  switch (s.format) {
    case 'circuit': return `Circuit ${r.effort}/${r.repos} · ${r.tours} tour${r.tours > 1 ? 's' : ''} · ${nb}`;
    case 'tabata': return `Tabata ${r.effort}/${r.repos} · ${r.tours} tours · ${nb}`;
    case 'series': return `${r.series}×${r.reps}${r.charge ? ' · ' + r.charge : ''} · repos ${r.repos} s · ${nb}`;
    default: return `Durée fixe ${r.duree} min${n ? ' · ' + nb : ' · guidé'}`;
  }
}

// Avertissements à afficher. `exos` (Map id → exercice) et `zonesSensibles` sont facultatifs.
export function verifier(seance, { exos = null, zonesSensibles = [] } = {}) {
  const av = [];
  const ech = seance.series.filter((s) => s.role === 'echauffement');
  if (!ech.length) av.push({ type: 'echauffement', texte: "Pas d'échauffement : ajoutez-en un de 5 min au début (indispensable après 50 ans)." });
  else {
    if (seance.series[0].role !== 'echauffement') av.push({ type: 'echauffement', texte: "L'échauffement doit être la première série." });
    if (ech.reduce((t, s) => t + dureeSerie(s), 0) < ECHAUFFEMENT_MIN) av.push({ type: 'echauffement', texte: "Échauffement trop court : 5 min au moins." });
  }
  if (!seance.series.some((s) => s.role === 'retour')) av.push({ type: 'retour', texte: 'Pas de retour au calme : quelques minutes d\'étirements aident à récupérer.' });
  const lettres = etiquettes(seance);
  seance.series.forEach((s, i) => {
    if (s.format !== 'duree' && !s.exercices.length) av.push({ type: 'vide', texte: `Série ${lettres[i]} « ${s.nom} » : aucun exercice.` });
  });
  if (exos && zonesSensibles.length) {
    const vus = new Set();
    for (const s of seance.series) for (const e of s.exercices) {
      const ex = exos.get(e.id);
      if (ex && !vus.has(ex.id) && ex.sollicite.some((z) => zonesSensibles.includes(z))) {
        vus.add(ex.id); av.push({ type: 'sensible', texte: `« ${ex.nom} » sollicite une de vos zones sensibles.` });
      }
    }
  }
  return av;
}

const nombre = (v, def, { min, max }) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def; };

// Remet d'aplomb une séance lue (sauvegarde, ancienne version) sans perdre ce qui est valable.
export function normaliserSeance(s) {
  const series = (Array.isArray(s?.series) ? s.series : []).map((x) => {
    const format = DEFAUTS[x?.format] ? x.format : 'circuit';
    const role = ROLES.some((r) => r.id === x?.role) ? x.role : 'principale';
    const reglages = { ...DEFAUTS[format] };
    for (const k of Object.keys(reglages)) {
      if (k === 'charge') reglages.charge = String(x?.reglages?.charge ?? '').slice(0, 40);
      else reglages[k] = nombre(x?.reglages?.[k], reglages[k], REGLAGES[k]);
    }
    const exercices = (Array.isArray(x?.exercices) ? x.exercices : []).filter((e) => e && typeof e.id === 'string')
      .map((e) => ({ id: e.id, detail: String(e.detail ?? '').slice(0, 40) }));
    return { id: String(x?.id || genId()), nom: String(x?.nom || 'Série').slice(0, 40), role, format, reglages, exercices };
  });
  return { id: String(s?.id || genId()), nom: String(s?.nom || 'Ma séance').slice(0, 40), creeLe: s?.creeLe || null, majLe: s?.majLe || null, series };
}

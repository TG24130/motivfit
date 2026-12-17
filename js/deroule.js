// Déroulé d'une séance lancée : file d'étapes effort / repos, minuteur, moments des bips et de la voix.
// Logique pure, sans DOM ni son (testée avec node --test) ; l'écran « Séance en cours » ne fait que l'afficher.
//
// Séquence voulue (définitive) :
// - début d'un effort : voix « GO ! » ;
// - fin d'un effort chronométré : bips 5-4-3-2-1, puis voix « BRAVO ! » ;
// - début d'un repos : l'exercice suivant s'affiche en grand avec un carillon ; bips 5-4-3-2-1, puis « GO ! ».
// Rien d'autre (ni « Repos », ni « Plus que 5 », ni annonce vocale du nom).

import { TRANSITION, etiquettes } from './seance.js';
import { chargeKg } from './progres.js';

export const PREPARATION = 10; // secondes avant le premier effort (le premier exercice s'affiche en grand)
export const DECOMPTE = 5;     // bips 5-4-3-2-1

const DEF = {
  circuit: { effort: 40, repos: 20, tours: 3, reposTour: 60 },
  series: { series: 3, reps: 10, repos: 60, charge: '' },
  tabata: { effort: 20, repos: 10, tours: 8 }
};

// Nombre de tours pour remplir une durée fixe (en secondes) avec des tours de `tour` s séparés de `pause` s.
const toursPourDuree = (fixe, tour, pause) => Math.max(1, Math.round((fixe + pause) / (tour + pause)));

// Étapes d'une série (sans les repos de transition entre séries).
function etapesSerie(s, partie, lettre) {
  const r = { ...DEF[s.format], ...s.reglages };
  const ex = s.exercices, n = ex.length;
  const base = { partie, lettre, format: s.format, serieNom: s.nom };
  const out = [];
  const effort = (e, x) => out.push({ type: 'effort', exId: e?.id ?? null, detail: e?.detail ?? '', ...base, ...x });
  const repos = (duree, x) => { if (duree > 0) out.push({ type: 'repos', duree, ...base, ...x }); };
  const fixe = (r.dureeFixe || 0) * 60;

  if (!n) { // série sans exercice mais avec une durée saisie : un effort libre
    if (fixe > 0) effort(null, { duree: fixe, nom: s.nom, tour: 1, tours: 1, exo: 1, nbExos: 1 });
    return out;
  }
  if (s.format === 'series') {
    ex.forEach((e, i) => {
      for (let k = 1; k <= r.series; k++) {
        effort(e, { duree: null, reps: r.reps, charge: r.charge, serie: k, nbSeries: r.series, exo: i + 1, nbExos: n });
        if (k < r.series || i < n - 1) repos(r.repos, {});
      }
    });
    return out;
  }
  if (s.format === 'tabata') {
    const tours = fixe > 0 ? toursPourDuree(fixe, r.effort, r.repos) : r.tours;
    for (let t = 1; t <= tours; t++) {
      const i = (t - 1) % n;
      effort(ex[i], { duree: r.effort, tour: t, tours, exo: i + 1, nbExos: n });
      if (t < tours) repos(r.repos, {});
    }
    return out;
  }
  // circuit
  const tour = n * r.effort + (n - 1) * r.repos;
  const tours = fixe > 0 ? toursPourDuree(fixe, tour, r.reposTour) : r.tours;
  for (let t = 1; t <= tours; t++) {
    ex.forEach((e, i) => {
      effort(e, { duree: r.effort, tour: t, tours, exo: i + 1, nbExos: n });
      if (i < n - 1) repos(r.repos, {});
    });
    if (t < tours) repos(r.reposTour || r.repos, { entreTours: true });
  }
  return out;
}

// File complète : préparation, séries enchaînées (30 s de transition), chaque repos connaît l'effort qui suit.
export function construireFile(seance) {
  const lettres = etiquettes(seance);
  const file = [];
  seance.series.forEach((s, i) => {
    const et = etapesSerie(s, i, lettres[i]);
    if (!et.length) return;
    if (file.length) file.push({ type: 'repos', duree: TRANSITION, transition: true, partie: i, lettre: lettres[i], format: s.format, serieNom: s.nom });
    file.push(...et);
  });
  if (!file.length) return [];
  const p = file[0];
  file.unshift({ type: 'repos', duree: PREPARATION, preparation: true, partie: p.partie, lettre: p.lettre, format: p.format, serieNom: p.serieNom });
  let prochain = null;
  for (let i = file.length - 1; i >= 0; i--) {
    if (file[i].type === 'effort') prochain = i;
    else file[i].prochain = prochain;
  }
  return file.filter((e, i) => !(e.type === 'repos' && e.prochain == null && i === file.length - 1));
}

export const dureeFile = (file) => file.reduce((t, e) => t + (e.duree ?? 0), 0);

// ---------- minuteur ----------
// m = { i, restant (ms, null pour un effort en répétitions), pause, ecoule (ms), faits: [indices d'efforts finis], fini }
export function demarrer(file) {
  return { i: 0, restant: file.length ? dureeMs(file[0]) : null, pause: false, ecoule: 0, faits: [], fini: !file.length };
}
const dureeMs = (e) => (e.duree == null ? null : e.duree * 1000);

// Sons joués en entrant dans l'étape j (depuis l'étape i, ou au démarrage si i < 0).
// `naturel` : fin normale de l'étape précédente (minuteur à zéro ou « fait »), pas un saut manuel.
export function sonsEntree(file, i, j, naturel = true) {
  const avant = file[i], apres = file[j];
  const sons = [];
  if (naturel && avant?.type === 'effort') sons.push('bravo');
  if (!apres) return sons;
  if (apres.type === 'effort') sons.push('go');
  else sons.push('carillon');
  return sons;
}

// Passe à l'étape j ; renvoie { m, sons }.
function aller(file, m, j, naturel) {
  const faits = naturel && file[m.i]?.type === 'effort' && !m.faits.includes(m.i) ? [...m.faits, m.i] : m.faits;
  if (j >= file.length) return { m: { ...m, faits, restant: 0, fini: true }, sons: naturel && file[m.i]?.type === 'effort' ? ['bravo'] : [] };
  const sons = sonsEntree(file, m.i, j, naturel);
  return { m: { ...m, i: Math.max(0, j), restant: dureeMs(file[Math.max(0, j)]), faits }, sons };
}

// Fait avancer le temps de `dt` ms. Bips quand l'affichage passe à 5, 4, 3, 2, 1 (jamais au tout début d'une étape).
export function tic(file, m, dt) {
  if (m.fini || m.pause) return { m, sons: [] };
  let n = { ...m, ecoule: m.ecoule + dt };
  if (n.restant == null) return { m: n, sons: [] }; // effort en répétitions : on attend « fait »
  const e = file[n.i];
  const avant = Math.ceil(n.restant / 1000), reste = n.restant - dt, apres = Math.ceil(reste / 1000);
  const sons = [];
  for (let s = avant - 1; s >= Math.max(apres, 1); s--) if (s <= DECOMPTE && s < e.duree) sons.push('bip');
  if (reste > 0) return { m: { ...n, restant: reste }, sons };
  const r = aller(file, n, n.i + 1, true);
  return { m: r.m, sons: [...sons, ...r.sons] };
}

export const basculerPause = (m) => (m.fini ? m : { ...m, pause: !m.pause });
// « Fait » : fin d'une série en répétitions (le repos démarre).
export const fait = (file, m) => (m.fini ? { m, sons: [] } : aller(file, m, m.i + 1, true));
// « Passer » : étape suivante, sans compter l'effort comme fait.
export const passer = (file, m) => (m.fini ? { m, sons: [] } : aller(file, m, m.i + 1, false));
// « Précédent » : revient au début de l'effort en cours s'il a déjà commencé, sinon à l'effort d'avant.
export function precedent(file, m) {
  if (m.fini) return { m, sons: [] };
  const e = file[m.i];
  const commence = e.type === 'effort' && e.duree != null && m.restant < e.duree * 1000 - 2000;
  let j = m.i;
  if (!commence) { j = m.i - 1; while (j > 0 && file[j].type !== 'effort') j--; }
  if (j < 0) j = 0;
  return { m: { ...m, i: j, restant: dureeMs(file[j]) }, sons: file[j].type === 'effort' ? ['go'] : [] };
}

// Progression globale (0 à 1), d'après les durées (un effort en répétitions compte pour son estimation).
export function progression(file, m) {
  if (m.fini) return 1;
  const poids = (e) => e.duree ?? (e.reps || 10) * 3;
  const total = file.reduce((t, e) => t + poids(e), 0) || 1;
  let fait = 0;
  for (let k = 0; k < m.i; k++) fait += poids(file[k]);
  const e = file[m.i];
  if (e.duree != null) fait += e.duree - m.restant / 1000;
  return Math.min(1, fait / total);
}

// Entrée d'historique (onglet Progrès, compteur de la semaine).
export function entreeHistorique(seance, file, m, date = new Date()) {
  const ids = [];
  for (const k of m.faits) { const id = file[k].exId; if (id && !ids.includes(id)) ids.push(id); }
  const nbEfforts = file.filter((e) => e.type === 'effort').length;
  // Performances par exercice fait (pour les records) : séries faites, répétitions, charge en kg, durée d'effort.
  const perfs = new Map();
  for (const k of m.faits) {
    const e = file[k];
    if (!e.exId) continue;
    const f = perfs.get(e.exId) || { id: e.exId, series: 0, reps: 0, kg: 0, duree: 0 };
    f.series++;
    f.reps = Math.max(f.reps, e.reps || 0);
    f.kg = Math.max(f.kg, chargeKg(e.charge), chargeKg(e.detail));
    f.duree = Math.max(f.duree, e.duree || 0);
    perfs.set(e.exId, f);
  }
  return {
    date: date.toISOString(), seanceId: seance.id, seance: seance.nom,
    minutes: Math.max(0, Math.round(m.ecoule / 60000)), secondes: Math.round(m.ecoule / 1000),
    exercices: ids, efforts: m.faits.length, complete: m.faits.length >= nbEfforts,
    perfs: [...perfs.values()]
  };
}

// Texte du haut de l'écran : « SÉRIE A · TOUR 2/3 · EXO 3/4 ».
export function repere(e) {
  const nom = e.lettre === '1' ? 'ÉCHAUFFEMENT' : e.lettre === '2' ? 'RETOUR AU CALME' : `SÉRIE ${e.lettre}`;
  if (e.type !== 'effort') return nom;
  const bits = [nom];
  if (e.format === 'series') bits.push(`SÉRIE ${e.serie}/${e.nbSeries}`);
  else if (e.tours > 1) bits.push(`TOUR ${e.tour}/${e.tours}`);
  if (e.nbExos > 1) bits.push(`EXO ${e.exo}/${e.nbExos}`);
  return bits.join(' · ');
}

// Séance interrompue (app fermée, iPhone redémarré) : état gardé au fil de l'eau dans le téléphone.
// Renvoie { seance, m, quand } à reprendre (en pause) ou null (illisible, trop vieille, autre profil, finie).
export const REPRISE_HEURES = 24;
export function lireReprise(texte, profilId, maintenant = Date.now()) {
  let d;
  try { d = JSON.parse(texte); } catch { return null; }
  if (!d || d.profil !== profilId || !d.seance?.series || !d.m || !Array.isArray(d.m.faits)) return null;
  if (!(maintenant - d.quand < REPRISE_HEURES * 3600e3) || d.m.fini) return null;
  const file = construireFile(d.seance);
  if (!Number.isInteger(d.m.i) || d.m.i < 0 || d.m.i >= file.length) return null;
  return { seance: d.seance, m: { ...d.m, pause: true, faits: d.m.faits.filter((k) => Number.isInteger(k) && k < file.length) }, quand: d.quand, source: d.source };
}

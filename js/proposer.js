// Séance proposée par l'app : à partir des groupes musculaires choisis et d'une durée (20, 40 ou 60 min),
// construit une séance équilibrée en 3 parties (échauffement → corps de séance → retour au calme).
// Logique pure, sans DOM (testée avec node --test). Le hasard est injectable pour des tests reproductibles.
import { nouvelleSeance, nouvelleSerie, dureeSeance, TRANSITION } from './seance.js';
import { GROUPES, groupesDe, pourPartie, faisableAvec, estSensible, alternativeDouce } from './catalogue.js';

export const DUREES = [20, 40, 60];

// Poussée / tirage : si l'on ne choisit qu'un côté, on ajoute un exercice du côté opposé pour l'équilibre.
const POUSSEE = ['pectoraux', 'epaules', 'triceps'];
const TIRAGE = ['dos', 'biceps', 'trapezes'];
const OPPOSE = { pectoraux: 'dos', epaules: 'trapezes', triceps: 'biceps', dos: 'pectoraux', biceps: 'triceps', trapezes: 'epaules' };
const BAS = ['quadriceps', 'fessiers', 'ischios', 'adducteurs', 'abducteurs', 'mollets'];
// Matériel peu pratique dans un circuit qui enchaîne les exercices.
const HORS_CIRCUIT = ['tapis-course', 'home-trainer'];
// Sans zone choisie : les grands groupes, pour une séance « corps entier ».
const CORPS_ENTIER = ['pectoraux', 'dos', 'quadriceps', 'fessiers', 'epaules', 'abdos', 'ischios', 'lombaires'];

// Petit générateur pseudo-aléatoire reproductible (mulberry32) et graine tirée d'un texte.
export function hasard(graine = Date.now()) {
  let a = typeof graine === 'number' ? graine >>> 0 : [...String(graine)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const melanger = (liste, rnd) => {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
};

const principal = (ex) => groupesDe(ex)[0];

// Ordre des groupes dans un circuit : on alterne poussée, bas du corps, tirage, abdos/lombaires…
// pour ne jamais faire travailler deux fois de suite le même muscle.
export function ordreGroupes(groupes) {
  const familles = [groupes.filter((g) => POUSSEE.includes(g)), groupes.filter((g) => BAS.includes(g)),
    groupes.filter((g) => TIRAGE.includes(g)), groupes.filter((g) => ![...POUSSEE, ...TIRAGE, ...BAS].includes(g))];
  const out = [];
  while (familles.some((f) => f.length)) for (const f of familles) if (f.length) out.push(f.shift());
  return out;
}

// Groupes ciblés + groupe opposé quand un seul côté (poussée ou tirage) est choisi.
export function groupesEquilibres(groupes) {
  const choisis = GROUPES.map((g) => g.id).filter((g) => groupes.includes(g));
  const pousse = choisis.filter((g) => POUSSEE.includes(g)), tire = choisis.filter((g) => TIRAGE.includes(g));
  const ajouts = pousse.length && !tire.length ? [OPPOSE[pousse[0]]] : tire.length && !pousse.length ? [OPPOSE[tire[0]]] : [];
  return { cibles: choisis, ajouts };
}

// Durées des parties douces (minutes) selon la durée visée.
export const dureeEchauffement = (min) => Math.max(5, Math.round(min * 0.13));
export const dureeRetour = (min) => (min <= 20 ? 3 : min <= 40 ? 5 : 7);

// Meilleur réglage de circuit (exercices, tours, effort, repos) pour approcher `cible` secondes.
export function reglerCircuit(cible, niveau = 1) {
  const efforts = niveau >= 2 ? [40, 45] : [30, 40], reposL = niveau >= 2 ? [15, 20] : [20, 30];
  let meilleur = null;
  for (let n = 3; n <= 6; n++) for (let t = 2; t <= 4; t++) for (const e of efforts) for (const r of reposL) {
    const d = t * (n * e + (n - 1) * r) + (t - 1) * 60;
    const ecart = Math.abs(d - cible) + (n === 4 || n === 5 ? 0 : 5); // léger avantage à 4-5 exercices
    if (!meilleur || ecart < meilleur.ecart) meilleur = { n, tours: t, effort: e, repos: r, reposTour: 60, duree: d, ecart };
  }
  return meilleur;
}

/**
 * Propose une séance.
 * @param bib bibliothèque préparée (catalogue.preparer)
 * @param o { groupes: [], duree: 20|40|60 (ou 15 à 90), materiel: [ids], niveau, zonesSensibles: [], rnd, nom, nouvelId,
 *            categories: catégories du corps de séance (['renforcement'] par défaut) }
 * Renvoie la séance (même forme qu'une séance composée à la main).
 */
export function proposerSeance(bib, o = {}) {
  // 20, 40, 60 dans l'écran ; les programmes demandent une durée libre (15 à 90 min).
  const duree = Number(o.duree) >= 15 && Number(o.duree) <= 90 ? Math.round(Number(o.duree)) : 40;
  const niveau = Math.min(3, Math.max(1, Number(o.niveau) || 1));
  const materiel = (o.materiel || ['poids-corps']).filter((m) => !HORS_CIRCUIT.includes(m));
  const sens = o.zonesSensibles || [];
  const rnd = o.rnd || hasard();
  const nouvelId = o.nouvelId;
  const corpsEntier = !o.groupes?.length;
  const { cibles, ajouts } = groupesEquilibres(corpsEntier ? CORPS_ENTIER : o.groupes);

  // Exercice utilisable tel quel, ou sa version douce, ou rien.
  const ok = (e) => faisableAvec(e, materiel) && e.niveau <= niveau;
  const adapte = (e) => {
    if (!ok(e)) return null;
    if (!sens.length || !estSensible(e, sens)) return e;
    const alt = alternativeDouce(bib, e, sens);
    return alt && ok(alt) ? alt : null;
  };
  const pool = (filtre) => {
    const vus = new Set(), out = [];
    for (const e of bib.liste) {
      if (!filtre(e)) continue;
      const a = adapte(e);
      if (a && filtre(a) && !vus.has(a.id)) { vus.add(a.id); out.push(a); }
    }
    return out;
  };
  const utilises = new Set();
  const prendre = (liste) => {
    const e = liste.find((x) => !utilises.has(x.id));
    if (e) utilises.add(e.id);
    return e || null;
  };

  // --- Échauffement : cardio léger, mobilité, un peu d'équilibre (niveau 1). ---
  const ech = pool((e) => pourPartie(e, 'echauffement') && !e.materiel.includes('rouleau') && !/retour au calme/i.test(e.nom));
  const parCat = (c) => melanger(ech.filter((e) => e.categorie === c), rnd);
  const exEch = [prendre(parCat('cardio')), prendre(parCat('mobilite')), prendre(parCat('cardio')), prendre(parCat('mobilite')), prendre(parCat('equilibre'))]
    .filter(Boolean);
  while (exEch.length < 4) { const e = prendre(melanger(ech, rnd)); if (!e) break; exEch.push(e); }

  // --- Retour au calme : étirements des muscles travaillés d'abord, puis mobilité ou rouleau. ---
  const ret = pool((e) => pourPartie(e, 'retour'));
  const vises = [...cibles, ...ajouts];
  const etir = melanger(ret.filter((e) => e.categorie === 'etirement'), rnd)
    .sort((a, b) => Number(groupesDe(b).some((g) => vises.includes(g))) - Number(groupesDe(a).some((g) => vises.includes(g))));
  const exRet = [];
  for (const g of vises) { const e = prendre(etir.filter((x) => groupesDe(x).includes(g))); if (e) exRet.push(e); if (exRet.length >= 4) break; }
  while (exRet.length < 4) { const e = prendre(etir); if (!e) break; exRet.push(e); }
  const calme = prendre(melanger(ret.filter((e) => e.categorie !== 'etirement'), rnd).sort((a, b) => b.materiel.includes('rouleau') - a.materiel.includes('rouleau')));
  if (calme) exRet.push(calme);

  // --- Corps de séance : un à trois circuits selon le temps restant. ---
  const minEch = dureeEchauffement(duree), minRet = dureeRetour(duree);
  const reste = duree * 60 - (minEch + minRet) * 60 - 2 * TRANSITION;
  const k = reste <= 960 ? 1 : reste <= 1800 ? 2 : 3;
  const parCircuit = (reste - (k - 1) * TRANSITION) / k;
  const reglage = reglerCircuit(parCircuit, niveau);
  const cats = o.categories?.length ? o.categories : ['renforcement'];
  const renfo = pool((e) => cats.includes(e.categorie));
  const parGroupe = new Map([...cibles, ...ajouts].map((g) => [g, melanger(renfo.filter((e) => principal(e) === g), rnd)]));
  // Exercices de secours : travaillent le groupe sans en être le muscle principal.
  const secours = new Map([...cibles, ...ajouts].map((g) => [g, melanger(renfo.filter((e) => principal(e) !== g && groupesDe(e).includes(g)), rnd)]));
  const ordre = ordreGroupes(cibles);
  if (ajouts.length) ordre.splice(Math.min(ordre.length, 1), 0, ...ajouts); // l'opposé juste après la poussée / le tirage

  const circuits = [];
  let tour = 0;
  for (let c = 0; c < k; c++) {
    const exos = [];
    let essais = 0;
    while (exos.length < reglage.n && essais < reglage.n * ordre.length * 3) {
      const g = ordre[tour++ % ordre.length]; essais++;
      // Un seul exercice « opposé » par circuit : il équilibre sans prendre la place des zones choisies.
      if (ajouts.includes(g) && exos.some((e) => ajouts.includes(principal(e)))) continue;
      const e = prendre(parGroupe.get(g)) || prendre(secours.get(g));
      if (e && (!exos.length || principal(exos.at(-1)) !== principal(e))) exos.push(e);
      else if (e) utilises.delete(e.id);
    }
    // Bibliothèque trop maigre pour ces groupes avec ce matériel : on réutilise des exercices déjà pris.
    const deja = [...parGroupe.values(), ...secours.values()].flat();
    for (let i = 0; exos.length < reglage.n && i < deja.length * 2; i++) {
      const e = deja[Math.floor(rnd() * deja.length)];
      if (e && !exos.includes(e)) exos.push(e);
    }
    if (exos.length) circuits.push(exos);
  }

  // --- Assemblage ---
  const noms = corpsEntier ? 'Corps entier' : GROUPES.filter((g) => cibles.includes(g.id)).map((g) => g.nom.split(' /')[0]).join(', ');
  const s = nouvelleSeance(o.nom || `${duree} min · ${noms}`.slice(0, 40), nouvelId);
  const vers = (liste) => liste.map((e) => ({ id: e.id, detail: '' }));
  const echS = { ...nouvelleSerie('echauffement', 'circuit', nouvelId), exercices: vers(exEch) };
  echS.reglages.dureeFixe = minEch;
  const retS = { ...nouvelleSerie('retour', 'circuit', nouvelId), exercices: vers(exRet) };
  retS.reglages.dureeFixe = minRet;
  const corps = circuits.map((exos, i) => {
    const x = nouvelleSerie('principale', 'circuit', nouvelId);
    x.nom = k > 1 ? `Circuit ${String.fromCharCode(65 + i)}` : 'Corps de séance';
    x.reglages = { ...x.reglages, effort: reglage.effort, repos: reglage.repos, tours: reglage.tours, reposTour: reglage.reposTour, dureeFixe: 0 };
    x.exercices = vers(exos);
    return x;
  });
  s.series = [echS, ...(corps.length ? corps : [nouvelleSerie('principale', 'circuit', nouvelId)]), retS];
  s.proposee = { groupes: cibles, duree };
  return s;
}

// Écart entre la durée estimée et la cible, en minutes (pour l'affichage et les tests).
export const ecartMinutes = (seance, duree) => Math.round(dureeSeance(seance) / 60) - duree;

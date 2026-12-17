// Effort ressenti noté en fin de séance et conseils de progression pour la fois suivante.
// Logique pure, sans DOM (testée avec node --test).
//
// Règle prudente (public 50+) : on ne propose de monter que si la séance a été faite jusqu'au bout et jugée
// « Facile » ; « Correct » et « Dur » : on garde ; « Très dur » : on propose d'alléger.
// Seul le corps de séance change (jamais l'échauffement ni le retour au calme), et jamais un Tabata (format fixe).
import { chargeKg } from './progres.js';

export const RESSENTIS = [
  { v: 1, nom: 'Facile' },
  { v: 2, nom: 'Correct' },
  { v: 3, nom: 'Dur' },
  { v: 4, nom: 'Très dur' }
];
export const ressentiValide = (v) => (RESSENTIS.some((r) => r.v === Number(v)) ? Number(v) : null);
export const nomRessenti = (v) => RESSENTIS.find((r) => r.v === Number(v))?.nom ?? '';

export const REPS_MIN = 5, REPS_MAX = 20, PAS_REPS = 2;
export const EFFORT_MIN = 20, EFFORT_MAX = 60, PAS_EFFORT = 5;

const virgule = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
// Pas de charge : 1 kg jusqu'à 10 kg, 2 kg au-delà.
const pasKg = (kg) => (kg < 10 ? 1 : 2);

// Remplace la plus grande charge du texte (« 6 kg », « 2,5kg ») par `kg`.
export function remplacerKg(texte, kg) {
  const max = chargeKg(texte);
  if (!max) return texte;
  let fait = false;
  return String(texte).replace(/(\d+(?:[.,]\d+)?)(\s*kg)/gi, (tout, n, unite) => {
    if (fait || Number(n.replace(',', '.')) !== max) return tout;
    fait = true;
    return virgule(kg) + unite;
  });
}

// Conseils pour la séance `seance` d'après l'entrée d'historique notée `entree` ({ ressenti, complete }).
// Renvoie [{ serieId, nom, reglage, de, a, texte }] (vide si rien à changer).
export function conseils(seance, entree) {
  const r = ressentiValide(entree?.ressenti);
  if (!seance || !Array.isArray(seance.series) || !r || r === 2 || r === 3) return [];
  const monter = r === 1;
  if (monter && !entree.complete) return [];
  const sens = monter ? 1 : -1;
  const out = [];
  for (const s of seance.series) {
    if (s.role !== 'principale' || !s.exercices?.length || !s.reglages) continue;
    const g = s.reglages, nom = s.nom || 'Corps de séance';
    if (s.format === 'series') {
      const kg = chargeKg(g.charge);
      if (kg > 0) {
        const a = kg + sens * (monter ? pasKg(kg) : kg <= 10 ? 1 : 2);
        if (a > 0) out.push({ serieId: s.id, nom, reglage: 'charge', de: g.charge, a: remplacerKg(g.charge, a),
          texte: `${nom} : charge ${virgule(kg)} → ${virgule(a)} kg` });
        continue;
      }
      const reps = Number(g.reps) || 10;
      const a = Math.min(REPS_MAX, Math.max(REPS_MIN, reps + sens * PAS_REPS));
      if (a !== reps) out.push({ serieId: s.id, nom, reglage: 'reps', de: reps, a, texte: `${nom} : ${reps} → ${a} répétitions` });
    } else if (s.format === 'circuit') {
      const eff = Number(g.effort) || 40;
      const a = Math.min(EFFORT_MAX, Math.max(EFFORT_MIN, eff + sens * PAS_EFFORT));
      if (a !== eff) out.push({ serieId: s.id, nom, reglage: 'effort', de: eff, a, texte: `${nom} : effort ${eff} → ${a} s` });
    }
  }
  return out;
}

// Applique les conseils à la séance (modifie `seance`) ; renvoie le nombre de réglages changés.
export function appliquer(seance, liste) {
  let n = 0;
  for (const c of liste || []) {
    const s = seance?.series?.find((x) => x.id === c.serieId);
    if (!s?.reglages) continue;
    s.reglages[c.reglage] = c.a; n++;
  }
  return n;
}

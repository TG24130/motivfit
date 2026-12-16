// Programmes « 50+ » prêts à l'emploi : plusieurs semaines de séances A / B composées par l'app.
// Logique pure, sans DOM (testée avec node --test).
// Règles 50+ : la durée des séances monte d'au plus 10 % par semaine, et une semaine sur 4 est allégée.
// État dans le profil : p.programme = { id, debut: 'AAAA-MM-JJ' (lundi) } ou null ; les jours sont ceux de p.planning.
import { proposerSeance, hasard } from './proposer.js';
import { lireDate, lundiDe, indexJour, dateCle, nouveauJour } from './planning.js';

export const PROGRESSION = 1.08; // +8 % par semaine normale (plafond des règles 50+ : 10 %)
export const ALLEGEMENT = 0.7; // semaine allégée : 70 % de la semaine précédente
export const TOUS_LES = 4; // une semaine allégée toutes les 4 semaines

export const PROGRAMMES = [
  { id: 'decouverte', nom: 'Découverte', semaines: 4, parSemaine: 3, jours: [0, 2, 4], base: 20, plafond: 30, niveauMax: 1,
    resume: "Pour (re)prendre l'habitude en douceur : tout le corps, exercices simples.",
    seances: [{ nom: 'Corps entier', groupes: [] },
      { nom: 'Jambes et gainage', groupes: ['quadriceps', 'fessiers', 'abdos', 'lombaires'] }] },
  { id: 'force', nom: 'Force', semaines: 8, parSemaine: 3, jours: [0, 2, 4], base: 35, plafond: 55,
    resume: 'Gagner en force, surtout jambes et dos, en alternant deux séances.',
    seances: [{ nom: 'Bas du corps et tirage', groupes: ['quadriceps', 'fessiers', 'ischios', 'dos', 'biceps'] },
      { nom: 'Poussée et tronc', groupes: ['pectoraux', 'epaules', 'triceps', 'abdos', 'lombaires'] }] },
  { id: 'mobilite', nom: 'Mobilité et dos', semaines: 6, parSemaine: 3, jours: [0, 2, 4], base: 20, plafond: 35,
    categories: ['renforcement', 'mobilite'],
    resume: 'Un dos solide et des hanches souples : gainage, mobilité, renfort du haut du dos.',
    seances: [{ nom: 'Dos et gainage', groupes: ['dos', 'lombaires', 'abdos', 'trapezes'] },
      { nom: 'Hanches et bassin', groupes: ['fessiers', 'ischios', 'adducteurs', 'abducteurs', 'lombaires'] }] },
  { id: 'course', nom: 'Complément course à pied', semaines: 8, parSemaine: 2, jours: [1, 4], base: 25, plafond: 40,
    resume: 'Deux séances courtes entre les sorties : jambes, hanches et gainage du coureur.',
    seances: [{ nom: 'Jambes du coureur', groupes: ['quadriceps', 'fessiers', 'mollets', 'abducteurs'] },
      { nom: 'Gainage et ischios', groupes: ['ischios', 'abdos', 'lombaires', 'adducteurs'] }] }
];
export const programmeDe = (id) => PROGRAMMES.find((x) => x.id === id) || null;

export const estAllegee = (semaine) => semaine % TOUS_LES === 0;

// Minutes visées pour chaque semaine (1 à N) : +8 % par semaine normale, plafonnées, 70 % les semaines allégées.
// Après une semaine allégée, on repart de la dernière semaine normale.
export function minutesParSemaine(prog) {
  const out = [];
  let normale = prog.base;
  for (let s = 1; s <= prog.semaines; s++) {
    if (s > 1 && !estAllegee(s)) normale = Math.min(prog.plafond, Math.floor(normale * PROGRESSION));
    out.push(estAllegee(s) ? Math.round(normale * ALLEGEMENT) : normale);
  }
  return out;
}

// Remet d'aplomb l'état lu (sauvegarde, ancienne version).
export function normaliserProgramme(x) {
  if (!x || !programmeDe(x.id) || !/^\d{4}-\d{2}-\d{2}$/.test(x.debut)) return null;
  return { id: x.id, debut: dateCle(lundiDe(lireDate(x.debut))) };
}

// Démarre un programme la semaine du lundi `debut` : jours conseillés cochés, séances composées par l'app.
export function demarrerProgramme(id, debut) {
  const prog = programmeDe(id);
  if (!prog) return null;
  const lundi = dateCle(lundiDe(lireDate(debut)));
  return { programme: { id, debut: lundi }, planning: { debut: lundi, jours: prog.jours.map(nouveauJour) }, parSemaine: prog.parSemaine };
}

/**
 * Où en est le programme à cette date.
 * Renvoie null sans programme ; sinon { prog, semaine (1..N, 0 = pas commencé), total, termine, allegee, minutes }.
 */
export function etatProgramme(programme, date = new Date()) {
  const prog = programme && programmeDe(programme.id);
  if (!prog) return null;
  const ecart = Math.floor((lundiDe(date) - lireDate(programme.debut)) / (7 * 864e5) + 0.01);
  const semaine = ecart < 0 ? 0 : ecart + 1;
  const termine = semaine > prog.semaines;
  const minutes = minutesParSemaine(prog)[Math.min(Math.max(semaine, 1), prog.semaines) - 1];
  return { prog, semaine, total: prog.semaines, termine, allegee: !termine && semaine > 0 && estAllegee(semaine), minutes };
}

// Séance A, B… d'un jour du planning : on alterne d'une séance à l'autre, en continuant d'une semaine sur l'autre.
export function seanceDuJour(programme, jours, date = new Date()) {
  const e = etatProgramme(programme, date);
  if (!e || e.semaine < 1 || e.termine) return null;
  const liste = [...jours].map((x) => x.j).sort((a, b) => a - b);
  const i = liste.indexOf(indexJour(date));
  if (i < 0) return null;
  const rang = (e.semaine - 1) * liste.length + i;
  const n = rang % e.prog.seances.length;
  return { ...e, lettre: String.fromCharCode(65 + n), modele: e.prog.seances[n] };
}

/**
 * Compose la séance du programme pour ce jour (null si rien de prévu).
 * Même séance toute la semaine pour une même lettre (graine = profil + programme + semaine + lettre).
 * @param crit { profil, materiel, niveau, zonesSensibles, nouvelId }
 */
export function composerSeanceProgramme(bib, programme, jours, crit, date = new Date()) {
  const j = seanceDuJour(programme, jours, date);
  if (!j) return null;
  const niveau = Math.min(Number(crit.niveau) || 1, j.prog.niveauMax || 3);
  const graine = `${crit.profil}|${programme.id}|${programme.debut}|${j.semaine}|${j.lettre}|${niveau}|${(crit.zonesSensibles || []).join()}`;
  const s = proposerSeance(bib, { ...crit, niveau, groupes: j.modele.groupes, duree: j.minutes, categories: j.prog.categories,
    rnd: hasard(graine), nom: `${j.prog.nom} ${j.lettre} · ${j.modele.nom}`.slice(0, 40) });
  s.programme = { id: programme.id, semaine: j.semaine, lettre: j.lettre };
  return { seance: s, ...j };
}

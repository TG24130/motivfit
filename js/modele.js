import { normaliserSeance } from './seance.js';
import { normaliserPlanning } from './planning.js';
import { normaliserProgramme } from './programmes.js';
import { sourceValide, lienValide } from './musique.js';

// Modèle de données de MotivFit : profils, matériel, état complet de l'app.
// Aucune donnée personnelle n'est écrite ici : âges, zones sensibles, etc. sont saisis
// dans l'app et restent sur le téléphone.

export const VERSION_DONNEES = 1;

export const COULEURS = {
  citron: { nom: 'Vert citron', accent: '#D4FF3A', accentClair: '#E8FF8A' },
  corail: { nom: 'Corail', accent: '#FF8A66', accentClair: '#FFB199' }
};

export const ZONES_SENSIBLES = [
  { id: 'genoux', nom: 'Genoux' },
  { id: 'ischios', nom: 'Ischio-jambiers' },
  { id: 'tfl', nom: 'Bandelette / TFL (genou)' },
  { id: 'dos', nom: 'Bas du dos' },
  { id: 'epaules', nom: 'Épaules' },
  { id: 'poignets', nom: 'Poignets' }
];

// Grandes zones du corps utilisées par la bibliothèque d'exercices (donnees/exercices-*.json).
export const ZONES = [
  { id: 'corps-entier', nom: 'Corps entier' },
  { id: 'bras', nom: 'Bras' },
  { id: 'epaules', nom: 'Épaules' },
  { id: 'dos', nom: 'Dos' },
  { id: 'poitrine', nom: 'Poitrine' },
  { id: 'abdos', nom: 'Abdos / gainage' },
  { id: 'jambes', nom: 'Fessiers-jambes' },
  { id: 'mobilite', nom: 'Mobilité' }
];

export const CATEGORIES = [
  { id: 'renforcement', nom: 'Renforcement' },
  { id: 'etirement', nom: 'Étirement' },
  { id: 'mobilite', nom: 'Mobilité' },
  { id: 'cardio', nom: 'Cardio' },
  { id: 'pliometrie', nom: 'Pliométrie (sauts)' },
  { id: 'equilibre', nom: 'Équilibre' }
];

export const NIVEAUX = [
  { id: 1, nom: 'Débutant' },
  { id: 2, nom: 'Intermédiaire' },
  { id: 3, nom: 'Confirmé' }
];

// Matériel de la salle. `charges` : poids disponibles en kg (modifiables dans l'app).
export const MATERIEL = [
  { id: 'poids-corps', nom: 'Sans matériel' },
  { id: 'espalier', nom: 'Espalier + barre de traction' },
  { id: 'elastiques', nom: 'Élastiques (4 niveaux, ancre de porte, poignées)' },
  { id: 'kettlebell', nom: 'Kettlebell', charges: [6] },
  { id: 'banc', nom: 'Banc (dossier réglable, pupitre biceps, curl jambes, butterfly, dips, poulie)' },
  { id: 'barre', nom: 'Barre longue 170 cm (10 kg)', charges: [10] },
  { id: 'halteres', nom: 'Haltères courts (2,5 kg)', charges: [2.5] },
  { id: 'disques', nom: 'Disques', charges: [1.25, 1.25, 1.25, 1.25, 2.5, 2.5, 2.5, 2.5, 5, 5, 5, 5, 10, 10] },
  { id: 'tapis-sol', nom: 'Tapis de sol' },
  { id: 'rouleau', nom: 'Rouleau de massage' },
  { id: 'tapis-course', nom: 'Tapis de course connecté' },
  { id: 'step', nom: 'Step (hauteur réglable)' },
  { id: 'home-trainer', nom: 'Vélo sur home trainer' },
  { id: 'barres-dips', nom: 'Barres à dips (2 barres réglables, 93 cm au plus haut)' }
];

export function nouveauProfil(id, prenom, couleur) {
  return {
    id,
    prenom,
    couleur,
    anneeNaissance: null,
    niveau: 1,
    zonesSensibles: [],
    seancesParSemaine: 3,
    materiel: MATERIEL.map((m) => ({ id: m.id, actif: true, charges: m.charges ? [...m.charges] : undefined })),
    seances: [],
    seanceDuJour: null,
    historique: [],
    records: {},
    musique: { ordre: 'aleatoire', source: 'mp3', spotify: '', deezer: '' }, // source choisie au lancement, liens de playlist
    seancesGardees: [],
    planning: null, // planning de la semaine (js/planning.js), réglé après le choix du profil
    programme: null, // programme 50+ en cours (js/programmes.js) : { id, debut }
    creeLe: new Date().toISOString()
  };
}

export function etatInitial() {
  return {
    version: VERSION_DONNEES,
    profilActif: null,
    profils: {
      thierry: nouveauProfil('thierry', 'Thierry', 'citron'),
      severine: nouveauProfil('severine', 'Séverine', 'corail')
    },
    majLe: new Date().toISOString()
  };
}

export function profilActif(etat) {
  return etat.profilActif ? etat.profils[etat.profilActif] || null : null;
}

// Complète un état lu (ancien ou partiel) avec les champs manquants, sans rien perdre.
export function completer(etat) {
  const base = etatInitial();
  const out = { ...base, ...etat, profils: { ...base.profils } };
  for (const [id, p] of Object.entries(etat.profils || {})) {
    const def = base.profils[id] || nouveauProfil(id, p.prenom || id, p.couleur || 'citron');
    const materiel = MATERIEL.map((m) => {
      const lu = (p.materiel || []).find((x) => x.id === m.id);
      const d = def.materiel.find((x) => x.id === m.id);
      return lu ? { ...d, ...lu } : d;
    });
    const seances = (Array.isArray(p.seances) ? p.seances : []).map(normaliserSeance);
    const seanceDuJour = seances.some((s) => s.id === p.seanceDuJour) ? p.seanceDuJour : null;
    const seancesGardees = (Array.isArray(p.seancesGardees) ? p.seancesGardees : []).map((g) => ({ ...normaliserSeance(g), gardeLe: g.gardeLe || null }));
    const planning = normaliserPlanning(p.planning, seances.map((x) => x.id));
    const seancesParSemaine = Math.min(7, Math.max(1, Number(p.seancesParSemaine) || def.seancesParSemaine));
    const m = p.musique || {};
    const musique = { ...def.musique, ...m, source: sourceValide(m.source), spotify: lienValide('spotify', m.spotify), deezer: lienValide('deezer', m.deezer) };
    const programme = normaliserProgramme(p.programme);
    out.profils[id] = { ...def, ...p, materiel, seances, seanceDuJour, seancesGardees, planning, programme, seancesParSemaine, musique };
  }
  if (out.profilActif && !out.profils[out.profilActif]) out.profilActif = null;
  out.version = VERSION_DONNEES;
  return out;
}

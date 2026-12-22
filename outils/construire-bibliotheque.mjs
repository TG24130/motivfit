// Construit la bibliothèque d'exercices de MotivFit (donnees/exercices-*.json).
//
// Source : yuhonas/free-exercise-db (domaine public, Unlicense), 887 exercices en anglais.
// - Le script télécharge la base (ou lit --source <fichier>), garde le matériel compatible avec la salle,
//   puis assemble chaque lot traduit à la main (outils/lots/<zone>.json) en fiches complètes.
// - Un lot donne, par identifiant source : nom, consignes, erreurs (en français) et, si besoin, des
//   corrections (materiel, sollicite, zones, niveau, categorie, alternative). Le reste est déduit ici :
//   muscles traduits, zones, matériel, niveau, catégorie, zones sensibles sollicitées, alternative douce, images.
// - Les exercices écrits à la main (espalier, barres à dips…) portent `manuel: true` et tous leurs champs
//   (et, si besoin, `photos` : id source dont on reprend les photos).
//
// Utilisation :  node outils/construire-bibliotheque.mjs [--source exercises.json] [--candidats]
//   --candidats : liste les exercices compatibles qui ne sont dans aucun lot (aide au choix).

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATERIEL, ZONES_SENSIBLES, ZONES, CATEGORIES } from '../js/modele.js';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/';
const CACHE = join(RACINE, 'outils', '.cache', 'exercises.json');

// Matériel de la base source accepté. Câble et machine : seulement ce que fait la station banc
// (curl / extension de jambes, butterfly, poulie haute / basse, pupitre, dips) : choix fait exercice par exercice dans les lots.
const EQUIPEMENT = {
  'body only': ['poids-corps'], bands: ['elastiques'], kettlebells: ['kettlebell'], 'foam roll': ['rouleau'],
  dumbbell: ['halteres'], barbell: ['barre'], 'e-z curl bar': ['barre'], cable: ['banc'], machine: ['banc'], other: []
};
const CATEGORIES_EXCLUES = ['olympic weightlifting', 'strongman'];

const MUSCLES = {
  abdominals: 'abdominaux', hamstrings: 'ischio-jambiers', adductors: 'adducteurs', quadriceps: 'quadriceps',
  biceps: 'biceps', shoulders: 'épaules (deltoïdes)', chest: 'pectoraux', 'middle back': 'milieu du dos',
  calves: 'mollets', glutes: 'fessiers', 'lower back': 'bas du dos', lats: 'grand dorsal', triceps: 'triceps',
  traps: 'trapèzes', forearms: 'avant-bras', neck: 'cou', abductors: 'abducteurs (moyen fessier)'
};
const ZONE_MUSCLE = {
  abdominals: 'abdos', hamstrings: 'jambes', adductors: 'jambes', quadriceps: 'jambes', glutes: 'jambes',
  calves: 'jambes', abductors: 'jambes', biceps: 'bras', triceps: 'bras', forearms: 'bras', shoulders: 'epaules',
  traps: 'epaules', neck: 'epaules', chest: 'poitrine', 'middle back': 'dos', lats: 'dos', 'lower back': 'dos'
};
const NIVEAU = { beginner: 1, intermediate: 2, expert: 3 };

function categorieDe(e) {
  if (e.equipment === 'foam roll' || /SMR|Circles|Arm_Circles/.test(e.id)) return 'mobilite';
  return { stretching: 'etirement', cardio: 'cardio', plyometrics: 'pliometrie' }[e.category] || 'renforcement';
}

// Zones sensibles sollicitées, déduites du nom anglais, des muscles et de la catégorie. Corrigeables par lot.
function sollicitationsDe(e, cat) {
  const n = e.id.replace(/_/g, ' ');
  const prim = e.primaryMuscles;
  const s = new Set();
  const renfo = cat === 'renforcement' || cat === 'cardio' || cat === 'pliometrie';
  if (cat === 'pliometrie' || /Jump|\bHop|Bound|Skipping|Burpee|Jacks|Running|Jogging|Sprint/i.test(n)) s.add('genoux');
  if (renfo && /Squat|Lunge|Step|Leg Extension|Split|Pistol|Sissy|Thruster|Get-Up/i.test(n)) s.add('genoux');
  if (prim.includes('hamstrings') || /Deadlift|Good Morning|Leg Curl|Swing|Glute-Ham|Glute Ham/i.test(n)) s.add('ischios');
  if (/Lunge|Split|Step|Lateral Bound|Side Leg|Abductor|Monster|Iliotibial|IT Band|Running|Jogging|Skating|Pistol|One Leg|Single-Leg|Carioca/i.test(n) ||
      prim.includes('abductors')) s.add('tfl');
  if (prim.includes('lower back') || /Deadlift|Good Morning|Bent[- ]Over.*Row|Superman|Hyperextension|Rollout|Jackknife|Sit-Up|Russian Twist|Windmill|Swing|Military|Barbell Shoulder Press|Clean|Pull Through/i.test(n)) s.add('dos');
  if (renfo && (/Press|Upright|Behind|Dip|Handstand|Jerk|Snatch|Pullover|Overhead|Fly|Flye|Pull-Up|Pullups|\bChin|Halo|Raise Over Head|Above Head/i.test(n))) {
    if (/Shoulder|Military|Overhead|Upright|Behind|Dip|Handstand|Jerk|Snatch|Pullover|Arnold|Bradford|Halo|Above Head|Over Head|Pull-Up|Pullups|\bChin|Wide-Grip/i.test(n)) s.add('epaules');
  }
  if (/Push-Up|Pushup|Push Up|Mountain|Burpee|Wrist|Spider Crawl|Inchworm|Bench Dips|Renegade|Clean Grip|Plank|Handstand|Bear|Forearm Stretch/i.test(n) && !/^Plank$/.test(n)) s.add('poignets');
  return [...s];
}

function chargerSource() {
  const i = process.argv.indexOf('--source');
  if (i > 0) return JSON.parse(readFileSync(process.argv[i + 1], 'utf8'));
  if (existsSync(CACHE)) return JSON.parse(readFileSync(CACHE, 'utf8'));
  throw new Error('Base source absente : lancer d\'abord  node outils/construire-bibliotheque.mjs --telecharger');
}

async function telecharger() {
  const r = await fetch(URL_BASE + 'dist/exercises.json');
  if (!r.ok) throw new Error('Téléchargement impossible : ' + r.status);
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, await r.text());
  console.log('Base enregistrée dans', CACHE);
}

export function slug(t) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function construire() {
  const source = chargerSource();
  const parId = new Map(source.map((e) => [e.id, e]));
  const compatibles = source.filter((e) => e.equipment in EQUIPEMENT && !CATEGORIES_EXCLUES.includes(e.category));
  const dossierLots = join(RACINE, 'outils', 'lots');
  const lots = readdirSync(dossierLots).filter((f) => f.endsWith('.json')).sort();
  const fiches = []; // { lot, fiche, cle }
  const idSource = new Map(); // id source -> id français
  const erreurs = [];
  // `photos` d'une fiche manuelle : id source dont les photos montrent le même mouvement.
  const photosDe = (id) => {
    if (!id) return [];
    if (!parId.has(id)) { erreurs.push(`photos : « ${id} » absent de la base source`); return []; }
    return parId.get(id).images.map((p) => URL_BASE + 'exercises/' + p);
  };

  for (const f of lots) {
    const lot = f.replace(/\.json$/, '');
    const entrees = JSON.parse(readFileSync(join(dossierLots, f), 'utf8'));
    for (const [cle, t] of Object.entries(entrees)) {
      let fiche;
      if (t.manuel) {
        fiche = {
          id: t.id || slug(t.nom), nom: t.nom, zones: t.zones, muscles: t.muscles, materiel: t.materiel, niveau: t.niveau,
          categorie: t.categorie, consignes: t.consignes, erreurs: t.erreurs, sollicite: t.sollicite || [],
          alternativeDouce: t.alternative || null, images: photosDe(t.photos), source: { nom: 'MotivFit', licence: 'domaine public' }
        };
        idSource.set(cle, fiche.id);
      } else {
        const e = parId.get(cle);
        if (!e) { erreurs.push(`${f} : « ${cle} » absent de la base source`); continue; }
        if (!compatibles.includes(e)) { erreurs.push(`${f} : « ${cle} » matériel non compatible (${e.equipment})`); continue; }
        const cat = t.categorie || categorieDe(e);
        const muscles = [...new Set([...e.primaryMuscles, ...e.secondaryMuscles])].map((m) => MUSCLES[m]);
        let zones = [...new Set(e.primaryMuscles.map((m) => ZONE_MUSCLE[m]))];
        if (cat === 'etirement' || cat === 'mobilite') zones = ['mobilite', ...zones];
        if (cat === 'cardio' || cat === 'pliometrie') zones = ['corps-entier', ...zones];
        let materiel = t.materiel || [...EQUIPEMENT[e.equipment]];
        if (!t.materiel && ['dumbbell', 'barbell', 'e-z curl bar'].includes(e.equipment) &&
            /Bench|Incline|Decline|Preacher|Lying|Seated|Head On|Floor Press|Tate|Skull|Pullover/i.test(e.id.replace(/_/g, ' '))) {
          if (!/Floor/i.test(e.id)) materiel.push('banc');
        }
        if (!materiel.length) materiel = ['poids-corps'];
        fiche = {
          id: t.id || slug(t.nom), nom: t.nom, zones: t.zones || zones, muscles, materiel,
          niveau: t.niveau || NIVEAU[e.level], categorie: cat, consignes: t.consignes, erreurs: t.erreurs,
          sollicite: t.sollicite || sollicitationsDe(e, cat), alternativeDouce: t.alternative || null,
          images: e.images.map((p) => URL_BASE + 'exercises/' + p),
          source: { nom: 'free-exercise-db', id: e.id, licence: 'Unlicense (domaine public)' }
        };
        fiche._muscle = e.primaryMuscles[0];
        idSource.set(cle, fiche.id);
      }
      if (fiche.categorie === 'pliometrie' && !fiche.sollicite.includes('genoux')) fiche.sollicite.unshift('genoux');
      fiches.push({ lot, fiche, cle });
    }
  }

  // Alternatives : explicites (id source ou id français), sinon cherchées automatiquement.
  const ids = new Set(fiches.map((x) => x.fiche.id));
  const famille = (c) => (c === 'etirement' || c === 'mobilite' ? 'souplesse' : c === 'cardio' || c === 'pliometrie' ? 'cardio' : 'force');
  for (const { fiche } of fiches) {
    if (fiche.alternativeDouce) {
      fiche.alternativeDouce = idSource.get(fiche.alternativeDouce) || fiche.alternativeDouce;
      if (!ids.has(fiche.alternativeDouce)) erreurs.push(`${fiche.id} : alternative inconnue « ${fiche.alternativeDouce} »`);
      continue;
    }
    if (!fiche.sollicite.length) continue;
    const S = new Set(fiche.sollicite);
    // Même famille, moins de zones sensibles, niveau égal ou plus facile, au moins une zone du corps en commun ;
    // on préfère le même muscle principal, le plus de muscles en commun, puis le même matériel.
    const zonesCorps = (x) => x.zones.filter((z) => z !== 'mobilite' && z !== 'corps-entier');
    const score = (y) => (y._muscle && y._muscle === fiche._muscle ? 1 : 0) +
      2 * y.muscles.filter((m) => fiche.muscles.includes(m)).length + (y.materiel.some((m) => fiche.materiel.includes(m)) ? 1 : 0);
    const cands = fiches.map((x) => x.fiche).filter((y) => y !== fiche &&
      y.sollicite.every((z) => S.has(z)) && y.sollicite.length < S.size && y.niveau <= fiche.niveau &&
      famille(y.categorie) === famille(fiche.categorie) && zonesCorps(y).some((z) => zonesCorps(fiche).includes(z)) &&
      // en souplesse : même muscle principal ; en force : au moins un muscle en commun
      (famille(fiche.categorie) === 'souplesse' ? !fiche._muscle || y._muscle === fiche._muscle : y.muscles.some((m) => fiche.muscles.includes(m))));
    cands.sort((a, b) => a.sollicite.length - b.sollicite.length || score(b) - score(a) || a.id.localeCompare(b.id));
    fiche.alternativeDouce = cands[0] ? cands[0].id : null;
  }

  // Contrôles de base (les tests node --test vérifient le reste).
  const vus = new Set();
  const matOk = new Set(MATERIEL.map((m) => m.id));
  const solOk = new Set(ZONES_SENSIBLES.map((z) => z.id));
  const zonOk = new Set(ZONES.map((z) => z.id));
  const catOk = new Set(CATEGORIES.map((c) => c.id));
  for (const { fiche: x, cle } of fiches) {
    if (vus.has(x.id)) erreurs.push(`id en double : ${x.id} (${cle})`);
    vus.add(x.id);
    x.materiel.forEach((m) => matOk.has(m) || erreurs.push(`${x.id} : matériel inconnu ${m}`));
    x.sollicite.forEach((m) => solOk.has(m) || erreurs.push(`${x.id} : zone sensible inconnue ${m}`));
    x.zones.forEach((m) => zonOk.has(m) || erreurs.push(`${x.id} : zone inconnue ${m}`));
    if (!catOk.has(x.categorie)) erreurs.push(`${x.id} : catégorie inconnue ${x.categorie}`);
  }
  if (erreurs.length) { console.error(erreurs.join('\n')); process.exit(1); }

  // Écriture : un fichier par lot.
  const dossier = join(RACINE, 'donnees');
  mkdirSync(dossier, { recursive: true });
  const parLot = {};
  for (const { lot, fiche } of fiches) { delete fiche._muscle; (parLot[lot] ||= []).push(fiche); }
  for (const [lot, liste] of Object.entries(parLot)) {
    writeFileSync(join(dossier, `exercices-${lot}.json`), JSON.stringify(liste, null, 1) + '\n');
  }
  writeFileSync(join(dossier, 'index.json'), JSON.stringify({
    source: 'free-exercise-db (Unlicense) + exercices MotivFit', images: URL_BASE + 'exercises/',
    fichiers: Object.keys(parLot).map((l) => `exercices-${l}.json`), total: fiches.length
  }, null, 1) + '\n');
  console.log(`${fiches.length} exercices écrits dans donnees/ (${Object.entries(parLot).map(([l, v]) => l + ' ' + v.length).join(', ')})`);

  if (process.argv.includes('--candidats')) {
    const pris = new Set(fiches.map((x) => x.cle));
    const reste = compatibles.filter((e) => !pris.has(e.id));
    console.log(`\n${reste.length} compatibles non retenus :\n` + reste.map((e) => `${e.id} (${e.equipment}, ${e.category})`).join('\n'));
  }
}

if (process.argv.includes('--telecharger')) await telecharger();
else construire();

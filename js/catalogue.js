// Logique pure du catalogue d'exercices : recherche, filtres, version douce, variantes.
// Aucun accès au DOM ni au réseau ici (testé avec node --test).

// Minuscules sans accents, pour chercher « epaule » comme « Épaule ».
export const normaliser = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Noms anglais courants des exercices écrits à la main (les autres gardent leur nom d'origine dans source.id).
export const ALIAS = {
  'coquillage': 'clamshell', 'coquillage-a-l-elastique': 'clamshell band', 'chien-d-arret-bras-et-jambe-opposes': 'bird dog',
  'chaise-contre-le-mur': 'wall sit', 'pompes-sur-les-genoux': 'knee push up pushup', 'pompes-contre-le-mur': 'wall push up pushup',
  'marche-sur-place-genoux-hauts': 'high knees march', 'swing-a-deux-mains-au-kettlebell': 'kettlebell swing',
  'montee-sur-pointes-au-poids-du-corps': 'calf raise', 'montee-sur-pointes-sur-le-premier-barreau': 'calf raise wall bars',
  'gainage-sur-les-genoux': 'plank knees', 'ouverture-de-hanche-a-quatre-pattes': 'fire hydrant',
  'abduction-de-hanche-allonge-sur-le-cote': 'side lying hip abduction leg raise', 'respiration-lente-de-retour-au-calme': 'breathing cool down',
  'suspension-a-la-barre': 'dead hang', 'releve-de-genoux-suspendu': 'hanging knee raise', 'releve-de-genoux-dos-a-l-espalier': 'knee raise wall bars',
  'traction-negative': 'negative pull up pullup', 'pompes-inclinees-sur-un-barreau': 'incline push up pushup',
  'squat-tenu-a-l-espalier': 'assisted squat', 'fente-tenue-a-l-espalier': 'assisted lunge', 'pont-fessier-pieds-sur-un-barreau': 'glute bridge',
  'equilibre-sur-une-jambe-a-l-espalier': 'single leg balance', 'etirement-des-ischios-pied-sur-un-barreau': 'hamstring stretch',
  'etirement-des-pectoraux-au-montant-de-l-espalier': 'chest stretch', 'etirement-du-flanc-tenu-a-l-espalier': 'side stretch',
  'rotation-du-buste-tenu-a-l-espalier': 'torso rotation twist', 'grimpeur-en-appui-sur-l-espalier': 'mountain climber',
  'marche-de-l-ours': 'bear crawl', 'marche-du-fermier-halteres': 'farmer walk carry', 'position-creuse-gainage-sur-le-dos': 'hollow body hold',
  'gainage-de-copenhague-genou-sur-le-banc': 'copenhagen plank', 'squat-cosaque': 'cossack squat', 'pompes-en-v-fesses-hautes': 'pike push up pushup',
  'releve-des-orteils-dos-au-mur': 'tibialis raise', 'rowing-assis-a-l-elastique': 'seated band row', 'tirage-vertical-a-l-elastique-espalier': 'band lat pulldown',
  'step-up-au-step': 'step up montee sur marche', 'step-down-au-step': 'step down descente', 'montee-laterale-au-step': 'lateral step up',
  'montee-croisee-au-step': 'crossover step up', 'pas-de-base-au-step-cardio': 'basic step aerobic', 'pas-en-v-au-step': 'v step aerobic',
  'touches-de-pointe-sur-le-step': 'toe taps step', 'saut-sur-le-step': 'box jump', 'hip-thrust-au-poids-du-corps-epaules-sur-le-step': 'hip thrust glute bridge',
  'pedalage-doux-d-echauffement-home-trainer': 'velo bike warm up cycling', 'endurance-a-allure-reguliere-home-trainer': 'velo bike endurance cycling',
  'fractionne-30-30-home-trainer': 'velo bike interval cycling', 'pedalage-en-danseuse-home-trainer': 'velo bike standing cycling',
  'equilibre-sur-une-jambe-yeux-fermes': 'balance single leg eyes closed', 'marche-talon-pointe-en-ligne': 'equilibre balance tandem walk heel toe',
  'flamant-avec-atteintes-etoile': 'equilibre balance star excursion reach', 'equilibre-pieds-l-un-devant-l-autre-sur-le-step': 'balance tandem stance',
  'pallof-press-sur-une-jambe-elastique': 'equilibre balance single leg pallof', 'kettlebell-autour-de-la-taille-sur-une-jambe': 'equilibre balance single leg around the world',
  'marche-sur-la-pointe-des-pieds': 'equilibre balance toe walk', 'equilibre-en-t-planche-debout': 'balance t single leg',
  'avion-de-hanche-tenu-a-l-espalier': 'equilibre balance hip airplane',
  // Barres à dips : titres en anglais (choix de Thierry), donc mots français pour les retrouver.
  'parallel-bar-triceps-dips': 'barres a dips dips triceps',
  'parallel-bar-chest-dips': 'barres a dips dips poitrine pectoraux',
  'feet-assisted-dips': 'barres a dips dips assistés aidés pieds au sol',
  'negative-dips': 'barres a dips dips négatifs excentriques descente lente',
  'neutral-grip-incline-push-up': 'barres a dips pompes inclinées prise neutre',
  'bodyweight-triceps-extension': 'barres a dips extension triceps au poids du corps',
  'dip-support-hold': 'barres a dips appui tendu maintien gainage épaules',
  'scapular-dips': 'barres a dips dips d omoplates abaissement épaules',
  'bent-knee-inverted-row': 'barres a dips rowing inversé tirage australien genoux pliés traction australienne',
  'straight-leg-inverted-row': 'barres a dips rowing inversé tirage australien jambes tendues traction australienne',
  'neutral-grip-inverted-row': 'barres a dips rowing inversé prise neutre tirage australien',
  'underhand-inverted-row': 'barres a dips rowing inversé supination biceps tirage australien',
  'feet-elevated-inverted-row': 'barres a dips rowing inversé pieds surélevés tirage australien',
  'parallel-bar-knee-raises': 'barres a dips relevé de genoux en appui barres parallèles',
  'parallel-bar-leg-raises': 'barres a dips relevé de jambes tendues en appui barres parallèles',
  'oblique-knee-raises': 'barres a dips relevé de genoux obliques en appui barres parallèles',
  'supported-bicycle-kicks': 'barres a dips pédalage abdos en appui barres parallèles',
  'tuck-hold': 'barres a dips maintien genoux groupés équerre groupée',
  'l-sit-hold': 'barres a dips équerre maintien jambes tendues',
  'supported-squat': 'barres a dips squat assisté tenu aux barres',
  'supported-reverse-lunge': 'barres a dips fente arrière assistée tenue aux barres',
  'supported-single-leg-deadlift': 'barres a dips soulevé de terre une jambe assisté tenu aux barres',
  'supported-single-leg-calf-raise': 'barres a dips montée sur pointe une jambe mollets tenue aux barres',
  'supported-high-knees-march': 'barres a dips marche genoux hauts tenue aux barres échauffement',
  'supported-heel-kicks': 'barres a dips talons fesses tenus aux barres échauffement',
  'supported-front-leg-swings': 'barres a dips balancement de jambe avant arrière tenu échauffement',
  'supported-side-leg-swings': 'barres a dips balancement de jambe latéral tenu échauffement',
  'supported-hip-circles': 'barres a dips cercles de hanche tenus échauffement',
  'supported-scapular-shrugs': 'barres a dips mobilité des omoplates pieds au sol échauffement épaules',
  'supported-ankle-rocks': 'barres a dips mobilité des chevilles bascule talons pointes échauffement',
  'supported-single-leg-balance': 'barres a dips équilibre sur une jambe tenu échauffement',
  'supported-deep-squat-hold': 'barres a dips squat profond tenu mobilité hanches',
  'supported-lat-stretch': 'barres a dips étirement grand dorsal dos récupération',
  'kneeling-chest-stretch': 'barres a dips étirement pectoraux à genoux récupération',
  'supported-quad-stretch': 'barres a dips étirement quadriceps debout récupération',
  'supported-hip-flexor-stretch': 'barres a dips étirement psoas fléchisseurs de hanche récupération',
  'supported-hamstring-stretch': 'barres a dips étirement ischio-jambiers récupération',
  'supported-calf-stretch': 'barres a dips étirement mollets récupération',
  'supported-figure-four-stretch': 'barres a dips étirement fessiers en quatre récupération',
  'supported-adductor-stretch': 'barres a dips étirement adducteurs fente latérale récupération',
  'supported-side-bend-stretch': 'barres a dips étirement du flanc inclinaison latérale récupération'
};

// Groupes musculaires pour un tri fin (plus précis que les 8 zones). `vue` : face ou dos du schéma du corps.
export const GROUPES = [
  { id: 'pectoraux', nom: 'Pectoraux', vue: 'face', muscles: ['pectoraux'] },
  { id: 'epaules', nom: 'Épaules', vue: 'face', muscles: ['épaules (deltoïdes)'] },
  { id: 'biceps', nom: 'Biceps', vue: 'face', muscles: ['biceps'] },
  { id: 'avant-bras', nom: 'Avant-bras', vue: 'face', muscles: ['avant-bras'] },
  { id: 'abdos', nom: 'Abdos', vue: 'face', muscles: ['abdominaux'] },
  { id: 'quadriceps', nom: 'Quadriceps', vue: 'face', muscles: ['quadriceps'] },
  { id: 'adducteurs', nom: 'Adducteurs', vue: 'face', muscles: ['adducteurs'] },
  { id: 'abducteurs', nom: 'Abducteurs', vue: 'face', muscles: ['abducteurs (moyen fessier)'] },
  { id: 'trapezes', nom: 'Trapèzes', vue: 'dos', muscles: ['trapèzes', 'cou'] },
  { id: 'dos', nom: 'Dos / grand dorsal', vue: 'dos', muscles: ['grand dorsal', 'milieu du dos'] },
  { id: 'lombaires', nom: 'Lombaires', vue: 'dos', muscles: ['bas du dos'] },
  { id: 'triceps', nom: 'Triceps', vue: 'dos', muscles: ['triceps'] },
  { id: 'fessiers', nom: 'Fessiers', vue: 'dos', muscles: ['fessiers'] },
  { id: 'ischios', nom: 'Ischio-jambiers', vue: 'dos', muscles: ['ischio-jambiers'] },
  { id: 'mollets', nom: 'Mollets', vue: 'dos', muscles: ['mollets'] }
];
const GROUPE_DU_MUSCLE = new Map(GROUPES.flatMap((g) => g.muscles.map((m) => [m, g.id])));
export const groupesDe = (ex) => [...new Set(ex.muscles.map((m) => GROUPE_DU_MUSCLE.get(m)).filter(Boolean))];

// Exercices proposés selon la partie de la séance.
export function pourPartie(ex, partie) {
  if (partie === 'echauffement') return ['mobilite', 'cardio', 'equilibre'].includes(ex.categorie) && ex.niveau === 1;
  if (partie === 'retour') return ex.categorie === 'etirement' || ex.categorie === 'mobilite' || ex.materiel.includes('rouleau');
  return true;
}

// Texte cherché : nom français, nom anglais d'origine, alias, muscles.
const texteRecherche = (e) => [e.nom, e.source?.id?.replace(/_/g, ' '), ALIAS[e.id], ...(e.muscles || [])].filter(Boolean).join(' ');

// Prépare la bibliothèque : index par id + textes normalisés pour le tri et la recherche.
export function preparer(exercices) {
  const liste = exercices.map((e) => ({ ...e, _tri: normaliser(e.nom), _cle: normaliser(texteRecherche(e)) }))
    .sort((a, b) => a._tri.localeCompare(b._tri));
  return { liste, parId: new Map(liste.map((e) => [e.id, e])) };
}

// Tous les mots tapés doivent apparaître (ordre libre, accents ignorés) dans le nom, le nom anglais ou les muscles.
export function correspondRecherche(ex, texte) {
  const mots = normaliser(texte).split(/\s+/).filter(Boolean);
  const cle = ex._cle ?? normaliser(texteRecherche(ex));
  return mots.every((m) => cle.includes(m));
}

// Faisable si chaque matériel demandé est dans la sélection.
export const faisableAvec = (ex, materiel) => ex.materiel.every((m) => materiel.includes(m));

export const estSensible = (ex, zonesSensibles) => ex.sollicite.some((z) => zonesSensibles.includes(z));

// Filtres : { texte, zones: [], groupes: [], partie, materiel: [] | null, categorie, niveau, doux, zonesSensibles: [] }
// Avec « doux », un exercice qui sollicite une zone sensible est remplacé par son alternative douce
// (si elle passe les autres filtres et n'est pas elle-même sensible), sinon il est caché.
// Renvoie [{ ex, remplace }] où `remplace` est l'exercice d'origine quand on montre sa version douce.
export function filtrer(bib, f = {}) {
  const sens = f.zonesSensibles || [];
  const passe = (e) =>
    (!f.zones?.length || e.zones.some((z) => f.zones.includes(z))) &&
    (!f.groupes?.length || groupesDe(e).some((g) => f.groupes.includes(g))) &&
    (!f.partie || pourPartie(e, f.partie)) &&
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

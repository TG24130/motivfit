import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normaliser, preparer, filtrer, alternativeDouce, variantes, zonesTouchees, groupesDe, pourPartie, GROUPES, ALIAS } from '../js/catalogue.js';

const ex = (id, nom, o = {}) => ({ id, nom, zones: ['jambes'], muscles: ['quadriceps'], materiel: ['poids-corps'], niveau: 1,
  categorie: 'renforcement', sollicite: [], alternativeDouce: null, images: [], ...o });

const bib = preparer([
  ex('squat', 'Squat sauté', { sollicite: ['genoux'], alternativeDouce: 'pont', niveau: 2 }),
  ex('pont', 'Pont fessier', { muscles: ['fessiers'] }),
  ex('fente', 'Fente arrière', { sollicite: ['genoux'], alternativeDouce: 'chaise' }),
  ex('chaise', 'Chaise au mur', { sollicite: ['genoux'] }),
  ex('curl', 'Curl haltères', { zones: ['bras'], muscles: ['biceps'], materiel: ['halteres'] }),
  ex('squat-barre', 'Squat barre', { materiel: ['barre', 'disques'], niveau: 3 }),
  ex('squat-poids', 'Squat au poids du corps')
]);

test('normaliser : accents et casse ignorés', () => {
  assert.equal(normaliser('  Épaules Élastique '), 'epaules elastique');
});

test('recherche : mots dans le désordre, sans accents', () => {
  assert.deepEqual(filtrer(bib, { texte: 'saute SQUAT' }).map((r) => r.ex.id), ['squat']);
  assert.deepEqual(filtrer(bib, { texte: 'FENTE arriere' }).map((r) => r.ex.id), ['fente']);
  assert.equal(filtrer(bib, {}).length, 7);
});

test('filtres zones, matériel, catégorie, niveau', () => {
  assert.deepEqual(filtrer(bib, { zones: ['bras'] }).map((r) => r.ex.id), ['curl']);
  const sansBarre = filtrer(bib, { materiel: ['poids-corps', 'halteres'] }).map((r) => r.ex.id);
  assert.ok(!sansBarre.includes('squat-barre') && sansBarre.includes('curl'));
  assert.ok(filtrer(bib, { materiel: ['barre'] }).every((r) => r.ex.id !== 'squat-barre'), 'disques manquants');
  assert.deepEqual(filtrer(bib, { niveau: '3' }).map((r) => r.ex.id), ['squat-barre']);
  assert.equal(filtrer(bib, { categorie: 'cardio' }).length, 0);
});

test('doux : remplace par l\'alternative ou cache, sans doublon', () => {
  const r = filtrer(bib, { doux: true, zonesSensibles: ['genoux'] });
  const ids = r.map((x) => x.ex.id);
  assert.ok(!ids.includes('squat') && !ids.includes('fente') && !ids.includes('chaise'));
  assert.equal(ids.filter((i) => i === 'pont').length, 1);
  // Alternative montrée seule si l'original passe la recherche mais pas elle.
  assert.equal(filtrer(bib, { texte: 'squat saute', doux: true, zonesSensibles: ['genoux'] })[0]?.remplace?.id, 'squat');
  // Sans zone sensible, « doux » ne change rien.
  assert.equal(filtrer(bib, { doux: true, zonesSensibles: [] }).length, 7);
});

test('alternative douce et zones touchées', () => {
  assert.equal(alternativeDouce(bib, bib.parId.get('squat'), ['genoux']).id, 'pont');
  assert.equal(alternativeDouce(bib, bib.parId.get('fente'), ['genoux']), null, 'chaise sollicite aussi les genoux');
  assert.deepEqual(zonesTouchees(bib.parId.get('squat'), ['genoux', 'dos']), ['genoux']);
});

test('variantes : même muscle, niveau voisin, matériel dispo préféré', () => {
  const v = variantes(bib, bib.parId.get('squat'), { materiel: ['poids-corps'] });
  assert.ok(v.faciles.some((e) => e.id === 'squat-poids') && !v.faciles.some((e) => e.id === 'pont'));
  assert.equal(v.faciles[0].materiel[0], 'poids-corps');
  assert.deepEqual(v.difficiles.map((e) => e.id), ['squat-barre']);
});

test('vraie bibliothèque : tous les exercices, filtres cohérents', () => {
  const D = new URL('../donnees/', import.meta.url);
  const idx = JSON.parse(readFileSync(new URL('index.json', D), 'utf8'));
  const vraie = preparer(idx.fichiers.flatMap((f) => JSON.parse(readFileSync(new URL(f, D), 'utf8'))));
  assert.equal(filtrer(vraie, {}).length, idx.total);
  const doux = filtrer(vraie, { doux: true, zonesSensibles: ['genoux', 'ischios'] });
  assert.ok(doux.length > 200 && doux.every((r) => !r.ex.sollicite.some((z) => z === 'genoux' || z === 'ischios')));
  assert.ok(filtrer(vraie, { texte: 'epaule' }).length > 0);
});

test('service worker : chaque fichier de la bibliothèque est mis en cache', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const idx = JSON.parse(readFileSync(new URL('../donnees/index.json', import.meta.url), 'utf8'));
  const zones = [...sw.matchAll(/'([a-z-]+)'/g)].map((m) => `exercices-${m[1]}.json`);
  for (const f of idx.fichiers) assert.ok(zones.includes(f), f);
});

const vraie = () => {
  const D = new URL('../donnees/', import.meta.url);
  const idx = JSON.parse(readFileSync(new URL('index.json', D), 'utf8'));
  return preparer(idx.fichiers.flatMap((f) => JSON.parse(readFileSync(new URL(f, D), 'utf8'))));
};

test('recherche aussi dans les noms anglais, les alias et les muscles', () => {
  const b = vraie();
  const noms = (t) => filtrer(b, { texte: t }).map((r) => r.ex.id);
  assert.ok(noms('clamshell').includes('coquillage'));
  assert.ok(noms('bird dog').includes('chien-d-arret-bras-et-jambe-opposes'));
  assert.ok(noms('crunches').length > 0);
  assert.ok(noms('butterfly').length > 0);
  assert.ok(noms('ischio').length > 10);
  for (const id of Object.keys(ALIAS)) assert.ok(b.parId.has(id), `alias sans exercice : ${id}`);
});

test('groupes musculaires et parties de séance', () => {
  const b = vraie();
  const tous = new Set(b.liste.flatMap((e) => e.muscles));
  for (const m of tous) assert.ok(GROUPES.some((g) => g.muscles.includes(m)), `muscle sans groupe : ${m}`);
  const fess = filtrer(b, { groupes: ['fessiers'] }).map((r) => r.ex);
  assert.ok(fess.length > 20 && fess.every((e) => groupesDe(e).includes('fessiers')));
  const ech = filtrer(b, { partie: 'echauffement' }).map((r) => r.ex);
  assert.ok(ech.length >= 20 && ech.every((e) => e.niveau === 1 && ['mobilite', 'cardio', 'equilibre'].includes(e.categorie)));
  const ret = filtrer(b, { partie: 'retour' }).map((r) => r.ex);
  assert.ok(ret.length >= 40 && ret.every((e) => pourPartie(e, 'retour')));
  assert.ok(!ret.some((e) => e.categorie === 'cardio' && !e.materiel.includes('rouleau')));
});

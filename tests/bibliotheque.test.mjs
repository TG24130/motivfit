import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MATERIEL, ZONES_SENSIBLES, ZONES, CATEGORIES } from '../js/modele.js';
import { groupesDe, normaliser, ALIAS, pourPartie, correspondRecherche } from '../js/catalogue.js';

const DOSSIER = new URL('../donnees/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', DOSSIER), 'utf8'));
const fichiers = readdirSync(DOSSIER).filter((f) => /^exercices-.+\.json$/.test(f)).sort();
const exercices = fichiers.flatMap((f) => JSON.parse(readFileSync(new URL(f, DOSSIER), 'utf8')));
const parId = new Map(exercices.map((e) => [e.id, e]));

const ids = (liste) => new Set(liste.map((x) => x.id));
const MAT = ids(MATERIEL), SENS = ids(ZONES_SENSIBLES), ZON = ids(ZONES), CAT = ids(CATEGORIES);
const CHAMPS = ['id', 'nom', 'zones', 'muscles', 'materiel', 'niveau', 'categorie', 'consignes', 'erreurs',
  'sollicite', 'alternativeDouce', 'images', 'source'];

test('index : tous les fichiers listés, total exact', () => {
  assert.deepEqual([...index.fichiers].sort(), fichiers);
  assert.equal(index.total, exercices.length);
});

test('entre 450 et 560 exercices', () => {
  assert.ok(exercices.length >= 450 && exercices.length <= 560, `${exercices.length} exercices`);
});

test('identifiants uniques', () => {
  assert.equal(parId.size, exercices.length);
});

test('schéma valide pour chaque exercice', () => {
  for (const e of exercices) {
    const ou = `(${e.id})`;
    assert.deepEqual(Object.keys(e), CHAMPS, ou);
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, ou);
    assert.ok(typeof e.nom === 'string' && e.nom.length > 2, ou);
    assert.ok(e.zones.length >= 1 && e.zones.every((z) => ZON.has(z)), ou + ' zones');
    assert.ok(e.muscles.length >= 1 && e.muscles.every((m) => typeof m === 'string' && m), ou + ' muscles');
    assert.ok(e.materiel.length >= 1 && e.materiel.every((m) => MAT.has(m)), ou + ' matériel');
    assert.ok([1, 2, 3].includes(e.niveau), ou + ' niveau');
    assert.ok(CAT.has(e.categorie), ou + ' catégorie');
    assert.ok(e.consignes.length >= 3 && e.consignes.length <= 5, ou + ' consignes');
    assert.ok(e.erreurs.length >= 2 && e.erreurs.length <= 3, ou + ' erreurs');
    for (const t of [...e.consignes, ...e.erreurs]) assert.ok(typeof t === 'string' && t.length > 5, ou);
    assert.ok(e.sollicite.every((s) => SENS.has(s)), ou + ' zones sensibles');
    assert.equal(new Set(e.sollicite).size, e.sollicite.length, ou + ' doublon sollicite');
    assert.ok(e.images.length === 0 || e.images.length === 2, ou + ' images');
    e.images.forEach((u) => assert.match(u, /^https:\/\/raw\.githubusercontent\.com\/yuhonas\/free-exercise-db\/main\/exercises\/.+\.jpg$/, ou));
    assert.ok(e.source && typeof e.source.nom === 'string' && e.source.licence, ou + ' source');
  }
});

test('alternatives douces : existent et ne sollicitent pas plus de zones sensibles', () => {
  for (const e of exercices) {
    if (e.alternativeDouce === null) continue;
    const a = parId.get(e.alternativeDouce);
    assert.ok(a, `${e.id} : alternative ${e.alternativeDouce} introuvable`);
    assert.notEqual(a.id, e.id);
    assert.ok(a.sollicite.every((s) => e.sollicite.includes(s)), `${e.id} -> ${a.id} sollicite plus`);
  }
});

const doublons = (valeurs) => valeurs.filter((v, i) => valeurs.indexOf(v) !== i);

test('aucun doublon : noms (sans accents ni ponctuation), ids et exercices source', () => {
  const noms = exercices.map((e) => normaliser(e.nom).replace(/[^a-z0-9]+/g, ' ').trim());
  assert.deepEqual(doublons(noms), [], 'noms en double');
  assert.deepEqual(doublons(exercices.map((e) => e.id)), [], 'ids en double');
  const sources = exercices.filter((e) => e.source.id).map((e) => e.source.id);
  assert.deepEqual(doublons(sources), [], 'exercice source repris deux fois');
});

test('chaque exercice est rangé dans au moins un groupe musculaire', () => {
  for (const e of exercices) assert.ok(groupesDe(e).length >= 1, e.id);
});

test('pliométrie (sauts) marquée genoux', () => {
  for (const e of exercices.filter((x) => x.categorie === 'pliometrie')) assert.ok(e.sollicite.includes('genoux'), e.id);
});

test('chaque grande zone et chaque catégorie sont bien fournies', () => {
  for (const z of ZON) assert.ok(exercices.filter((e) => e.zones.includes(z)).length >= 20, z);
  for (const c of CAT) assert.ok(exercices.some((e) => e.categorie === c), c);
});

test('textes en français (pas de reste de la source anglaise)', () => {
  const anglais = /\b(the|with|your|and|this|starting position|repeat|then)\b/i;
  for (const e of exercices) {
    for (const t of [e.nom, ...e.consignes, ...e.erreurs]) assert.doesNotMatch(t, anglais, `${e.id} : « ${t} »`);
  }
});

test('alias de recherche : chaque clé désigne un exercice existant', () => {
  for (const id of Object.keys(ALIAS)) assert.ok(parId.has(id), id);
});

test('step et home trainer : matériel connu, exercices présents', () => {
  for (const m of ['step', 'home-trainer']) {
    assert.ok(MAT.has(m), m);
    assert.ok(exercices.some((e) => e.materiel.includes(m)), m);
  }
});

test('barres à dips : corps de séance, échauffement et retour au calme, retrouvables en français', () => {
  assert.ok(MAT.has('barres-dips'));
  const liste = exercices.filter((e) => e.materiel.includes('barres-dips'));
  const nb = (partie) => liste.filter((e) => pourPartie(e, partie)).length;
  assert.ok(nb('echauffement') >= 5 && nb('retour') >= 5, 'échauffement / retour');
  assert.ok(liste.filter((e) => e.categorie === 'renforcement').length >= 15, 'corps de séance');
  for (const e of liste) assert.ok(correspondRecherche(e, 'barres dips'), e.id);
  // Presque toutes les zones musculaires sont couvertes.
  for (const g of ['pectoraux', 'epaules', 'biceps', 'triceps', 'dos', 'abdos', 'quadriceps', 'fessiers', 'ischios', 'mollets', 'adducteurs', 'abducteurs', 'trapezes'])
    assert.ok(liste.some((e) => groupesDe(e).includes(g)), g);
});

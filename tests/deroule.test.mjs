import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nouvelleSeance, nouvelleSerie, TRANSITION } from '../js/seance.js';
import { construireFile, demarrer, tic, fait, passer, precedent, basculerPause, progression, entreeHistorique,
  repere, dureeFile, PREPARATION, lireReprise } from '../js/deroule.js';

let n = 0;
const id = () => 'id' + ++n;
const ex = (...ids) => ids.map((i) => ({ id: i, detail: '' }));
const serie = (role, format, reglages, ids) => ({ ...nouvelleSerie(role, format, id), reglages: { ...nouvelleSerie(role, format, id).reglages, ...reglages }, exercices: ex(...ids) });
const resume = (file) => file.map((e) => (e.type === 'effort' ? (e.exId ?? 'libre') + ':' + (e.duree ?? e.reps + 'r') : 'R' + e.duree));

// Joue la file seconde par seconde (efforts en répétitions validés par « fait ») et note les sons.
function jouer(file) {
  let m = demarrer(file), sons = [], garde = 0;
  while (!m.fini && garde++ < 10000) {
    const r = m.restant == null ? fait(file, m) : tic(file, m, 1000);
    m = r.m; sons.push(...r.sons);
  }
  return { m, sons };
}

test('circuit : efforts, repos, repos entre tours, préparation au début', () => {
  const s = { ...nouvelleSeance('S', id), series: [serie('principale', 'circuit', { effort: 40, repos: 20, tours: 2, reposTour: 60, dureeFixe: 0 }, ['a', 'b'])] };
  const f = construireFile(s);
  assert.deepEqual(resume(f), ['R' + PREPARATION, 'a:40', 'R20', 'b:40', 'R60', 'a:40', 'R20', 'b:40']);
  assert.equal(f[0].prochain, 1);
  assert.equal(f[2].prochain, 3);
  assert.equal(repere(f[5]), 'SÉRIE A · TOUR 2/2 · EXO 1/2');
});

test('séries × répétitions et Tabata, transition de 30 s entre séries, série vide ignorée', () => {
  const s = { ...nouvelleSeance('S', id), series: [
    serie('echauffement', 'circuit', { effort: 30, repos: 0, tours: 1, dureeFixe: 0 }, ['m']),
    serie('principale', 'series', { series: 2, reps: 12, repos: 45, dureeFixe: 0 }, ['x', 'y']),
    serie('principale', 'tabata', { effort: 20, repos: 10, tours: 3, dureeFixe: 0 }, ['t', 'u']),
    serie('retour', 'circuit', { dureeFixe: 0 }, [])
  ] };
  const f = construireFile(s);
  assert.deepEqual(resume(f), ['R10', 'm:30', 'R' + TRANSITION, 'x:12r', 'R45', 'x:12r', 'R45', 'y:12r', 'R45', 'y:12r',
    'R' + TRANSITION, 't:20', 'R10', 'u:20', 'R10', 't:20']);
  assert.equal(repere(f[5]), 'SÉRIE A · SÉRIE 2/2 · EXO 1/2');
  assert.equal(f[1].lettre, '1');
});

test('durée fixe : tours répétés pour la remplir, ou effort libre sans exercice', () => {
  const s = { ...nouvelleSeance('S', id), series: [
    serie('echauffement', 'circuit', { effort: 30, repos: 10, tours: 1, reposTour: 0, dureeFixe: 5 }, ['a', 'b']), // tour de 70 s
    serie('retour', 'circuit', { dureeFixe: 3 }, [])
  ] };
  const f = construireFile(s);
  assert.equal(f.filter((e) => e.exId === 'a').length, 4); // 300 / 70 ≈ 4 tours
  const libre = f[f.length - 1];
  assert.equal(libre.type, 'effort'); assert.equal(libre.duree, 180); assert.equal(libre.exId, null);
  assert.ok(Math.abs(dureeFile(f) - (PREPARATION + 4 * 70 + 3 * 10 + TRANSITION + 180)) < 1);
});

test('séquence sonore : bips 5-4-3-2-1, BRAVO à la fin de l\'effort, carillon au repos, GO', () => {
  const s = { ...nouvelleSeance('S', id), series: [serie('principale', 'circuit', { effort: 8, repos: 6, tours: 1, dureeFixe: 0 }, ['a', 'b'])] };
  const f = construireFile(s);
  const { m, sons } = jouer(f);
  const bips = (k) => Array(k).fill('bip');
  assert.deepEqual(sons, [
    ...bips(5), 'go',            // préparation 10 s
    ...bips(5), 'bravo', 'carillon', // effort a (8 s)
    ...bips(5), 'go',            // repos 6 s
    ...bips(5), 'bravo'          // effort b, fin de séance
  ]);
  assert.ok(m.fini);
  assert.deepEqual(m.faits, [1, 3]);
});

test('pas de bip au tout début d\'une étape courte, rien pendant la pause', () => {
  const s = { ...nouvelleSeance('S', id), series: [serie('principale', 'tabata', { effort: 4, repos: 3, tours: 2, dureeFixe: 0 }, ['a'])] };
  const f = construireFile(s);
  let m = demarrer(f);
  m = basculerPause(m);
  assert.deepEqual(tic(f, m, 5000).sons, []);
  m = basculerPause(m);
  const { sons } = jouer(f);
  assert.deepEqual(sons, ['bip', 'bip', 'bip', 'bip', 'bip', 'go', 'bip', 'bip', 'bip', 'bravo', 'carillon', 'bip', 'bip', 'go', 'bip', 'bip', 'bip', 'bravo']);
});

test('fait, passer, précédent, progression et historique', () => {
  const s = { ...nouvelleSeance('Lundi', id), series: [serie('principale', 'series', { series: 1, reps: 10, repos: 30, dureeFixe: 0 }, ['x', 'y', 'z'])] };
  const f = construireFile(s); // R10, x, R30, y, R30, z
  let m = demarrer(f);
  ({ m } = tic(f, m, 10000));
  assert.equal(m.i, 1); assert.equal(m.restant, null);
  const r = fait(f, m);
  assert.deepEqual(r.sons, ['bravo', 'carillon']);
  m = r.m;
  assert.equal(m.i, 2);
  ({ m } = passer(f, m)); // saute le repos
  assert.equal(m.i, 3);
  ({ m } = passer(f, m)); // saute l'effort y sans le compter
  assert.deepEqual(m.faits, [1]);
  ({ m } = precedent(f, m)); // retour à y
  assert.equal(m.i, 3);
  assert.ok(progression(f, m) > 0 && progression(f, m) < 1);
  ({ m } = fait(f, m)); ({ m } = passer(f, m)); ({ m } = fait(f, m));
  assert.ok(m.fini);
  m = { ...m, ecoule: 4.6 * 60000 };
  const h = entreeHistorique(s, f, m, new Date('2026-12-15T10:00:00Z'));
  assert.deepEqual(h, { date: '2026-12-15T10:00:00.000Z', seanceId: s.id, seance: 'Lundi', minutes: 5, secondes: 276,
    exercices: ['x', 'y', 'z'], efforts: 3, complete: true,
    perfs: ['x', 'y', 'z'].map((i) => ({ id: i, series: 1, reps: 10, kg: 0, duree: 0 })) });
});

test('séance sans rien à faire : file vide, terminée tout de suite', () => {
  const s = { ...nouvelleSeance('Vide', id) };
  s.series.forEach((x) => { x.reglages.dureeFixe = 0; });
  assert.deepEqual(construireFile(s), []);
  assert.ok(demarrer([]).fini);
});

test('séance interrompue : reprise en pause, refusée si trop vieille, autre profil ou illisible', () => {
  const s = { ...nouvelleSeance('S', id), series: [serie('principale', 'circuit', { effort: 8, repos: 6, tours: 1, dureeFixe: 0 }, ['a', 'b'])] };
  const file = construireFile(s);
  const m = { ...demarrer(file), i: 2, faits: [1] };
  const maintenant = 1_000_000_000;
  const texte = (x) => JSON.stringify({ profil: 'thierry', seance: s, m, source: 'mp3', quand: maintenant - 3600e3, ...x });
  const r = lireReprise(texte(), 'thierry', maintenant);
  assert.equal(r.m.i, 2); assert.equal(r.m.pause, true); assert.deepEqual(r.m.faits, [1]); assert.equal(r.source, 'mp3');
  assert.equal(lireReprise(texte(), 'severine', maintenant), null);
  assert.equal(lireReprise(texte({ quand: maintenant - 25 * 3600e3 }), 'thierry', maintenant), null);
  assert.equal(lireReprise(texte({ m: { ...m, i: 99 } }), 'thierry', maintenant), null);
  assert.equal(lireReprise(texte({ m: { ...m, fini: true } }), 'thierry', maintenant), null);
  assert.equal(lireReprise('{abc', 'thierry', maintenant), null);
  assert.equal(lireReprise(null, 'thierry', maintenant), null);
});

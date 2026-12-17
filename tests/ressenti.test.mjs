import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conseils, appliquer, remplacerKg, ressentiValide, nomRessenti } from '../js/ressenti.js';

const seance = () => ({
  id: 's1', nom: 'Test', series: [
    { id: 'e', role: 'echauffement', format: 'circuit', reglages: { effort: 30 }, exercices: [{ id: 'x' }] },
    { id: 'a', role: 'principale', nom: 'Circuit', format: 'circuit', reglages: { effort: 40 }, exercices: [{ id: 'x' }] },
    { id: 'b', role: 'principale', nom: 'Haltères', format: 'series', reglages: { reps: 10, charge: '6 kg' }, exercices: [{ id: 'y' }] },
    { id: 'c', role: 'principale', nom: 'Pompes', format: 'series', reglages: { reps: 12, charge: '' }, exercices: [{ id: 'z' }] },
    { id: 'd', role: 'principale', nom: 'Tabata', format: 'tabata', reglages: { effort: 20 }, exercices: [{ id: 'z' }] },
    { id: 'v', role: 'principale', nom: 'Vide', format: 'circuit', reglages: { effort: 40 }, exercices: [] },
    { id: 'r', role: 'retour', format: 'series', reglages: { reps: 10 }, exercices: [{ id: 'x' }] }
  ]
});

test('ressenti : valeurs 1 à 4 seulement', () => {
  assert.equal(ressentiValide('3'), 3);
  assert.equal(ressentiValide(0), null);
  assert.equal(ressentiValide(undefined), null);
  assert.equal(nomRessenti(4), 'Très dur');
});

test('Facile et séance complète : on monte le corps de séance seulement, pas le Tabata', () => {
  const c = conseils(seance(), { ressenti: 1, complete: true });
  assert.deepEqual(c.map((x) => [x.serieId, x.reglage, x.a]), [['a', 'effort', 45], ['b', 'charge', '7 kg'], ['c', 'reps', 14]]);
  assert.equal(c[1].texte, 'Haltères : charge 6 → 7 kg');
});

test('Facile mais séance arrêtée avant la fin : rien', () => {
  assert.deepEqual(conseils(seance(), { ressenti: 1, complete: false }), []);
});

test('Correct, Dur ou sans note : on garde', () => {
  for (const r of [2, 3, null]) assert.deepEqual(conseils(seance(), { ressenti: r, complete: true }), []);
});

test('Très dur : on allège, même séance arrêtée', () => {
  const c = conseils(seance(), { ressenti: 4, complete: false });
  assert.deepEqual(c.map((x) => [x.serieId, x.a]), [['a', 35], ['b', '5 kg'], ['c', 10]]);
});

test('bornes : effort 20-60 s, répétitions 5-20, charge jamais à 0', () => {
  const s = seance();
  s.series[1].reglages.effort = 60; s.series[3].reglages.reps = 20; s.series[2].reglages.charge = '1 kg';
  assert.deepEqual(conseils(s, { ressenti: 1, complete: true }).map((x) => x.serieId), ['b']);
  s.series[1].reglages.effort = 20; s.series[3].reglages.reps = 5;
  assert.deepEqual(conseils(s, { ressenti: 4 }).map((x) => x.serieId), []);
});

test('pas de charge : 2 kg au-delà de 10 kg', () => {
  const s = seance(); s.series[2].reglages.charge = 'barre 12 kg';
  assert.equal(conseils(s, { ressenti: 1, complete: true })[1].a, 'barre 14 kg');
  assert.equal(conseils(s, { ressenti: 4 })[1].a, 'barre 10 kg');
});

test('remplacerKg : la plus grande charge, virgule française', () => {
  assert.equal(remplacerKg('2 × 2,5kg', 3.5), '2 × 3,5kg');
  assert.equal(remplacerKg('barre 10 kg + 2 kg', 12), 'barre 12 kg + 2 kg');
  assert.equal(remplacerKg('élastique', 5), 'élastique');
});

test('appliquer : modifie les réglages de la séance', () => {
  const s = seance();
  const n = appliquer(s, conseils(s, { ressenti: 1, complete: true }));
  assert.equal(n, 3);
  assert.equal(s.series[1].reglages.effort, 45);
  assert.equal(s.series[2].reglages.charge, '7 kg');
  assert.equal(s.series[3].reglages.reps, 14);
  assert.equal(s.series[0].reglages.effort, 30);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargeKg, semaines, regularite, serieSemaines, totaux, records, texteMesure, trophees, texteDuree } from '../js/progres.js';

// Séance à la date locale donnée (jour/mois 2026, heure), durée en minutes.
const s = (j, mo, h = 18, min = 30, x = {}) => ({ date: new Date(2026, mo - 1, j, h).toISOString(), seance: 'A', minutes: min, secondes: min * 60, complete: true, ...x });
const maintenant = new Date(2026, 11, 16, 12); // mercredi 16 décembre 2026

test('charge lue dans un texte libre', () => {
  assert.equal(chargeKg('6 kg'), 6);
  assert.equal(chargeKg('barre 10 kg + 2,5kg'), 10);
  assert.equal(chargeKg('élastique rouge'), 0);
  assert.equal(chargeKg(undefined), 0);
});

test('minutes et séances par semaine (lundi → dimanche)', () => {
  const h = [s(14, 12), s(13, 12, 10, 20), s(7, 12), s(1, 12)];
  const w = semaines(h, 3, maintenant);
  assert.deepEqual(w.map((x) => [x.seances, x.minutes]), [[1, 30], [2, 50], [1, 30]]);
  assert.equal(new Date(w[2].debut).getDay(), 1);
});

test('régularité : semaine en cours comptée seulement si l’objectif est atteint', () => {
  assert.equal(regularite([], 3, maintenant), null);
  // semaine du 30/11 : 3, du 7/12 : 1, en cours : 1 → (3 + 1) / 6
  const h = [s(30, 11), s(2, 12), s(4, 12), s(8, 12), s(14, 12)];
  assert.equal(regularite(h, 3, maintenant), 67);
  assert.equal(regularite([s(14, 12)], 3, maintenant), 100);
  assert.equal(regularite([...h, s(15, 12), s(16, 12, 8)], 3, maintenant), 78);
});

test('séries de semaines à l’objectif', () => {
  const h = [s(23, 11), s(25, 11), s(1, 12), s(3, 12), s(7, 12), s(9, 12), s(14, 12)];
  assert.deepEqual(serieSemaines(h, 2, maintenant), { actuelle: 3, meilleure: 3 });
  assert.deepEqual(serieSemaines([...h, s(15, 12)], 2, maintenant), { actuelle: 4, meilleure: 4 });
  assert.deepEqual(serieSemaines([s(23, 11), s(25, 11)], 2, maintenant), { actuelle: 0, meilleure: 1 });
});

test('totaux, y compris les anciennes entrées sans secondes', () => {
  assert.deepEqual(totaux([s(1, 12), { date: new Date(2026, 11, 2).toISOString(), minutes: 10, complete: false }]), { seances: 2, minutes: 40, completes: 1 });
});

test('records : charge d’abord, puis répétitions, puis durée ; écart avec le record précédent', () => {
  const h = [
    s(1, 12, 18, 30, { perfs: [{ id: 'squat', reps: 10, kg: 6 }, { id: 'pompes', reps: 8 }, { id: 'planche', duree: 40 }] }),
    s(3, 12, 18, 30, { perfs: [{ id: 'squat', reps: 12, kg: 8 }, { id: 'pompes', reps: 6 }] }),
    s(5, 12) // ancienne entrée sans perfs
  ];
  const r = records(h);
  assert.deepEqual(r.map((x) => [x.id, x.mesure, x.val, x.delta]), [['squat', 'kg', 8, 2], ['pompes', 'reps', 8, 0], ['planche', 'duree', 40, 0]]);
  assert.equal(texteMesure('kg', 2.5), '2,5 kg');
  assert.equal(texteMesure('kg', 2, true), '+2 kg');
  assert.equal(texteMesure('reps', 12), '12 reps');
  assert.equal(texteMesure('duree', 110), '1 min 50');
  assert.equal(texteMesure('duree', 10, true), '+10 s');
});

test('trophées', () => {
  const vide = trophees([], 3, maintenant);
  assert.ok(vide.every((t) => !t.obtenu));
  const h = [s(1, 12, 7, 20, { perfs: [{ id: 'a', reps: 8 }] }), s(2, 12, 18, 30, { complete: false, perfs: [{ id: 'a', reps: 10 }] })];
  const ok = trophees(h, 2, maintenant).filter((t) => t.obtenu).map((t) => t.id);
  assert.deepEqual(ok, ['premiere', 'complete', 'semaine', 'record', 'leve-tot']);
});

test('durée lisible', () => {
  assert.equal(texteDuree(45), '45 s');
  assert.equal(texteDuree(24 * 60), '24 min');
  assert.equal(texteDuree(65 * 60), '1 h 05');
});

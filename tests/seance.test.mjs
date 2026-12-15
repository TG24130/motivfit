import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nouvelleSeance, nouvelleSerie, dureeSerie, dureeSeance, verifier, dupliquer, deplacer, etiquettes,
  changerFormat, normaliserSeance, formaterDuree, resumeSerie, TRANSITION } from '../js/seance.js';
import { etatInitial } from '../js/modele.js';
import { exporter, lire } from '../js/sauvegarde.js';

let n = 0;
const id = () => 'id' + ++n;
const ex = (...ids) => ids.map((i) => ({ id: i, detail: '' }));

test('nouvelle séance : échauffement 5 min, circuit, retour au calme', () => {
  const s = nouvelleSeance('Lundi', id);
  assert.deepEqual(s.series.map((x) => x.role), ['echauffement', 'principale', 'retour']);
  assert.deepEqual(etiquettes(s), ['1', 'A', '2']);
  assert.equal(dureeSerie(s.series[0]), 300);
});

test('durée des formats', () => {
  const c = { ...nouvelleSerie('principale', 'circuit', id), exercices: ex('a', 'b', 'c', 'd') }; // 40/20, 3 tours, 60 s entre tours
  assert.equal(dureeSerie(c), 3 * (4 * 40 + 3 * 20) + 2 * 60);
  const t = { ...nouvelleSerie('principale', 'tabata', id), exercices: ex('a') };
  assert.equal(dureeSerie(t), 8 * 20 + 7 * 10);
  const sr = { ...nouvelleSerie('principale', 'series', id), exercices: ex('a', 'b') }; // 3×10, repos 60
  assert.equal(dureeSerie(sr), 2 * (3 * 10 * 3 + 2 * 60) + 60);
  assert.equal(dureeSerie({ ...c, exercices: [] }), 0);
});

test('durée de la séance : séries + transitions, séries vides ignorées', () => {
  const s = nouvelleSeance('X', id);
  assert.equal(dureeSeance(s), 600 + TRANSITION);
  s.series[1].exercices = ex('a');
  assert.equal(dureeSeance(s), 600 + 3 * 40 + 120 + 2 * TRANSITION);
  assert.equal(formaterDuree(38 * 60), '38 min');
  assert.equal(formaterDuree(65 * 60), '1 h 05');
});

test('avertissements : échauffement manquant, mal placé, trop court ; série vide ; zone sensible', () => {
  const s = nouvelleSeance('X', id);
  assert.deepEqual(verifier(s).map((a) => a.type), ['vide']);
  s.series[1].exercices = ex('squat');
  assert.deepEqual(verifier(s), []);
  const sans = { ...s, series: s.series.slice(1) };
  assert.equal(verifier(sans)[0].type, 'echauffement');
  s.series[0].reglages.dureeFixe = 3;
  assert.match(verifier(s)[0].texte, /trop court/);
  s.series[0].reglages.dureeFixe = 5;
  assert.match(verifier({ ...s, series: deplacer(s.series, 0, 1) })[0].texte, /première/);
  const exos = new Map([['squat', { id: 'squat', nom: 'Squat', sollicite: ['genoux'] }]]);
  assert.equal(verifier(s, { exos, zonesSensibles: ['genoux'] })[0].type, 'sensible');
});

test('dupliquer : nouveaux identifiants, copie indépendante', () => {
  const s = nouvelleSeance('Lundi', id);
  s.series[1].exercices = ex('a');
  const d = dupliquer(s, id);
  assert.equal(d.nom, 'Lundi (copie)');
  assert.notEqual(d.id, s.id);
  assert.notEqual(d.series[1].id, s.series[1].id);
  d.series[1].exercices.push({ id: 'b', detail: '' });
  assert.equal(s.series[1].exercices.length, 1);
});

test('réordonner, changer de format, résumé', () => {
  assert.deepEqual(deplacer([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(deplacer([1, 2, 3], 2, 1), [1, 2, 3]);
  const c = { ...nouvelleSerie('principale', 'circuit', id), exercices: ex('a', 'b') };
  const t = changerFormat(c, 'tabata');
  assert.equal(t.exercices.length, 2);
  assert.equal(t.reglages.effort, 20);
  assert.equal(resumeSerie(c), 'Circuit 40/20 · 3 tours · 2 exercices');
});

test('normaliser : valeurs hors limites corrigées, champs inconnus ignorés', () => {
  const s = normaliserSeance({ id: 's', nom: 'S', series: [{ id: 'a', role: 'bidon', format: 'circuit', reglages: { effort: 9999, tours: 'x' }, exercices: [{ id: 'squat' }, null, { id: 3 }] }] });
  assert.deepEqual(s.series.map((x) => x.role), ['echauffement', 'principale', 'retour']);
  const a = s.series[1];
  assert.equal(a.reglages.effort, 600);
  assert.equal(a.reglages.tours, 3);
  assert.deepEqual(a.exercices, [{ id: 'squat', detail: '' }]);
});

test('3 parties fixes : formats permis, ancien format « durée fixe » converti', () => {
  const e = nouvelleSerie('echauffement', 'circuit', id);
  assert.equal(changerFormat(e, 'tabata'), e);
  assert.equal(changerFormat(e, 'series').format, 'series');
  assert.equal(changerFormat(e, 'series').reglages.dureeFixe, 5);
  const s = normaliserSeance({ series: [
    { id: 'r', role: 'retour', format: 'duree', reglages: { duree: 7 }, exercices: [] },
    { id: 'w', role: 'echauffement', format: 'tabata', reglages: {}, exercices: [] },
    { id: 'c', role: 'principale', nom: 'Circuit', format: 'tabata', reglages: {}, exercices: [] }] });
  assert.deepEqual(s.series.map((x) => x.id), ['w', 'c', 'r']);
  assert.equal(s.series[0].format, 'circuit');
  assert.equal(s.series[1].nom, 'Corps de séance');
  assert.equal(s.series[2].format, 'circuit');
  assert.equal(dureeSerie(s.series[2]), 7 * 60);
  const c = { ...nouvelleSerie('principale', 'circuit', id), exercices: ex('a') };
  c.reglages.dureeFixe = 12;
  assert.equal(dureeSerie(c), 720);
});

test('export / import garde les séances et la séance du jour', () => {
  const e = etatInitial();
  const s = nouvelleSeance('Mardi', id);
  s.series[1].exercices = ex('squat');
  e.profils.severine.seances.push(s);
  e.profils.severine.seanceDuJour = s.id;
  e.profils.thierry.seanceDuJour = 'disparue';
  const r = lire(exporter(e));
  assert.equal(r.etat.profils.severine.seances[0].nom, 'Mardi');
  assert.deepEqual(r.etat.profils.severine.seances[0].series[1].exercices, [{ id: 'squat', detail: '' }]);
  assert.equal(r.etat.profils.severine.seanceDuJour, s.id);
  assert.equal(r.etat.profils.thierry.seanceDuJour, null);
});

test('séances gardées : copie à part, même nom remplacé, reprise sans toucher l\'original', async () => {
  const { garderSeance, reprendreSeance } = await import('../js/seance.js');
  const { completer } = await import('../js/modele.js');
  const s = nouvelleSeance('Haut du corps');
  let r = garderSeance([], s, new Date('2026-12-15T10:00:00Z'));
  assert.equal(r.gardees.length, 1);
  assert.equal(r.remplacee, false);
  const g = r.gardees[0];
  assert.equal(g.nom, 'Haut du corps');
  assert.notEqual(g.id, s.id);
  assert.notEqual(g.series[0].id, s.series[0].id);
  s.series[1].exercices.push({ id: 'pompes', detail: '' });
  assert.equal(g.series[1].exercices.length, 0); // la copie ne bouge pas avec l'original
  r = garderSeance(r.gardees, { ...s, nom: ' haut du CORPS ' });
  assert.equal(r.gardees.length, 1);
  assert.equal(r.remplacee, true);
  const repris = reprendreSeance(g);
  assert.equal(repris.nom, 'Haut du corps');
  assert.notEqual(repris.id, g.id);
  assert.equal(repris.gardeLe, undefined);
  const e = etatInitial(); e.profils.thierry.seancesGardees = [g];
  assert.equal(completer(JSON.parse(JSON.stringify(e))).profils.thierry.seancesGardees[0].gardeLe, '2026-12-15T10:00:00.000Z');
  assert.deepEqual(completer({ profils: { thierry: {} } }).profils.thierry.seancesGardees, []);
});

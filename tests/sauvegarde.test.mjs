import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatInitial, completer, profilActif, MATERIEL } from '../js/modele.js';
import { exporter, lire, nomFichier } from '../js/sauvegarde.js';

test('état initial : deux profils, aucun actif', () => {
  const e = etatInitial();
  assert.deepEqual(Object.keys(e.profils), ['thierry', 'severine']);
  assert.equal(e.profils.severine.couleur, 'corail');
  assert.equal(profilActif(e), null);
});

test('export puis import redonne le même état', () => {
  const e = etatInitial();
  e.profilActif = 'severine';
  e.profils.severine.zonesSensibles = ['genoux', 'ischios'];
  e.profils.thierry.historique.push({ date: '2026-12-15', minutes: 30 });
  const r = lire(exporter(e));
  assert.equal(r.ok, true);
  assert.deepEqual(r.etat.profils.severine.zonesSensibles, ['genoux', 'ischios']);
  assert.equal(r.etat.profilActif, 'severine');
  assert.match(r.resume, /Thierry : 1 séance/);
});

test('import refuse un fichier étranger ou abîmé', () => {
  assert.equal(lire('pas du json').ok, false);
  assert.equal(lire('{"type":"autre"}').ok, false);
  assert.equal(lire(JSON.stringify({ type: 'motivfit-sauvegarde', version: 99, etat: { profils: {} } })).ok, false);
});

test('completer garde les réglages et ajoute le matériel nouveau', () => {
  const vieux = { version: 1, profilActif: 'thierry', profils: { thierry: { id: 'thierry', prenom: 'Thierry', couleur: 'citron',
    materiel: [{ id: 'kettlebell', actif: true, charges: [6, 8] }] } } };
  const e = completer(vieux);
  const kb = e.profils.thierry.materiel.find((m) => m.id === 'kettlebell');
  assert.deepEqual(kb.charges, [6, 8]);
  assert.equal(e.profils.thierry.materiel.length, MATERIEL.length);
  assert.ok(e.profils.severine, 'le profil manquant est recréé');
});

test('profil actif inconnu est remis à zéro', () => {
  assert.equal(completer({ profilActif: 'inconnu', profils: {} }).profilActif, null);
});

test('nom du fichier de sauvegarde daté', () => {
  assert.equal(nomFichier(new Date(2026, 11, 5)), 'motivfit-sauvegarde-2026-12-05.json');
});

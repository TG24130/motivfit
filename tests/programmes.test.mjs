import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preparer, faisableAvec, estSensible, GROUPES } from '../js/catalogue.js';
import { MATERIEL } from '../js/modele.js';
import { ecartMinutes } from '../js/proposer.js';
import {
  PROGRAMMES, minutesParSemaine, estAllegee, etatProgramme, seanceDuJour, demarrerProgramme, normaliserProgramme,
  composerSeanceProgramme, programmeDe
} from '../js/programmes.js';
import { lireDate, ajouterJours } from '../js/planning.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url)));
const bib = preparer(lire('index.json').fichiers.flatMap(lire));
const tout = MATERIEL.map((m) => m.id);
let n = 0;
const nouvelId = () => 'g' + ++n;

test('les 4 programmes : définitions cohérentes', () => {
  assert.deepEqual(PROGRAMMES.map((p) => p.id), ['decouverte', 'force', 'mobilite', 'course']);
  const groupes = new Set(GROUPES.map((g) => g.id));
  for (const p of PROGRAMMES) {
    assert.equal(p.jours.length, p.parSemaine);
    assert.ok(p.seances.length >= 2);
    for (const s of p.seances) for (const g of s.groupes) assert.ok(groupes.has(g), `${p.id} : ${g}`);
  }
});

test('règles 50+ : +10 % par semaine au plus, une semaine allégée toutes les 4 semaines', () => {
  for (const p of PROGRAMMES) {
    const m = minutesParSemaine(p);
    assert.equal(m.length, p.semaines);
    let derniere = m[0];
    for (let s = 2; s <= p.semaines; s++) {
      const x = m[s - 1];
      if (estAllegee(s)) assert.ok(x <= derniere * 0.75, `${p.id} S${s} allégée : ${x} / ${derniere}`);
      else { assert.ok(x <= derniere * 1.1 && x >= derniere, `${p.id} S${s} : ${x} / ${derniere}`); derniere = x; }
      assert.ok(x >= 15 && x <= p.plafond);
    }
    assert.deepEqual([...Array(p.semaines).keys()].map((i) => i + 1).filter(estAllegee), p.semaines >= 8 ? [4, 8] : [4]);
  }
});

test('démarrage, semaine en cours, fin du programme', () => {
  const d = demarrerProgramme('force', '2026-12-23'); // un mercredi : ramené au lundi
  assert.deepEqual(d.programme, { id: 'force', debut: '2026-12-21' });
  assert.deepEqual(d.planning.jours.map((x) => x.j), [0, 2, 4]);
  assert.equal(d.parSemaine, 3);
  assert.equal(demarrerProgramme('inconnu', '2026-12-21'), null);
  const lundi = lireDate('2026-12-21');
  assert.equal(etatProgramme(d.programme, ajouterJours(lundi, -1)).semaine, 0);
  assert.equal(etatProgramme(d.programme, ajouterJours(lundi, 6)).semaine, 1);
  const s2 = etatProgramme(d.programme, ajouterJours(lundi, 9));
  assert.equal(s2.semaine, 2); assert.equal(s2.total, 8); assert.equal(s2.minutes, minutesParSemaine(programmeDe('force'))[1]);
  assert.equal(etatProgramme(d.programme, ajouterJours(lundi, 27)).allegee, true);
  assert.equal(etatProgramme(d.programme, ajouterJours(lundi, 56)).termine, true);
  assert.equal(normaliserProgramme({ id: 'force', debut: '2026-12-24' }).debut, '2026-12-21');
  assert.equal(normaliserProgramme({ id: 'x', debut: '2026-12-21' }), null);
  assert.equal(normaliserProgramme(null), null);
});

test('séances A / B alternées, y compris d\'une semaine à l\'autre', () => {
  const { programme, planning } = demarrerProgramme('force', '2026-12-21');
  const lundi = lireDate('2026-12-21');
  const lettres = [0, 2, 4, 7, 9, 11].map((k) => seanceDuJour(programme, planning.jours, ajouterJours(lundi, k)).lettre);
  assert.deepEqual(lettres, ['A', 'B', 'A', 'B', 'A', 'B']);
  assert.equal(seanceDuJour(programme, planning.jours, ajouterJours(lundi, 1)), null); // mardi : rien de prévu
  assert.equal(seanceDuJour(programme, planning.jours, ajouterJours(lundi, 56)), null); // programme fini
});

test('séance composée : durée de la semaine, matériel, niveau, zones sensibles, identique toute la semaine', () => {
  const materiel = ['poids-corps', 'tapis-sol', 'elastiques', 'kettlebell'].filter((m) => tout.includes(m));
  const sens = ['genoux', 'dos'];
  for (const p of PROGRAMMES) {
    const { programme, planning } = demarrerProgramme(p.id, '2026-12-21');
    const lundi = lireDate('2026-12-21');
    for (const semaine of [1, 4, p.semaines]) {
      const jour = ajouterJours(lundi, (semaine - 1) * 7 + planning.jours[0].j);
      const crit = { profil: 'test', materiel, niveau: 3, zonesSensibles: sens, nouvelId };
      const r = composerSeanceProgramme(bib, programme, planning.jours, crit, jour);
      assert.ok(r, `${p.id} S${semaine}`);
      assert.equal(r.semaine, semaine);
      assert.ok(Math.abs(ecartMinutes(r.seance, r.minutes)) <= Math.max(3, r.minutes * 0.15), `${p.id} S${semaine} : ${ecartMinutes(r.seance, r.minutes)}`);
      for (const x of r.seance.series) for (const e of x.exercices) {
        const ex = bib.parId.get(e.id);
        assert.ok(faisableAvec(ex, materiel), `${ex.id} matériel`);
        assert.ok(ex.niveau <= (p.niveauMax || 3), `${ex.id} niveau`);
        if (x.role === 'principale') assert.ok(!estSensible(ex, sens), `${ex.id} sensible`);
      }
      const encore = composerSeanceProgramme(bib, programme, planning.jours, crit, jour);
      assert.deepEqual(encore.seance.series.map((x) => x.exercices.map((e) => e.id)), r.seance.series.map((x) => x.exercices.map((e) => e.id)));
    }
  }
});

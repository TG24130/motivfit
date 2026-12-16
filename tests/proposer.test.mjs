import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { proposerSeance, hasard, ordreGroupes, groupesEquilibres, reglerCircuit, ecartMinutes, DUREES } from '../js/proposer.js';
import { preparer, groupesDe, faisableAvec, estSensible, pourPartie } from '../js/catalogue.js';
import { verifier, dureeSerie, normaliserSeance, ECHAUFFEMENT_MIN } from '../js/seance.js';
import { MATERIEL } from '../js/modele.js';
import {
  semaineVisee, dateCle, lireDate, basculerJour, prevuLe, normaliserPlanning, minutesPrevues, fichierIcs, indexJour
} from '../js/planning.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url)));
const bib = preparer(lire('index.json').fichiers.flatMap(lire));
const tout = MATERIEL.map((m) => m.id);
let n = 0;
const id = () => 'p' + ++n;

const COMBOS = [['pectoraux'], ['dos', 'biceps'], ['quadriceps', 'fessiers', 'ischios'], ['abdos', 'lombaires'],
  ['epaules', 'triceps', 'mollets'], []];

test('séance proposée : 3 parties, durée proche de la cible, règles de composition respectées', () => {
  for (const duree of DUREES) for (const groupes of COMBOS) for (const niveau of [1, 2]) {
    const s = proposerSeance(bib, { groupes, duree, materiel: tout, niveau, rnd: hasard(duree + groupes.join()), nouvelId: id });
    const roles = s.series.map((x) => x.role);
    assert.equal(roles[0], 'echauffement'); assert.equal(roles.at(-1), 'retour');
    assert.ok(Math.abs(ecartMinutes(s, duree)) <= Math.max(2, duree * 0.1), `${duree} min ${groupes} : ${ecartMinutes(s, duree)}`);
    assert.ok(dureeSerie(s.series[0]) >= ECHAUFFEMENT_MIN);
    assert.deepEqual(verifier(s, { exos: bib.parId }).filter((a) => a.type !== 'sensible'), []);
    for (const x of s.series) for (const e of x.exercices) {
      const ex = bib.parId.get(e.id);
      assert.ok(ex, e.id);
      assert.ok(ex.niveau <= niveau, `${ex.id} niveau ${ex.niveau}`);
      if (x.role !== 'principale') assert.ok(pourPartie(ex, x.role), `${ex.id} pas pour ${x.role}`);
    }
    assert.deepEqual(normaliserSeance(s).series.map((x) => x.exercices.length), s.series.map((x) => x.exercices.length));
  }
});

test('corps de séance : cible les zones choisies, sans le même groupe deux fois de suite', () => {
  const groupes = ['quadriceps', 'fessiers', 'abdos'];
  const s = proposerSeance(bib, { groupes, duree: 40, materiel: tout, niveau: 2, rnd: hasard(7), nouvelId: id });
  for (const x of s.series.filter((y) => y.role === 'principale')) {
    const g = x.exercices.map((e) => groupesDe(bib.parId.get(e.id)));
    for (const gs of g) assert.ok(gs.some((y) => groupes.includes(y)), gs.join());
    for (let i = 1; i < g.length; i++) assert.notEqual(g[i][0], g[i - 1][0]);
  }
});

test('poussée seule : un exercice de tirage ajouté pour équilibrer', () => {
  assert.deepEqual(groupesEquilibres(['pectoraux']).ajouts, ['dos']);
  assert.deepEqual(groupesEquilibres(['biceps', 'quadriceps']).ajouts, ['triceps']);
  assert.deepEqual(groupesEquilibres(['pectoraux', 'dos']).ajouts, []);
  const s = proposerSeance(bib, { groupes: ['pectoraux'], duree: 20, materiel: tout, niveau: 2, rnd: hasard(3), nouvelId: id });
  const princ = s.series.find((x) => x.role === 'principale').exercices.map((e) => groupesDe(bib.parId.get(e.id))[0]);
  assert.equal(princ.filter((g) => g === 'dos').length, 1);
  assert.ok(princ.filter((g) => g === 'pectoraux').length >= 2);
  assert.deepEqual(ordreGroupes(['pectoraux', 'dos', 'quadriceps', 'abdos']), ['pectoraux', 'quadriceps', 'dos', 'abdos']);
});

test('matériel du profil et zones sensibles respectés', () => {
  const materiel = ['poids-corps', 'tapis-sol', 'elastiques'], sens = ['genoux', 'dos'];
  for (const duree of DUREES) {
    const s = proposerSeance(bib, { groupes: ['quadriceps', 'fessiers', 'pectoraux'], duree, materiel, niveau: 2, zonesSensibles: sens, rnd: hasard(duree), nouvelId: id });
    for (const x of s.series) for (const e of x.exercices) {
      const ex = bib.parId.get(e.id);
      assert.ok(faisableAvec(ex, materiel), `${ex.id} : ${ex.materiel}`);
      assert.ok(!estSensible(ex, sens), `${ex.id} sensible`);
    }
    assert.ok(Math.abs(ecartMinutes(s, duree)) <= Math.max(2, duree * 0.1));
  }
});

test('même graine, même séance ; graine différente, autre proposition', () => {
  const o = { groupes: ['dos', 'abdos'], duree: 40, materiel: tout, niveau: 2, nouvelId: () => 'x' };
  const a = proposerSeance(bib, { ...o, rnd: hasard('2026-12-16') }), b = proposerSeance(bib, { ...o, rnd: hasard('2026-12-16') });
  const ids = (s) => s.series.flatMap((x) => x.exercices.map((e) => e.id)).join();
  assert.equal(ids(a), ids(b));
  assert.notEqual(ids(a), ids(proposerSeance(bib, { ...o, rnd: hasard('autre') })));
  assert.ok(reglerCircuit(600, 1).ecart < 60);
});

test('planning : semaine visée, jours, séance prévue du jour', () => {
  assert.equal(dateCle(semaineVisee(new Date(2026, 11, 16))), '2026-12-14'); // mercredi → semaine en cours
  assert.equal(dateCle(semaineVisee(new Date(2026, 11, 18))), '2026-12-21'); // vendredi → semaine suivante
  assert.equal(dateCle(semaineVisee(new Date(2026, 11, 20))), '2026-12-21'); // dimanche
  assert.equal(indexJour(new Date(2026, 11, 21)), 0);
  let pl = basculerJour(null, 3, '2026-12-21');
  pl = basculerJour(pl, 0); pl = basculerJour(pl, 5); pl = basculerJour(pl, 3);
  assert.deepEqual(pl.jours.map((x) => x.j), [0, 5]);
  pl.jours[0].seance = 's1';
  assert.equal(prevuLe(pl, new Date(2026, 11, 14)), null);           // avant le début
  assert.equal(prevuLe(pl, new Date(2026, 11, 21)).seance, 's1');    // lundi
  assert.equal(prevuLe(pl, new Date(2026, 11, 28, 15)).seance, 's1'); // le planning se répète
  assert.equal(prevuLe(pl, new Date(2026, 11, 22)), null);
  assert.equal(minutesPrevues(pl, (sid) => (sid === 's1' ? 35 : 0)), 35 + 40);
  assert.equal(lireDate('2026-12-21').getDay(), 1);
});

test('planning normalisé : séances disparues, jours invalides ou en double', () => {
  assert.equal(normaliserPlanning(null), null);
  const pl = normaliserPlanning({ debut: '2026-12-21', jours: [{ j: 2, seance: 'perdue', groupes: ['dos', 'inconnu'], duree: 33 },
    { j: 2 }, { j: 9 }, { j: 0, seance: 'ok', duree: 60 }] }, ['ok']);
  assert.deepEqual(pl, { debut: '2026-12-21', jours: [{ j: 0, seance: 'ok', groupes: [], duree: 60 }, { j: 2, seance: null, groupes: ['dos'], duree: 40 }] });
});

test('fichier calendrier : un événement par séance, alerte la veille à 18 h, jours passés omis', () => {
  const { texte, nombre } = fichierIcs({ profil: { id: 'thierry', prenom: 'Thierry' }, lundi: new Date(2026, 11, 14),
    jours: [{ j: 0, titre: 'Lundi' }, { j: 3, titre: 'Haut du corps, 40 min ; dos' }, { j: 6, titre: 'Dimanche' }],
    maintenant: new Date(2026, 11, 16, 10) });
  assert.equal(nombre, 2);
  assert.equal((texte.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(texte, /DTSTART;VALUE=DATE:20261217\r\nDTEND;VALUE=DATE:20261218/);
  assert.match(texte, /TRIGGER;RELATED=START:-PT6H/);
  assert.match(texte, /SUMMARY:MotivFit · Haut du corps\\, 40 min \\; dos/);
  assert.match(texte, /UID:motivfit-thierry-20261220@motivfit/);
  assert.ok(texte.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.ok(texte.endsWith('END:VCALENDAR\r\n'));
});

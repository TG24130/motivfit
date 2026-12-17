import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc, fichierFit, nomFichierFit, dateFit, SPORT_TRAINING, SOUS_SPORT_MUSCULATION } from '../js/fit.js';

// Petit lecteur FIT (sans types composés) pour relire ce que l'on écrit.
function lire(octets) {
  const v = new DataView(octets.buffer);
  const tailleEntete = octets[0], tailleDonnees = v.getUint32(4, true);
  assert.equal(String.fromCharCode(...octets.slice(8, 12)), '.FIT');
  assert.equal(octets.length, tailleEntete + tailleDonnees + 2);
  const defs = {}, messages = [];
  let i = tailleEntete;
  while (i < tailleEntete + tailleDonnees) {
    const h = octets[i++];
    if (h & 0x40) {
      const num = v.getUint16(i + 2, true), n = octets[i + 4];
      i += 5;
      const champs = [];
      for (let k = 0; k < n; k++, i += 3) champs.push({ num: octets[i], taille: octets[i + 1], type: octets[i + 2] });
      defs[h & 0x0F] = { num, champs };
    } else {
      const d = defs[h & 0x0F];
      assert.ok(d, 'message sans définition');
      const m = { num: d.num };
      for (const c of d.champs) {
        if (c.type === 0x07) m[c.num] = new TextDecoder().decode(octets.slice(i, i + c.taille)).replace(/\0.*$/, '');
        else m[c.num] = c.taille === 1 ? octets[i] : c.taille === 2 ? v.getUint16(i, true) : v.getUint32(i, true);
        i += c.taille;
      }
      messages.push(m);
    }
  }
  return messages;
}

test('CRC FIT (CRC-16/ARC) : valeur de contrôle connue', () => {
  assert.equal(crc(new TextEncoder().encode('123456789')), 0xBB3D);
});

const entree = { date: '2026-12-17T10:30:00.000Z', secondes: 1830, seance: 'Force · haut du corps' };

test('fichier .fit : en-tête, CRC d\'en-tête et CRC final justes', () => {
  const f = fichierFit(entree);
  assert.equal(f[0], 14);
  assert.equal(crc(f.slice(0, 12)), f[12] | (f[13] << 8));
  assert.equal(crc(f), 0); // CRC final inclus : le contrôle de tout le fichier donne 0
});

test('fichier .fit : activité musculation, début = fin − durée', () => {
  const ms = lire(fichierFit(entree));
  const par = (n) => ms.filter((m) => m.num === n);
  const fin = dateFit(entree.date), debut = fin - 1830;
  assert.deepEqual(ms.map((m) => m.num), [0, 12, 21, 20, 20, 21, 19, 18, 34]);
  assert.equal(par(0)[0][0], 4);                       // type : activité
  assert.equal(par(12)[0][3], 'MotivFit · Force · haut du corps');
  const s = par(18)[0];
  assert.equal(s[5], SPORT_TRAINING); assert.equal(s[6], SOUS_SPORT_MUSCULATION);
  assert.equal(s[2], debut); assert.equal(s[253], fin); assert.equal(s[7], 1830000);
  assert.equal(par(19)[0][25], SPORT_TRAINING); assert.equal(par(19)[0][39], SOUS_SPORT_MUSCULATION);
  assert.equal(par(34)[0][1], 1);                      // une session
  assert.deepEqual(par(21).map((e) => e[1]), [0, 4]);  // départ, arrêt
});

test('dates FIT : secondes depuis le 31/12/1989 UTC', () => {
  assert.equal(dateFit('1989-12-31T00:00:00Z'), 0);
  assert.equal(dateFit('1990-01-01T00:00:00Z'), 86400);
});

test('nom long coupé sans casser un caractère, ancienne entrée en minutes', () => {
  const ms = lire(fichierFit({ date: entree.date, minutes: 20, seance: 'é'.repeat(80) }));
  const nom = ms.find((m) => m.num === 12)[3];
  assert.ok(nom.startsWith('MotivFit · éé') && !nom.includes('�'));
  assert.equal(ms.find((m) => m.num === 18)[7], 1200000);
});

test('nom de fichier', () => {
  assert.equal(nomFichierFit({ date: '2026-12-17T10:30:00', seance: 'Séance du jour : Force !' }), 'motivfit-2026-12-17-seance-du-jour-force.fit');
  assert.equal(nomFichierFit({ date: '2026-01-05T08:00:00' }), 'motivfit-2026-01-05-seance.fit');
});

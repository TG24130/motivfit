import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estMorceau, titreMorceau, trierImports, ordreLecture, suivant, taille, ordreValide, MAX_MORCEAUX,
  sourceValide, lienValide, lienApp } from '../js/musique.js';

const f = (...noms) => noms.map((name) => ({ name }));
const hasardFixe = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('filtre par extension, sans tenir compte des majuscules', () => {
  assert.ok(estMorceau('Titre.MP3'));
  assert.ok(estMorceau('a.m4a') && estMorceau('b.wav') && estMorceau('c.aif') && estMorceau('d.aiff'));
  assert.ok(!estMorceau('photo.jpg') && !estMorceau('mp3') && !estMorceau(''));
  assert.equal(titreMorceau('Mon_titre.mp3'), 'Mon titre');
});

test('import : ignore les non-sons et les doublons, limite à 60', () => {
  const r = trierImports(['deja.mp3'], f('a.mp3', 'photo.jpg', 'DEJA.mp3', 'b.m4a', 'a.mp3'));
  assert.deepEqual(r.gardes.map((x) => x.name), ['a.mp3', 'b.m4a']);
  assert.deepEqual(r.ignores.map((x) => x.name), ['photo.jpg']);
  assert.deepEqual(r.doublons.map((x) => x.name), ['DEJA.mp3', 'a.mp3']);
  const existants = Array.from({ length: MAX_MORCEAUX - 1 }, (_, i) => `m${i}.mp3`);
  const r2 = trierImports(existants, f('x.mp3', 'y.mp3', 'z.mp3'));
  assert.equal(MAX_MORCEAUX, 60);
  assert.deepEqual(r2.gardes.map((x) => x.name), ['x.mp3']);
  assert.equal(r2.tropNombreux.length, 2);
});

test('ordre de lecture : à la suite ou mélangé sans perte ni doublon', () => {
  assert.deepEqual(ordreLecture(4, 'suite'), [0, 1, 2, 3]);
  assert.deepEqual(ordreLecture(4, 'suite', Math.random, 2), [2, 3, 0, 1]);
  assert.deepEqual(ordreLecture(0, 'aleatoire'), []);
  const l = ordreLecture(20, 'aleatoire');
  assert.deepEqual([...l].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
  assert.deepEqual(ordreLecture(3, 'aleatoire', hasardFixe(0, 0)), [1, 2, 0]);
  assert.equal(ordreValide('n importe quoi'), 'aleatoire');
  assert.equal(ordreValide('suite'), 'suite');
});

test('morceau suivant : avance, reboucle, nouveau mélange sans rejouer le dernier', () => {
  assert.deepEqual(suivant([2, 0, 1], 0), { liste: [2, 0, 1], pos: 1 });
  assert.deepEqual(suivant([0, 1, 2], 2, 'suite'), { liste: [0, 1, 2], pos: 0 });
  // Le nouveau mélange commencerait par 0 (le dernier joué) : il est décalé.
  const r = suivant([1, 2, 0], 2, 'aleatoire', hasardFixe(0.99, 0.99));
  assert.notEqual(r.liste[0], 0);
  assert.equal(r.pos, 0);
  assert.equal(r.liste.length, 3);
  assert.deepEqual(suivant([], 0), { liste: [], pos: 0 });
});

test('taille lisible', () => {
  assert.equal(taille(5_400_000), '5 Mo');
  assert.equal(taille(1_500_000_000), '1,5 Go');
  assert.equal(taille(800), '1 ko');
  assert.equal(taille(undefined), '?');
});
test('source de musique : Spotify ou Deezer ouverts sur la playlist collée une fois', () => {
  assert.equal(sourceValide('deezer'), 'deezer');
  assert.equal(sourceValide('youtube'), 'mp3');
  assert.equal(lienApp('spotify', 'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP?si=abc'), 'spotify:playlist:37i9dQZF1DX76Wlfdnj7AP');
  assert.equal(lienApp('spotify', 'https://open.spotify.com/intl-fr/album/4aawyAB9vmqN3uQ7FjRGTy'), 'spotify:album:4aawyAB9vmqN3uQ7FjRGTy');
  assert.equal(lienApp('deezer', 'https://www.deezer.com/fr/playlist/1479458365'), 'deezer://www.deezer.com/playlist/1479458365');
  assert.equal(lienApp('deezer', 'https://link.deezer.com/s/30abcXYZ'), 'https://link.deezer.com/s/30abcXYZ');
  assert.equal(lienApp('spotify', ''), 'spotify:');
  assert.equal(lienApp('deezer', 'pas un lien'), 'deezer://');
  assert.equal(lienValide('spotify', 'https://exemple.com/open.spotify.com/playlist/x'), '');
  assert.equal(lienValide('deezer', 'javascript:alert(1)'), '');
  assert.equal(lienApp('mp3'), '');
});

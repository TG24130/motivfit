import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photosDesSeances, toutesLesPhotos, estPhoto, moEstimes, ORIGINE_PHOTOS } from '../js/photos.js';

const u = (n) => `${ORIGINE_PHOTOS}main/exercises/${n}.jpg`;
const parId = new Map([
  ['a', { images: [u('a0'), u('a1')] }],
  ['b', { images: [u('b0')] }],
  ['c', { images: ['https://ailleurs.example/c.jpg'] }]
]);

test('photos des séances : sans doublon, seulement free-exercise-db, exercices inconnus ignorés', () => {
  const seances = [
    { series: [{ exercices: [{ id: 'a' }, { id: 'b' }] }] },
    { series: [{ exercices: [{ id: 'a' }, { id: 'c' }, { id: 'inconnu' }] }, { exercices: [] }] },
    null
  ];
  assert.deepEqual(photosDesSeances(seances, parId), [u('a0'), u('a1'), u('b0')]);
  assert.deepEqual(photosDesSeances(undefined, parId), []);
});

test('toutes les photos de la bibliothèque', () => {
  assert.deepEqual(toutesLesPhotos([...parId.values(), { images: [u('a0')] }, {}]), [u('a0'), u('a1'), u('b0')]);
});

test('estPhoto et taille estimée', () => {
  assert.equal(estPhoto(u('x')), true);
  assert.equal(estPhoto('https://raw.githubusercontent.com/autre/depot/x.jpg'), false);
  assert.equal(moEstimes(836), 42);
  assert.equal(moEstimes(3), 1);
});

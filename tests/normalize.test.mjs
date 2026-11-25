import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, lettersOf, levenshtein } from '../js/normalize.js';

test('ignores case, accents, spaces, hyphens and apostrophes', () => {
  assert.equal(normalize('  New York '), 'newyork');
  assert.equal(normalize('Saint-Étienne'), 'saintetienne');
  assert.equal(normalize("Côte d'Ivoire"), 'cotedivoire');
  assert.equal(normalize('São Tomé'), 'saotome');
  assert.equal(normalize('Zürich'), normalize('zurich'));
  assert.equal(normalize('Mexico City'), normalize('mexico-city'));
  assert.equal(normalize('O’Neill'), 'oneill');
});

test('special letters', () => {
  assert.equal(normalize('Straße'), 'strasse');
  assert.equal(normalize('Ærø'), 'aero');
  assert.equal(normalize('Łódź'), 'lodz');
  assert.equal(normalize('Trinidad & Tobago'), 'trinidadandtobago');
});

test('country letters skip spaces and punctuation', () => {
  assert.equal(lettersOf('New Zealand'), 'NEWZEALAND');
  assert.equal(lettersOf('Guinea-Bissau'), 'GUINEABISSAU');
  assert.equal(lettersOf('Türkiye'), 'TURKIYE');
});

test('levenshtein distance', () => {
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.equal(levenshtein('paris', 'paris'), 0);
  assert.equal(levenshtein('mississippi', 'mississipi'), 1);
  assert.equal(levenshtein('abcdef', 'abcfed', 1), 2, 'stops early once above max');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer } from '../js/validator.js';
import { CONFIG } from '../js/config.js';
import { fixtureData, realData } from './helpers.mjs';

const data = fixtureData({
  city: ['Paris', 'Philadelphia | Philly', 'Munich | München', 'Pune', 'Perth'],
  country: ['United States | USA | US', 'Ivory Coast | Côte d’Ivoire'],
});
const ok = (cat, L, input) => checkAnswer(data, cat, L, input);

test('exact answers, any case and accents', () => {
  assert.deepEqual(ok('city', 'P', 'paris'), { ok: true, match: 'Paris', typo: false });
  assert.equal(ok('city', 'P', '  PARIS ').ok, true);
  assert.equal(ok('city', 'M', 'Munchen').match, 'Munich');
});

test('alternative names are accepted and shown with the main name', () => {
  assert.equal(ok('city', 'P', 'Philly').match, 'Philadelphia');
  assert.equal(ok('country', 'U', 'U.S.A.').match, 'United States');
  assert.equal(ok('country', 'C', "cote d'ivoire").match, 'Côte d’Ivoire');
  assert.equal(ok('country', 'I', 'ivory-coast').match, 'Ivory Coast');
});

test('one typo is fine from 6 letters on', () => {
  const r = ok('city', 'P', 'Philadelpia');
  assert.equal(r.ok, true);
  assert.equal(r.typo, true);
  assert.equal(ok('city', 'P', 'Phyladelphia').ok, true);
});

test('no typos for short words, and never two typos', () => {
  assert.equal(CONFIG.typoMinLength, 6);
  assert.equal(ok('city', 'P', 'Pariz').ok, false, '5 letters: exact only');
  assert.equal(ok('city', 'P', 'Pune').ok, true);
  assert.equal(ok('city', 'P', 'Puna').ok, false);
  assert.equal(ok('city', 'P', 'Philadelfia').ok, false, 'distance 2');
});

test('first letter must match', () => {
  assert.deepEqual(ok('city', 'P', 'Munich'), { ok: false, reason: 'letter' });
  assert.deepEqual(ok('city', 'P', 'Hiladelphia'), { ok: false, reason: 'letter' }, 'typo in the first letter is not allowed');
});

test('unknown and empty answers', () => {
  assert.deepEqual(ok('city', 'P', 'Potato'), { ok: false, reason: 'unknown' });
  assert.deepEqual(ok('city', 'P', '   '), { ok: false, reason: 'empty' });
  assert.deepEqual(ok('city', 'Q', 'Quito'), { ok: false, reason: 'unknown' });
});

test('real data: common answers are accepted', () => {
  const real = realData();
  const cases = [
    ['city', 'Munich'], ['city', 'Köln'], ['city', 'Cologne'], ['city', 'New York'], ['city', 'Berlin'],
    ['capital', 'Kyiv'], ['capital', 'Washington'], ['country', 'USA'], ['country', 'Turkey'], ['country', 'Deutschland'],
    ['river', 'Rhine'], ['river', 'Mississippi'], ['river', 'Amazon'], ['animal', 'Lion'], ['animal', 'hippo'],
    ['animal', 'Elephant'], ['fruit-vegetable', 'Banana'], ['fruit-vegetable', 'Aubergine'], ['element', 'Aluminum'],
    ['element', 'Gold'], ['dog-breed', 'Golden Retriever'], ['dog-breed', 'Poodle'], ['first-name', 'Jürgen'],
    ['first-name', 'Mary'], ['job', 'Plumber'], ['job', 'Teacher'],
  ];
  for (const [cat, word] of cases) {
    const L = word.normalize('NFD')[0].toUpperCase();
    assert.equal(checkAnswer(real, cat, L, word).ok, true, `${cat}: ${word}`);
  }
});

test('real data: wrong category is rejected', () => {
  const real = realData();
  const cases = [['city', 'Potato'], ['animal', 'Paris'], ['river', 'Banana'], ['element', 'Elephant'], ['country', 'Berlin']];
  for (const [cat, word] of cases) assert.equal(checkAnswer(real, cat, word[0], word).ok, false, `${cat}: ${word}`);
});

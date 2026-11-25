import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignCategories, playableCategories, isPlayable, pickCategory } from '../js/assign.js';
import { CONFIG } from '../js/config.js';
import { seeded } from '../js/rng.js';
import { Round } from '../js/round.js';
import { realData } from './helpers.mjs';

const coverage = {
  country: { A: 10, B: 2, Q: 0 },
  city: { A: 10, B: 5, Q: 1 },
  river: { A: 3, B: 9 },
};

test('only categories with enough answers are playable', () => {
  assert.equal(CONFIG.minAnswers, 5);
  assert.deepEqual(playableCategories(coverage, 'A'), ['country', 'city']);
  assert.deepEqual(playableCategories(coverage, 'B'), ['city', 'river']);
  assert.deepEqual(playableCategories(coverage, 'Q'), []);
  assert.deepEqual(playableCategories(coverage, 'A', { ...CONFIG, minAnswers: 3 }), ['country', 'city', 'river']);
});

test('a country is playable only if every letter has a category', () => {
  assert.equal(isPlayable(coverage, 'ABBA'), true);
  assert.equal(isPlayable(coverage, 'QATAR'), false);
});

test('assignment is deterministic for the same seed', () => {
  const a = assignCategories(realData().coverage, 'GERMANY', seeded('x'));
  const b = assignCategories(realData().coverage, 'GERMANY', seeded('x'));
  assert.deepEqual(a, b);
  assert.deepEqual(a.map((s) => s.letter).join(''), 'GERMANY');
});

test('every country gets only solvable letter/category combinations (real data)', () => {
  const data = realData();
  for (const country of data.countries) {
    for (let seed = 0; seed < 5; seed++) {
      for (const slot of assignCategories(data.coverage, country.letters, seeded(`${country.code}-${seed}`))) {
        const n = data.coverage[slot.category][slot.letter];
        assert.ok(n >= CONFIG.minAnswers, `${country.name}: ${slot.letter} → ${slot.category} has only ${n}`);
        assert.ok(data.categories[slot.category].byLetter[slot.letter].length >= CONFIG.minAnswers);
      }
    }
  }
});

test('used categories are less likely (variety)', () => {
  const data = realData();
  let repeats = 0;
  for (let i = 0; i < 200; i++) {
    const slots = assignCategories(data.coverage, 'PORTUGAL', seeded(`v${i}`));
    repeats += slots.length - new Set(slots.map((s) => s.category)).size;
  }
  // 8 letters, ~10 categories: with no preference ~2.5 repeats per country are expected.
  assert.ok(repeats / 200 < 1.5, `average repeats ${repeats / 200}`);
});

test('pickCategory can exclude the current category (reroll)', () => {
  for (let i = 0; i < 50; i++) {
    assert.equal(pickCategory(coverage, 'A', new Set(), seeded(`r${i}`), CONFIG, 'country'), 'city');
  }
});

test('reroll joker gives a different, playable category', () => {
  const data = realData();
  const country = data.countries.find((c) => c.code === 'DE');
  const round = new Round(data, country, assignCategories(data.coverage, country.letters, seeded('r')));
  for (let i = 0; i < round.slots.length; i++) {
    const before = round.slots[i].category;
    const after = round.reroll(i, seeded(`rr${i}`));
    assert.ok(after && after !== before);
    assert.ok(playableCategories(data.coverage, round.slots[i].letter).includes(after));
  }
});

test('switched-off categories are never assigned', () => {
  const data = realData();
  for (const id of CONFIG.disabledCategories) {
    for (const country of data.countries) {
      const slots = assignCategories(data.coverage, country.letters, seeded(`off-${country.code}`));
      assert.ok(slots.every((s) => s.category !== id), `${country.name} got ${id}`);
    }
  }
});

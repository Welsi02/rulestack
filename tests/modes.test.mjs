import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPuzzle, dailyPool, dayNumber } from '../js/daily.js';
import { SurvivalGame, timeBonus } from '../js/survival.js';
import { CONFIG } from '../js/config.js';
import { seeded } from '../js/rng.js';
import { Round } from '../js/round.js';
import { realData } from './helpers.mjs';

const answerFor = (data, slot) => data.categories[slot.category].byLetter[slot.letter][0].name;

test('daily: same puzzle for everyone on the same date', () => {
  const data = realData();
  assert.deepEqual(dailyPuzzle(data, '2026-11-25'), dailyPuzzle(data, '2026-11-25'));
  assert.equal(dayNumber('2026-01-01'), 1);
});

test('daily: no country repeats until all have appeared', () => {
  const data = realData();
  const pool = dailyPool(data);
  const seen = new Set();
  const start = Date.parse('2026-01-01');
  for (let d = 0; d < pool.length; d++) {
    const date = new Date(start + d * 86400000).toISOString().slice(0, 10);
    const { country } = dailyPuzzle(data, date);
    assert.ok(!seen.has(country.code), `${country.name} repeated on ${date}`);
    seen.add(country.code);
  }
});

test('daily: countries respect the length limits', () => {
  for (const c of dailyPool(realData())) {
    assert.ok(c.letters.length >= CONFIG.daily.minLetters && c.letters.length <= CONFIG.daily.maxLetters, c.name);
  }
});

test('round: word points = length + speed', () => {
  const data = realData();
  const country = data.countries.find((c) => c.code === 'PE');
  const round = new Round(data, country, [{ letter: 'P', category: 'city' }]);
  round.start(0);
  const fast = round.submit(0, 'Paris', 0);
  assert.equal(fast.points, 5 * CONFIG.score.perLetter + CONFIG.score.speedMax);
});

test('survival: time bonuses shrink per level but not below the minimum', () => {
  assert.equal(timeBonus('word', 1), CONFIG.survival.wordBonus);
  assert.equal(timeBonus('country', 1), CONFIG.survival.countryBonus);
  assert.ok(timeBonus('word', 5) < timeBonus('word', 1));
  assert.equal(timeBonus('word', 100), CONFIG.survival.wordBonusMin);
  assert.equal(timeBonus('country', 100), CONFIG.survival.countryBonusMin);
});

test('survival: words add time, a complete country adds the bonus and the next country starts', () => {
  const data = realData();
  const g = new SurvivalGame(data, CONFIG, seeded('s1'));
  g.start();
  const first = g.round;
  assert.ok(first.country.letters.length <= CONFIG.survival.startMaxLetters);
  const before = g.clock.left();
  const res = g.submit(0, answerFor(data, first.slots[0]));
  assert.equal(res.ok, true);
  assert.ok(g.clock.left() > before + (CONFIG.survival.wordBonus - 1) * 1000);
  let done;
  for (let i = 1; i < first.slots.length; i++) done = g.submit(i, answerFor(data, first.slots[i])).countryDone;
  assert.equal(done.allSolved, true);
  assert.equal(done.bonusTime, CONFIG.survival.countryBonus);
  assert.equal(g.level, 2);
  assert.notEqual(g.round, first);
  assert.equal(g.completed, 1);
});

test('survival: skipped letter means no country bonus; jokers run out', () => {
  const data = realData();
  const g = new SurvivalGame(data, CONFIG, seeded('s2'));
  g.start();
  const first = g.round;
  assert.equal(g.useJoker('skip', 0).ok, true);
  assert.equal(g.useJoker('skip', 1).ok, false, 'only one skip joker');
  let done;
  for (let i = 1; i < first.slots.length; i++) done = g.submit(i, answerFor(data, first.slots[i])).countryDone;
  assert.equal(done.allSolved, false);
  assert.equal(done.bonusTime, 0);
  assert.equal(g.completed, 0);
  assert.equal(g.level, 2);
  const t = g.clock.left();
  assert.equal(g.useJoker('time').ok, true);
  assert.ok(g.clock.left() >= t + (CONFIG.survival.jokerSeconds - 1) * 1000);
  assert.equal(g.useJoker('time').ok, false);
});

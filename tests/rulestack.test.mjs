import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildUniverse, chooseNextRules, solutions, targetFor } from '../js/rules.js';
import { RuleStackGame } from '../js/rulestack.js';
import { CONFIG } from '../js/config.js';
import { seeded } from '../js/rng.js';
import { realData } from './helpers.mjs';

const cfg = CONFIG.ruleStack;
const words = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));
const universe = buildUniverse(words, realData(), cfg);
const items = [...universe.values()];

test('universe has real words and category names', () => {
  for (const w of ['rabbit', 'table', 'strawberry', 'paris', 'germany', 'lion', 'teacher']) assert.ok(universe.has(w), w);
  assert.ok(universe.get('lion').cats.includes('animal'));
  assert.ok(universe.get('turkey').cats.includes('country'), 'turkey is a country');
  assert.ok(universe.get('turkey').cats.includes('animal'), '…and an animal');
  assert.equal(universe.get('table').cats, null);
});

test('offensive words are not in the word list', () => {
  for (const w of ['fuck', 'shit', 'cunt']) assert.equal(universe.has(w), false, w);
});

test('every chosen rule set leaves enough well-known answers, without conflicts', () => {
  for (let s = 0; s < 15; s++) {
    const rand = seeded(`rules-${s}`);
    let active = [];
    let prev = null;
    for (let round = 1; round <= 12; round++) {
      const ctx = { prev };
      const next = chooseNextRules(items, active, ctx, round, rand, cfg);
      assert.ok(next, `no rule found in round ${round}`);
      active = next.rules;
      assert.ok(active.length <= cfg.maxRules);
      assert.equal(new Set(active.map((r) => r.group)).size, active.length, 'one rule per group');
      const fits = solutions(items, active, ctx);
      const known = fits.filter((it) => it.known);
      assert.ok(known.length >= cfg.minKnown, `round ${round}: only ${known.length} known answers`);
      prev = known[0];
    }
  }
});

test('difficulty target shrinks but stays above the minimum', () => {
  assert.equal(targetFor(1, cfg), cfg.startTarget);
  assert.ok(targetFor(5, cfg) < targetFor(2, cfg));
  assert.equal(targetFor(100, cfg), cfg.minTarget);
});

test('game: correct word scores, wrong ones explain why, words only once', () => {
  const g = new RuleStackGame(universe, cfg, seeded('g1'));
  g.nextRound();
  const answer = g.fits.find((it) => it.known);
  const wrong = items.find((it) => it.known && !g.rules[0].test(it, g.ctx));
  assert.deepEqual(g.submit('qqqzzz', 10), { ok: false, reason: 'unknown' });
  const bad = g.submit(wrong.n, 10);
  assert.equal(bad.reason, 'rules');
  assert.deepEqual(bad.failed, [0]);
  const good = g.submit(answer.n, 10);
  assert.equal(good.ok, true);
  assert.ok(good.points > 0);
  g.nextRound();
  assert.equal(g.submit(answer.n, 10).reason, 'used');
});

test('game: running out of time costs a life; three and it is over', () => {
  const g = new RuleStackGame(universe, cfg, seeded('g2'));
  for (let i = 0; i < cfg.lives; i++) {
    g.nextRound();
    assert.equal(g.over, false);
    g.timeout();
  }
  assert.equal(g.over, true);
  assert.ok(g.history.every((h) => !h.ok && h.examples.length > 0));
});

test('everyday words only count for a category if they really belong there', () => {
  const cats = (w) => universe.get(w)?.cats ?? [];
  assert.ok(cats('will').includes('first-name'));
  assert.ok(cats('grace').includes('first-name'));
  assert.ok(!cats('miss').includes('first-name'));
  assert.ok(!cats('soon').includes('first-name'));
  assert.ok(cats('cook').includes('job'), 'alternative name of a famous entry');
  assert.ok(cats('lion').includes('animal'));
});

test('examples for a meaning rule are famous members of that category', () => {
  const rules = [
    { semantic: true, cat: 'first-name', test: (it) => !!it.cats?.includes('first-name') },
    { test: (it) => it.n.length === 4 },
  ];
  const top = solutions(items, rules, {}).slice(0, 5).map((it) => it.n);
  for (const n of top) assert.ok(universe.get(n).catRank['first-name'] < 150, n);
});

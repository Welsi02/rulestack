import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseNextRules, solutions, targetFor, buildSequence } from '../js/rules.js';
import { RuleStackGame } from '../js/rulestack.js';
import { CONFIG } from '../js/config.js';
import { seeded } from '../js/rng.js';
import { realUniverse } from './helpers.mjs';

const cfg = CONFIG.ruleStack;
const universe = realUniverse();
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
  const g = new RuleStackGame(universe, cfg, { rand: seeded('g1') });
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
  const g = new RuleStackGame(universe, cfg, { rand: seeded('g2') });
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

const daily = (date) => buildSequence(items, seeded(`rulestack-daily-${date}`), cfg, cfg.daily.targets);

test('daily: same rounds for everyone, always solvable, never uses your previous word', () => {
  const keys = (seq) => seq.map((r) => r.rules.map((x) => x.key).join('+'));
  assert.deepEqual(keys(daily('2026-11-25')), keys(daily('2026-11-25')));
  assert.notDeepEqual(keys(daily('2026-11-25')), keys(daily('2026-11-26')));
  for (let d = 1; d <= 30; d++) {
    const date = `2026-12-${String(d).padStart(2, '0')}`;
    const seq = daily(date);
    assert.equal(seq.length, cfg.daily.targets.length);
    seq.forEach((next, i) => {
      assert.ok(next.rules.every((r) => !r.needsPrev), `${date} round ${i + 1}`);
      assert.equal(new Set(next.rules.map((r) => r.group)).size, next.rules.length);
      const known = solutions(items, next.rules, { prev: null }).filter((it) => it.known).length;
      assert.ok(known >= cfg.minKnown, `${date} round ${i + 1}: only ${known}`);
    });
  }
});

/** Plays a daily: answers every round with the first well-known word, except the rounds in `skip`. */
function playDaily(seq, skip = []) {
  const g = new RuleStackGame(universe, cfg, { sequence: seq, lives: cfg.daily.lives, roundSeconds: cfg.daily.roundSeconds });
  while (!g.over) {
    g.nextRound();
    if (skip.includes(g.round)) g.timeout();
    else assert.equal(g.submit(g.fits.find((it) => it.known).n, 20).ok, true);
  }
  return g;
}

test('daily: solved after all rounds', () => {
  const g = playDaily(daily('2026-11-25'));
  assert.equal(g.round, cfg.daily.targets.length);
  assert.equal(g.won, true);
  assert.equal(g.history.length, cfg.daily.targets.length);
  assert.ok(g.history.every((h) => h.ok && !h.examples), 'no hints for solved rounds');
});

test('daily: one missed round still finishes, three missed rounds fail', () => {
  const one = playDaily(daily('2026-11-25'), [2]);
  assert.equal(one.won, true);
  assert.equal(one.history[1].examples.length, 3, 'hints for the missed round');
  const three = playDaily(daily('2026-11-25'), [1, 2, 3]);
  assert.equal(three.over, true);
  assert.equal(three.won, false);
  assert.equal(three.round, 3);
});

test('daily: a saved game continues where it stopped', () => {
  const seq = daily('2026-11-27');
  const g = new RuleStackGame(universe, cfg, { sequence: seq, lives: 3, roundSeconds: 45 });
  g.nextRound();
  const w = g.fits.find((it) => it.known).n;
  g.submit(w, 30);
  g.nextRound();
  const snap = JSON.parse(JSON.stringify(g.snapshot()));
  const h = new RuleStackGame(universe, cfg, { sequence: seq, lives: 3, roundSeconds: 45 });
  h.restore(snap);
  assert.equal(h.round, 2);
  assert.equal(h.score, g.score);
  assert.deepEqual(h.ruleTexts(), g.ruleTexts());
  assert.equal(h.submit(w, 30).reason, 'used');
});

test('"Next" skips the round for a heart and shows hints', () => {
  const g = new RuleStackGame(universe, cfg, { rand: seeded('skip') });
  g.nextRound();
  g.skip();
  assert.equal(g.lives, cfg.lives - 1);
  assert.equal(g.history[0].skipped, true);
  assert.equal(g.history[0].examples.length, 3);
  assert.equal(g.submit(g.fits[0].n, 10).reason, 'closed');
});

test('share: the challenge is the toughest round you solved', async () => {
  const { toughestRound, dailyShareText } = await import('../js/share.js');
  const history = [
    { ok: true, word: 'Dog', rules: ['An animal'], kinds: ['meaning'], known: 300, portable: true },
    { ok: true, word: 'Giraffe', rules: ['An animal', 'Contains the letter “G”'], kinds: ['meaning', 'letters'], known: 40, portable: true },
    { ok: false, rules: ['An animal', 'No letter “E”', 'At least 7 letters'], kinds: ['meaning', 'letters', 'length'], known: 12, portable: true },
    { ok: true, word: 'Eagle', rules: ['Starts with the last letter of your last word (“E”)'], kinds: ['letters'], known: 5, portable: false },
  ];
  assert.equal(toughestRound(history).word, 'Giraffe');
  assert.equal(toughestRound(history.filter((h) => !h.ok)).known, 12, 'nothing solved → the toughest miss');
  const text = dailyShareText({ number: 3, won: true, score: 120, rounds: [true, true, false, true], history }, 0);
  assert.match(text, /^Rule Stack #3 ✅ · 120 pts\n🟩🟩🟥🟩\n\nMy toughest round – can you find a word\?\n🟪 An animal\n🟦 Contains the letter “G”$/);
});

test('everyday jobs count as a job', () => {
  for (const w of ['assistant', 'athlete', 'author', 'attorney', 'physician', 'developer', 'trainer', 'teacher', 'nurse', 'supervisor']) {
    assert.ok(universe.get(w)?.cats?.includes('job'), w);
  }
});

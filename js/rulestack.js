// Rule Stack game: name a word that fits all active rules. Every round a new rule
// joins and the oldest one leaves. Run out of time and you lose a life.
import { normalize } from './normalize.js';
import { chooseNextRules, solutions, ruleText } from './rules.js';

export class RuleStackGame {
  constructor(universe, cfg, rand = Math.random) {
    this.map = universe;
    this.items = [...universe.values()];
    this.cfg = cfg;
    this.rand = rand;
    this.round = 0;
    this.lives = cfg.lives;
    this.score = 0;
    this.words = 0;
    this.rules = [];
    this.dropped = null;
    this.newRule = null;
    this.used = new Set();
    this.prev = null;
    this.history = [];
    this.fits = [];
  }

  get ctx() { return { prev: this.prev }; }
  get over() { return this.lives <= 0; }

  roundSeconds() {
    const c = this.cfg;
    return Math.max(c.roundSecondsMin, c.roundSeconds - (this.round - 1) * c.roundSecondsStep);
  }

  /** Starts the next round with one new rule. */
  nextRound() {
    this.round++;
    const next = chooseNextRules(this.items, this.rules, this.ctx, this.round, this.rand, this.cfg);
    if (!next) {
      // Extremely rare: no rule fits – start over with a single fresh rule.
      this.rules = [];
      return this.nextRound();
    }
    this.rules = next.rules;
    this.dropped = next.dropped;
    this.newRule = next.rule;
    this.fits = solutions(this.items, this.rules, this.ctx).filter((it) => !this.used.has(it.n));
    this.knownFits = this.fits.filter((it) => it.known).length;
    return next;
  }

  /** Live feedback while typing: which rules the text already fulfils. */
  check(input) {
    const n = normalize(input);
    const item = this.map.get(n) ?? { n, cats: null };
    return {
      n,
      isWord: this.map.has(n),
      used: this.used.has(n),
      rules: this.rules.map((r) => !!n && r.test(item, this.ctx)),
    };
  }

  /** Returns { ok, points, item, rare } or { ok: false, reason: 'empty'|'used'|'unknown'|'rules', failed: [ruleIndex] }. */
  submit(input, secondsLeft) {
    const n = normalize(input);
    if (!n) return { ok: false, reason: 'empty' };
    if (this.used.has(n)) return { ok: false, reason: 'used' };
    const item = this.map.get(n);
    if (!item) return { ok: false, reason: 'unknown' };
    const failed = this.rules.map((r, i) => (r.test(item, this.ctx) ? -1 : i)).filter((i) => i >= 0);
    if (failed.length) return { ok: false, reason: 'rules', failed };

    const c = this.cfg;
    const rare = !item.known;
    const speed = Math.round(c.speedMax * Math.max(0, Math.min(1, secondsLeft / this.roundSeconds())));
    const points = c.pointsPerRule * this.rules.length + c.pointsPerLetter * n.length + speed + (rare ? c.rareBonus : 0);
    this.score += points;
    this.words++;
    this.used.add(n);
    this.history.push({ round: this.round, rules: this.ruleTexts(), ok: true, word: item.show, points, rare, possible: this.fits.length, known: this.knownFits, examples: this.examples(item) });
    this.prev = item;
    return { ok: true, points, item, rare };
  }

  /** Time is up: lose a life. */
  timeout() {
    this.lives--;
    this.history.push({ round: this.round, rules: this.ruleTexts(), ok: false, possible: this.fits.length, known: this.knownFits, examples: this.examples() });
  }

  ruleTexts() { return this.rules.map((r) => ruleText(r, this.ctx)); }

  /** A few well-known answers that would have fitted (other than `except`). */
  examples(except = null, count = 3) {
    return this.fits.filter((it) => it !== except).slice(0, count).map((it) => it.show);
  }
}

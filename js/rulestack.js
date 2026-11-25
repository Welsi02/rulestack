// Rule Stack game: name a word that fits all active rules. Every round a new rule
// joins and the oldest one leaves. Run out of time and you lose a life.
//   Survival: endless, rules are picked on the fly and get harder.
//   Daily:    a fixed sequence of rounds (the same for everyone); finish them all to win.
import { normalize } from './normalize.js';
import { chooseNextRules, solutions, ruleText, ruleKind } from './rules.js';

export class RuleStackGame {
  /**
   * opts: { rand, sequence (daily rounds), lives, roundSeconds (fixed time per round) }
   */
  constructor(universe, cfg, opts = {}) {
    this.map = universe;
    this.items = [...universe.values()];
    this.cfg = cfg;
    this.rand = opts.rand ?? Math.random;
    this.sequence = opts.sequence ?? null;
    this.fixedSeconds = opts.roundSeconds ?? null;
    this.lives = opts.lives ?? cfg.lives;
    this.maxLives = this.lives;
    this.round = 0;
    this.resolved = false; // current round answered or timed out
    this.score = 0;
    this.words = 0;
    this.rules = [];
    this.dropped = null;
    this.newRule = null;
    this.used = new Set();
    this.prev = null;
    this.history = [];
    this.fits = [];
    this.knownFits = 0;
  }

  get ctx() { return { prev: this.prev }; }
  get maxRounds() { return this.sequence ? this.sequence.length : Infinity; }
  /** Game ends when all lives are gone, or after the last daily round. */
  get over() { return this.lives <= 0 || (this.resolved && this.round >= this.maxRounds); }
  get won() { return !!this.sequence && this.lives > 0 && this.resolved && this.round >= this.maxRounds; }

  roundSeconds() {
    if (this.fixedSeconds) return this.fixedSeconds;
    const c = this.cfg;
    return Math.max(c.roundSecondsMin, c.roundSeconds - (this.round - 1) * c.roundSecondsStep);
  }

  /** Starts the next round with one new rule. */
  nextRound() {
    this.round++;
    this.resolved = false;
    let next;
    if (this.sequence) {
      next = this.sequence[this.round - 1];
    } else {
      next = chooseNextRules(this.items, this.rules, this.ctx, this.round, this.rand, this.cfg)
        // Extremely rare: no rule fits – start over with a single fresh rule.
        ?? chooseNextRules(this.items, [], this.ctx, this.round, this.rand, this.cfg);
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
    if (this.resolved) return { ok: false, reason: 'closed' };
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
    this.history.push({ ...this.roundInfo(), ok: true, word: item.show, points, rare });
    this.prev = item;
    this.resolved = true;
    return { ok: true, points, item, rare };
  }

  /** Time is up (or the player skipped with "Next"): lose a life. Examples are only kept for rounds you didn't solve. */
  timeout(skipped = false) {
    if (this.resolved) return;
    this.lives--;
    this.resolved = true;
    this.history.push({ ...this.roundInfo(), ok: false, skipped, examples: this.examples() });
  }

  /** Nothing comes to mind: give up this round for a life. */
  skip() { this.timeout(true); }

  ruleTexts() { return this.rules.map((r) => ruleText(r, this.ctx)); }

  /** What gets remembered about a round. `portable` = makes sense on its own (for sharing as a challenge). */
  roundInfo() {
    return {
      round: this.round,
      rules: this.ruleTexts(),
      kinds: this.rules.map(ruleKind),
      possible: this.fits.length,
      known: this.knownFits,
      portable: this.rules.every((r) => !r.needsPrev),
    };
  }

  /** A few well-known answers that would have fitted. */
  examples(count = 3) {
    return this.fits.slice(0, count).map((it) => it.show);
  }

  /** Plain data for saving a daily in progress. */
  snapshot() {
    return {
      round: this.round, resolved: this.resolved, lives: this.lives, score: this.score, words: this.words,
      used: [...this.used], prev: this.prev?.n ?? null, history: this.history,
    };
  }

  /** Continues a saved daily (the sequence must be the same). */
  restore(s) {
    this.lives = s.lives;
    this.score = s.score;
    this.words = s.words;
    this.used = new Set(s.used);
    this.prev = s.prev ? this.map.get(s.prev) ?? null : null;
    this.history = s.history;
    this.round = s.round - 1;
    this.nextRound();
    this.resolved = s.resolved;
  }
}

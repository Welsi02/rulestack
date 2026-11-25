// Survival: one running clock, countries back to back, time bonuses that shrink per level.
import { CONFIG } from './config.js';
import { Clock } from './clock.js';
import { Round } from './round.js';
import { assignCategories, isPlayable } from './assign.js';

const roundHalf = (x) => Math.round(x * 2) / 2;

export function survivalPool(data, cfg = CONFIG) {
  const { minLetters, maxLetters } = cfg.survival;
  return data.countries.filter(
    (c) => c.letters.length >= minLetters && c.letters.length <= maxLetters && isPlayable(data.coverage, c.letters, cfg),
  );
}

/** Seconds added at a given level (1-based). */
export function timeBonus(kind, level, cfg = CONFIG) {
  const s = cfg.survival;
  const [base, min] = kind === 'word' ? [s.wordBonus, s.wordBonusMin] : [s.countryBonus, s.countryBonusMin];
  return Math.max(min, roundHalf(base * (1 - s.bonusDecay) ** (level - 1)));
}

export class SurvivalGame {
  constructor(data, cfg = CONFIG, rand = Math.random) {
    this.data = data;
    this.cfg = cfg;
    this.rand = rand;
    this.pool = survivalPool(data, cfg);
    this.clock = new Clock(cfg.survival.startSeconds);
    this.jokers = { ...cfg.survival.jokers };
    this.level = 0;
    this.score = 0;
    this.words = 0;
    this.completed = 0; // countries with every letter solved
    this.history = []; // finished rounds
    this.seen = new Set();
    this.round = null;
  }

  /** Starts the clock. The first country may already be drawn (to show it on the reel). */
  start(now = Date.now()) {
    this.clock.start(now);
    if (this.round) this.round.start(now);
    else this.nextCountry(now);
  }

  get over() { return this.clock.started && this.clock.left() <= 0; }
  get maxLettersNow() {
    const s = this.cfg.survival;
    return Math.min(s.maxLetters, s.startMaxLetters + Math.floor((this.level - 1) * s.lettersPerLevel));
  }

  nextCountry(now = Date.now()) {
    this.level++;
    const max = this.maxLettersNow;
    let options = this.pool.filter((c) => !this.seen.has(c.name) && c.letters.length <= max);
    if (!options.length) options = this.pool.filter((c) => !this.seen.has(c.name));
    if (!options.length) { this.seen.clear(); options = this.pool; }
    const country = options[Math.floor(this.rand() * options.length)];
    this.seen.add(country.name);
    this.round = new Round(this.data, country, assignCategories(this.data.coverage, country.letters, this.rand, this.cfg), this.cfg);
    this.round.start(now);
    return this.round;
  }

  /** Returns the answer result plus { timeAdded, countryDone } on success. */
  submit(index, input, now = Date.now()) {
    if (this.over) return { ok: false, reason: 'closed' };
    const res = this.round.submit(index, input, now);
    if (!res.ok) return res;
    this.score += res.points;
    this.words++;
    const timeAdded = timeBonus('word', this.level, this.cfg);
    this.clock.add(timeAdded);
    return { ...res, timeAdded, ...this.checkCountryDone(now) };
  }

  /** When no letter is open any more: bonus (only if all solved) and draw the next country. */
  checkCountryDone(now = Date.now()) {
    if (!this.round.done) return { countryDone: null };
    const finished = this.round;
    let countryBonusTime = 0;
    if (finished.allSolved) {
      countryBonusTime = timeBonus('country', this.level, this.cfg);
      this.clock.add(countryBonusTime);
      finished.bonus = this.cfg.score.countryComplete + (this.level - 1) * this.cfg.survival.levelPoints;
      this.score += finished.bonus;
      this.completed++;
    }
    this.history.push(finished);
    this.nextCountry(now);
    return { countryDone: { round: finished, allSolved: finished.allSolved, bonusTime: countryBonusTime } };
  }

  /** type: 'reroll' | 'skip' | 'time'. Returns a result object or { ok: false }. */
  useJoker(type, index, now = Date.now()) {
    if (this.over || !(this.jokers[type] > 0)) return { ok: false };
    if (type === 'time') {
      this.clock.add(this.cfg.survival.jokerSeconds);
      this.jokers.time--;
      return { ok: true, type, timeAdded: this.cfg.survival.jokerSeconds, countryDone: null };
    }
    if (type === 'reroll') {
      const cat = this.round.reroll(index, this.rand);
      if (!cat) return { ok: false };
      this.jokers.reroll--;
      return { ok: true, type, category: cat, countryDone: null };
    }
    if (type === 'skip') {
      if (!this.round.skip(index)) return { ok: false };
      this.jokers.skip--;
      return { ok: true, type, ...this.checkCountryDone(now) };
    }
    return { ok: false };
  }

  finish(now = Date.now()) {
    this.clock.stop(now);
  }
}

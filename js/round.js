// One country: its letters, categories, answers and word points. UI- and timer-independent.
import { CONFIG } from './config.js';
import { checkAnswer } from './validator.js';
import { pickCategory } from './assign.js';

export class Round {
  constructor(data, country, slots, cfg = CONFIG) {
    this.data = data;
    this.cfg = cfg;
    this.country = country;
    this.slots = slots.map((s) => ({ ...s, status: 'open', answer: null, points: 0 }));
    this.lastSolveAt = null;
    this.bonus = 0;
  }

  start(now = Date.now()) { this.lastSolveAt = now; }

  get done() { return this.slots.every((s) => s.status !== 'open'); }
  get allSolved() { return this.slots.every((s) => s.status === 'solved'); }
  get solvedCount() { return this.slots.filter((s) => s.status === 'solved').length; }
  get score() { return this.slots.reduce((sum, s) => sum + s.points, 0) + this.bonus; }

  /** Points for a correct answer: word length + speed since the previous answer. */
  wordPoints(match, now) {
    const sc = this.cfg.score;
    const lengthPts = Math.min(match.replace(/[^\p{L}]/gu, '').length, sc.maxLetters) * sc.perLetter;
    const since = (now - (this.lastSolveAt ?? now)) / 1000;
    return lengthPts + Math.round(sc.speedMax * Math.max(0, 1 - since / sc.speedWindow));
  }

  submit(index, input, now = Date.now()) {
    const slot = this.slots[index];
    if (!slot || slot.status !== 'open') return { ok: false, reason: 'closed' };
    const res = checkAnswer(this.data, slot.category, slot.letter, input, this.cfg);
    if (!res.ok) return res;
    slot.status = 'solved';
    slot.answer = res.match;
    slot.points = this.wordPoints(res.match, now);
    this.lastSolveAt = now;
    return { ...res, points: slot.points };
  }

  skip(index) {
    const slot = this.slots[index];
    if (!slot || slot.status !== 'open') return false;
    slot.status = 'skipped';
    return true;
  }

  /** Give an open letter a different category. Returns the new category or null. */
  reroll(index, rand = Math.random) {
    const slot = this.slots[index];
    if (!slot || slot.status !== 'open') return null;
    const used = new Set(this.slots.map((s) => s.category));
    const next = pickCategory(this.data.coverage, slot.letter, used, rand, this.cfg, slot.category);
    if (!next || next === slot.category) return null;
    slot.category = next;
    return next;
  }

  /** First open slot after `from` (wrapping), or -1. */
  nextOpen(from = -1, dir = 1) {
    const n = this.slots.length;
    for (let k = 1; k <= n; k++) {
      const i = (((from + dir * k) % n) + n) % n;
      if (this.slots[i].status === 'open') return i;
    }
    return -1;
  }
}

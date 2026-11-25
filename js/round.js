// One country round: slots, timer and scoring. UI-independent.
import { CONFIG } from './config.js';
import { checkAnswer } from './validator.js';

export class Round {
  constructor(data, country, slots, seconds, cfg = CONFIG) {
    this.data = data;
    this.cfg = cfg;
    this.country = country;
    this.slots = slots.map((s) => ({ ...s, status: 'open', answer: null, points: 0 }));
    this.duration = seconds * 1000;
    this.startedAt = null;
    this.lastSolveAt = null;
    this.endedAt = null;
    this.bonus = 0;
  }

  start(now = Date.now()) {
    this.startedAt = now;
    this.lastSolveAt = now;
  }

  timeLeft(now = Date.now()) {
    if (this.startedAt == null) return this.duration;
    const end = this.endedAt ?? now;
    return Math.max(0, this.duration - (end - this.startedAt));
  }

  get finished() { return this.endedAt != null; }
  get allSolved() { return this.slots.every((s) => s.status === 'solved'); }
  get score() { return this.slots.reduce((sum, s) => sum + s.points, 0) + this.bonus; }

  submit(index, input, now = Date.now()) {
    const slot = this.slots[index];
    if (this.finished || slot.status !== 'open') return { ok: false, reason: 'closed' };
    const res = checkAnswer(this.data, slot.category, slot.letter, input, this.cfg);
    if (!res.ok) return res;
    const sc = this.cfg.score;
    const lengthPts = Math.min(res.match.replace(/[^\p{L}]/gu, '').length, sc.maxLetters) * sc.perLetter;
    const since = (now - this.lastSolveAt) / 1000;
    const speedPts = Math.round(sc.speedMax * Math.max(0, 1 - since / sc.speedWindow));
    slot.status = 'solved';
    slot.answer = res.match;
    slot.typed = input.trim();
    slot.points = lengthPts + speedPts;
    this.lastSolveAt = now;
    return { ...res, points: slot.points };
  }

  finish(now = Date.now()) {
    if (this.finished) return;
    this.endedAt = Math.min(now, this.startedAt + this.duration);
    if (this.allSolved) {
      const sc = this.cfg.score;
      this.bonus = sc.countryComplete + Math.floor(this.timeLeft() / 1000) * sc.perSecondLeft;
    }
  }

  /** First open slot after `from` (wrapping), or -1. */
  nextOpen(from = -1) {
    const n = this.slots.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k + n) % n;
      if (this.slots[i].status === 'open') return i;
    }
    return -1;
  }
}

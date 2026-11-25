// Daily puzzle: same country and categories for everyone on a given UTC date.
import { CONFIG } from './config.js';
import { seeded, shuffle } from './rng.js';
import { assignCategories, isPlayable } from './assign.js';

export function utcDateString(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export function dayNumber(dateStr, cfg = CONFIG) {
  return Math.round((Date.parse(dateStr) - Date.parse(cfg.epoch)) / 86400000) + 1;
}

export function dailyPool(data, cfg = CONFIG) {
  return data.countries
    .filter((c) => c.letters.length >= cfg.daily.minLetters && c.letters.length <= cfg.daily.maxLetters)
    .filter((c) => c.capital && c.population && isPlayable(data.coverage, c.letters, cfg))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function dailyPuzzle(data, dateStr, cfg = CONFIG) {
  const pool = dailyPool(data, cfg);
  const n = dayNumber(dateStr, cfg);
  // Walk through a fixed shuffled order so a country doesn't repeat until all have appeared.
  const cycle = Math.floor((n - 1) / pool.length);
  const order = shuffle(pool, seeded(`order-${cycle}`));
  const country = order[(((n - 1) % pool.length) + pool.length) % pool.length];
  const slots = assignCategories(data.coverage, country.letters, seeded(`daily-${dateStr}`), cfg);
  return { date: dateStr, number: n, country, slots };
}

// Picks a category for every letter of a country name.
import { CONFIG } from './config.js';
import { CATEGORIES } from './categories.js';

/** Categories that have at least `minAnswers` answers for `letter`. */
export function playableCategories(coverage, letter, cfg = CONFIG) {
  return CATEGORIES.map((c) => c.id).filter((id) => (coverage[id]?.[letter] ?? 0) >= cfg.minAnswers);
}

/** Can every letter of this country get at least one category? */
export function isPlayable(coverage, letters, cfg = CONFIG) {
  return [...new Set(letters)].every((L) => playableCategories(coverage, L, cfg).length > 0);
}

/** Weighted pick that prefers categories not used yet in this country. */
export function pickCategory(coverage, letter, used, rand, cfg = CONFIG, exclude = null) {
  let options = playableCategories(coverage, letter, cfg);
  if (exclude && options.length > 1) options = options.filter((id) => id !== exclude);
  if (!options.length) return null;
  const weights = options.map((id) => (used.has(id) ? cfg.repeatWeight : 1));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r <= 0) return options[i];
  }
  return options[options.length - 1];
}

export function assignCategories(coverage, letters, rand, cfg = CONFIG) {
  const used = new Set();
  return [...letters].map((letter) => {
    const category = pickCategory(coverage, letter, used, rand, cfg);
    used.add(category);
    return { letter, category };
  });
}

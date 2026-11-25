// Checks a typed answer against the local word lists.
import { CONFIG } from './config.js';
import { normalize, levenshtein } from './normalize.js';

/**
 * Returns { ok: true, match: 'Display Name', typo: bool } or { ok: false, reason }.
 */
export function checkAnswer(data, categoryId, letter, input, cfg = CONFIG) {
  const n = normalize(input);
  if (!n) return { ok: false, reason: 'empty' };
  if (n[0].toUpperCase() !== letter) return { ok: false, reason: 'letter' };
  const lookup = data.categories[categoryId]?.lookup[letter];
  if (!lookup) return { ok: false, reason: 'unknown' };

  const exact = lookup.get(n);
  if (exact) return { ok: true, match: exact, typo: false };

  if (n.length >= cfg.typoMinLength) {
    let best = null;
    for (const [form, name] of lookup) {
      if (form.length < cfg.typoMinLength) continue;
      if (levenshtein(n, form, cfg.typoDistance) <= cfg.typoDistance) { best = name; break; }
    }
    if (best) return { ok: true, match: best, typo: true };
  }
  return { ok: false, reason: 'unknown' };
}

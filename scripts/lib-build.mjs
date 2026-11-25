// Shared helpers for the data scripts: turn ordered entry lists into the
// letter-indexed category JSON and compute coverage.
import { normalize } from '../js/normalize.js';

/**
 * entries: [{ forms: ['Main name', 'alt', ...] }, ...] ordered most-famous first.
 * An entry is filed under the first letter of every form, so "Ivory Coast | Cote d'Ivoire"
 * counts for I and C. Under each letter the display name is the first form with that letter.
 */
export function indexByLetter(entries) {
  const byLetter = {};
  const seen = {}; // letter -> Set of normalized forms already present
  for (const { forms } of entries) {
    const groups = new Map();
    for (const form of forms) {
      const n = normalize(form);
      if (!n || !/^[a-z]/.test(n)) continue;
      const L = n[0].toUpperCase();
      if (!groups.has(L)) groups.set(L, []);
      groups.get(L).push(form);
    }
    for (const [L, list] of groups) {
      seen[L] ??= new Set();
      const fresh = list.filter((f) => !seen[L].has(normalize(f)));
      if (!fresh.length) continue; // duplicate entry
      fresh.forEach((f) => seen[L].add(normalize(f)));
      const entry = { name: fresh[0] };
      const alt = [...new Set(fresh.slice(1))];
      if (alt.length) entry.alt = alt;
      (byLetter[L] ??= []).push(entry);
    }
  }
  return Object.fromEntries(Object.keys(byLetter).sort().map((L) => [L, byLetter[L]]));
}

export function coverageOf(byLetter) {
  return Object.fromEntries(Object.entries(byLetter).map(([L, list]) => [L, list.length]));
}

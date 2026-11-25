// Shared helpers for the data scripts: turn ordered entry lists into the
// letter-indexed category JSON and compute coverage.
import { normalize } from '../js/normalize.js';

/**
 * entries: [{ forms: ['Main name', 'alt', ...] }, ...] ordered most-famous first.
 * An entry is filed under the first letter of every form, so "Ivory Coast | Cote d'Ivoire"
 * counts for I and C. Under each letter the display name is the first form with that letter.
 */
export function indexByLetter(entries) {
  const primary = {}; // entries filed under the letter of their main name
  const secondary = {}; // entries filed only via an alternative name (e.g. "Holland" under H)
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
      const target = fresh[0] === forms[0] ? primary : secondary;
      (target[L] ??= []).push(entry);
    }
  }
  // Main names first, so example answers show the well-known form.
  const letters = [...new Set([...Object.keys(primary), ...Object.keys(secondary)])].sort();
  return Object.fromEntries(letters.map((L) => [L, [...(primary[L] ?? []), ...(secondary[L] ?? [])]]));
}

export function coverageOf(byLetter) {
  return Object.fromEntries(Object.entries(byLetter).map(([L, list]) => [L, list.length]));
}

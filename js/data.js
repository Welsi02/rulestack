// Loads all game data and builds fast lookup tables.
import { CATEGORIES } from './categories.js';
import { normalize, lettersOf } from './normalize.js';

export async function loadData(base = './data/') {
  const get = (p) => fetch(base + p).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${p}`);
    return r.json();
  });
  const [countries, coverage, dailyCodes, ...cats] = await Promise.all([
    get('countries.json'),
    get('coverage.json'),
    get('daily-pool.json').catch(() => null),
    ...CATEGORIES.map((c) => get(`categories/${c.id}.json`)),
  ]);
  return prepareData(countries, coverage, cats, dailyCodes);
}

/** Also used by tests (pass parsed JSON directly). */
export function prepareData(countries, coverage, cats, dailyCodes = null) {
  const categories = {};
  for (const meta of CATEGORIES) {
    const json = cats.find((c) => c.id === meta.id);
    if (!json) continue;
    const lookup = {}; // letter -> Map(normalized form -> display name)
    for (const [L, list] of Object.entries(json.byLetter)) {
      const m = new Map();
      for (const e of list) for (const f of [e.name, ...(e.alt ?? [])]) {
        const n = normalize(f);
        if (n && !m.has(n)) m.set(n, e.name);
      }
      lookup[L] = m;
    }
    categories[meta.id] = { ...meta, byLetter: json.byLetter, lookup };
  }
  for (const c of countries) c.letters = lettersOf(c.name);
  return { countries, coverage, categories, dailyCodes };
}

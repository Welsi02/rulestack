import { readFileSync } from 'node:fs';
import { prepareData } from '../js/data.js';
import { CATEGORIES } from '../js/categories.js';
import { indexByLetter, coverageOf } from '../scripts/lib-build.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));

let cached;
/** The real game data from data/. */
export function realData() {
  cached ??= prepareData(
    read('countries.json'),
    read('coverage.json'),
    CATEGORIES.map((c) => read(`categories/${c.id}.json`)),
    read('daily-pool.json'),
  );
  return cached;
}

/** Small hand-made data set for precise tests. lists: { categoryId: ['Name | alt', ...] } */
export function fixtureData(lists, countries = []) {
  const cats = [];
  const coverage = {};
  for (const [id, lines] of Object.entries(lists)) {
    const byLetter = indexByLetter(lines.map((l) => ({ forms: l.split('|').map((s) => s.trim()) })));
    cats.push({ id, label: id, byLetter });
    coverage[id] = coverageOf(byLetter);
  }
  return prepareData(countries, coverage, cats);
}

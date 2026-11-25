// Builds data/categories/*.json and data/coverage.json from the hand-written
// lists in data-src/mini/*.txt.  Run: npm run build:mini
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { CATEGORIES } from '../js/categories.js';
import { indexByLetter, coverageOf } from './lib-build.mjs';

const root = new URL('..', import.meta.url);
const read = (id) =>
  readFileSync(new URL(`data-src/mini/${id}.txt`, root), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => ({ forms: l.split('|').map((s) => s.trim()).filter(Boolean) }));

// Capitals also count as City answers.
const MERGE = { city: ['city', 'capital'] };

mkdirSync(new URL('data/categories/', root), { recursive: true });
const coverage = {};
for (const cat of CATEGORIES) {
  const entries = (MERGE[cat.id] ?? [cat.id]).flatMap(read);
  const byLetter = indexByLetter(entries);
  coverage[cat.id] = coverageOf(byLetter);
  writeFileSync(
    new URL(`data/categories/${cat.id}.json`, root),
    JSON.stringify({ id: cat.id, label: cat.label, byLetter }) + '\n',
  );
  const total = Object.values(byLetter).reduce((s, l) => s + l.length, 0);
  console.log(`${cat.id.padEnd(16)} ${String(total).padStart(4)} entries`);
}
writeFileSync(new URL('data/coverage.json', root), JSON.stringify(coverage, null, 1) + '\n');
console.log('wrote data/coverage.json');

// Freezes the list of daily countries in data/daily-pool.json.
// Existing entries are never removed or reordered (so past and future dailies stay the same);
// newly eligible countries are appended at the end.
// Run: npm run data:build (runs this automatically)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { lettersOf } from '../js/normalize.js';
import { isPlayable } from '../js/assign.js';

const path = (p) => new URL(`../${p}`, import.meta.url);
const countries = JSON.parse(readFileSync(path('data/countries.json'), 'utf8'));
const coverage = JSON.parse(readFileSync(path('data/coverage.json'), 'utf8'));
const { minLetters, maxLetters } = CONFIG.daily;

const eligible = countries
  .filter((c) => {
    const n = lettersOf(c.name).length;
    return n >= minLetters && n <= maxLetters && c.capital && c.population && isPlayable(coverage, lettersOf(c.name));
  })
  .map((c) => c.code)
  .sort();

const file = path('data/daily-pool.json');
const existing = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const added = eligible.filter((code) => !existing.includes(code));
const pool = [...existing, ...added];
writeFileSync(file, JSON.stringify(pool) + '\n');
const missing = existing.filter((code) => !eligible.includes(code));
console.log(`daily-pool.json: ${pool.length} countries (${added.length} added)`);
if (missing.length) console.warn(`⚠ No longer eligible (kept, skipped in game): ${missing.join(', ')}`);

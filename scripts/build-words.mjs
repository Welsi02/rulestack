// Builds data/words.json for the word game (Rule Stack):
//   ranked: real English words sorted from most to least common (frequency list ∩ SCOWL)
//   other:  further real words (SCOWL) that are accepted but rarely used
// Run: npm run data:build (after npm run data:fetch)
import { readFileSync, writeFileSync } from 'node:fs';

const path = (p) => new URL(`../${p}`, import.meta.url);
const raw = (name) => readFileSync(path(`data-src/raw/${name}`), 'utf8');

const blocked = new Set();
for (const line of readFileSync(path('data-src/overrides/offensive.txt'), 'utf8').split('\n')) {
  const w = line.trim().toLowerCase();
  if (!w || w.startsWith('#')) continue;
  for (const suffix of ['', 's', 'es', 'ed', 'er', 'ers', 'ing', 'y']) blocked.add(w + suffix);
}

const ok = (w) => /^[a-z]{2,}$/.test(w) && !blocked.has(w);
// SCOWL output starts with a licence header, separated by a line "---".
const scowlText = raw('scowl-60.txt');
const scowl = new Set(scowlText.slice(scowlText.indexOf('\n---\n') + 5).split('\n').map((w) => w.trim()).filter(ok));

const ranked = [];
const seen = new Set();
for (const line of raw('freq-en.txt').split('\n')) {
  const w = line.split(' ')[0];
  if (scowl.has(w) && !seen.has(w)) { ranked.push(w); seen.add(w); }
}
const other = [...scowl].filter((w) => !seen.has(w)).sort();

writeFileSync(path('data/words.json'), JSON.stringify({ ranked: ranked.join(' '), other: other.join(' ') }) + '\n');
console.log(`words.json: ${ranked.length} ranked + ${other.length} other words (${blocked.size} blocked forms)`);

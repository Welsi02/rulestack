// Counts answers per category and letter → data/coverage.json (used by the game) and
// data/coverage.md (readable table). Warns about letters/countries that can't be played.
// Run: npm run data:coverage
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES, ALL_CATEGORIES } from '../js/categories.js';
import { CONFIG } from '../js/config.js';
import { lettersOf } from '../js/normalize.js';
import { playableCategories } from '../js/assign.js';

const path = (p) => new URL(`../${p}`, import.meta.url);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const coverage = {};
for (const cat of ALL_CATEGORIES) {
  const { byLetter } = JSON.parse(readFileSync(path(`data/categories/${cat.id}.json`), 'utf8'));
  coverage[cat.id] = Object.fromEntries(LETTERS.map((L) => [L, byLetter[L]?.length ?? 0]));
}
writeFileSync(path('data/coverage.json'), JSON.stringify(coverage) + '\n');

// Markdown table: ✗ marks combinations below the minimum (never assigned in the game).
const min = CONFIG.minAnswers;
const cell = (n) => (n >= min ? String(n) : `✗${n}`);
let md = `# Coverage\n\nAnswers per category and first letter. Combinations marked ✗ have fewer than ${min} answers (\`minAnswers\` in js/config.js) and are never assigned.\n\n`;
md += `| Category | ${LETTERS.join(' | ')} |\n|---|${LETTERS.map(() => '--:').join('|')}|\n`;
for (const cat of CATEGORIES) md += `| ${cat.label} | ${LETTERS.map((L) => cell(coverage[cat.id][L])).join(' | ')} |\n`;
const off = ALL_CATEGORIES.filter((c) => !CATEGORIES.includes(c));
if (off.length) md = md.replace('are never assigned.', `are never assigned. Switched off in js/config.js: ${off.map((c) => c.label).join(', ')}.`);
md += `| **Playable categories** | ${LETTERS.map((L) => `**${playableCategories(coverage, L).length}**`).join(' | ')} |\n`;

const countries = JSON.parse(readFileSync(path('data/countries.json'), 'utf8'));
const unplayable = countries.filter((c) => [...new Set(lettersOf(c.name))].some((L) => !playableCategories(coverage, L).length));
const lengths = countries.map((c) => lettersOf(c.name).length);
const inRange = (lo, hi) => lengths.filter((n) => n >= lo && n <= hi).length;
md += `\n## Countries\n\n- Playable countries: ${countries.length}\n`;
md += `- Daily pool (${CONFIG.daily.minLetters}–${CONFIG.daily.maxLetters} letters): ${inRange(CONFIG.daily.minLetters, CONFIG.daily.maxLetters)}\n`;
md += `- Survival pool (${CONFIG.survival.minLetters}–${CONFIG.survival.maxLetters} letters): ${inRange(CONFIG.survival.minLetters, CONFIG.survival.maxLetters)}\n`;
md += `- Not playable (a letter has no category): ${unplayable.map((c) => c.name).join(', ') || 'none'}\n`;
writeFileSync(path('data/coverage.md'), md);

// Console summary
console.log(`Letter  ${CATEGORIES.map((c) => c.id.slice(0, 6).padStart(7)).join('')}   playable`);
for (const L of LETTERS) {
  const row = CATEGORIES.map((c) => cell(coverage[c.id][L]).padStart(7)).join('');
  console.log(`  ${L}     ${row}   ${playableCategories(coverage, L).length}`);
}
console.log(`\nwrote data/coverage.json and data/coverage.md`);
if (unplayable.length) console.warn(`⚠ Not playable: ${unplayable.map((c) => c.name).join(', ')}`);

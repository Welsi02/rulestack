// Cleans the raw downloads (data-src/raw) + curated extras (data-src/extra) and writes
//   data/categories/<id>.json   answers per category, indexed by first letter, most famous first
//   data/countries.json         playable countries with facts
// Run: npm run data:build   (after npm run data:fetch)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { ALL_CATEGORIES } from '../js/categories.js';
import { normalize } from '../js/normalize.js';
import { indexByLetter } from './lib-build.mjs';

const root = new URL('..', import.meta.url);
const path = (p) => new URL(p, root);
const raw = (name) => {
  const p = path(`data-src/raw/${name}`);
  if (!existsSync(p)) throw new Error(`Missing data-src/raw/${name} – run "npm run data:fetch" first.`);
  return readFileSync(p, 'utf8');
};
const rawJson = (name) => JSON.parse(raw(name));

// ---------- helpers ----------
const LATIN = /^[\p{Script=Latin}0-9\s'’.\-&,]+$/u;
const isLatin = (s) => LATIN.test(s);
const stripParens = (s) => s.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
/** "polar bear" -> "Polar bear"; leaves "German Shepherd" alone. */
const cap = (s) => (s && s === s.toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s);
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
const byLinks = (a, b) => Number(b.links) - Number(a.links);
const split = (s) => (s ? s.split('|').map((x) => x.trim()).filter(Boolean) : []);

function cleanForms(forms, { minLength = 2 } = {}) {
  const out = [];
  for (let f of forms) {
    if (!f) continue;
    f = stripParens(String(f)).replace(/\s+/g, ' ').trim();
    if (!f || !isLatin(f)) continue;
    if (normalize(f).length < minLength) continue;
    if (!out.includes(f)) out.push(f);
  }
  return out;
}

const blocklist = {};
for (const line of readFileSync(path('data-src/overrides/blocklist.txt'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([a-z-]+)\s*:\s*(.+?)\s*$/);
  if (m && !line.trim().startsWith('#')) (blocklist[m[1]] ??= new Set()).add(normalize(m[2]));
}

function readExtra(id) {
  const p = path(`data-src/extra/${id}.txt`);
  if (!existsSync(p)) return [];
  return readFileSync(p, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('|').map((s) => s.trim()).filter(Boolean));
}

/**
 * Merges several ordered lists of form-lists into entries. Entries that share a form are combined,
 * so "United States | USA" from one source and "USA | US" from another become one entry.
 */
function mergeSources(categoryId, ...lists) {
  const blocked = blocklist[categoryId] ?? new Set();
  const entries = [];
  const index = new Map(); // normalized form -> entry
  for (const list of lists) {
    for (const rawForms of list) {
      const forms = cleanForms(rawForms).filter((f) => !blocked.has(normalize(f)));
      if (!forms.length) continue;
      const existing = forms.map((f) => index.get(normalize(f))).find(Boolean);
      const entry = existing ?? { forms: [] };
      if (!existing) entries.push(entry);
      for (const f of forms) {
        const n = normalize(f);
        if (index.has(n)) continue;
        index.set(n, entry);
        entry.forms.push(f);
      }
    }
  }
  return entries;
}

// ---------- countries ----------
const mledoze = rawJson('countries.json');
const countryInfo = new Map();
for (const line of raw('countryInfo.txt').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const c = line.split('\t');
  countryInfo.set(c[0], { name: c[4], capital: c[5], area: Number(c[6]), population: Number(c[7]) });
}
const pop = (c) => countryInfo.get(c.cca2)?.population ?? 0;
const sortedCountries = [...mledoze].sort((a, b) => (b.independent - a.independent) || pop(b) - pop(a));
const nameByCca3 = new Map(mledoze.map((c) => [c.cca3, c.name.common]));

// Long official names ("Federal Republic of Germany") are skipped – nobody types them, and they
// would make letters like R ("Republic of …") artificially easy.
const OFFICIAL = /\b(republic|kingdom of|federal|federation|commonwealth|principality|sultanate|democratic|people's|islamic|grand duchy|confederation|state of|states of|emirate|union of|plurinational|bolivarian|socialist|independent state)\b/i;
function countryForms(c) {
  // altSpellings also hold long native official names ("República Argentina") – keep only short ones.
  const NATIVE_OFFICIAL = /(^|\s)(r[eéi][pbs]|rzecz|reino|royaume|ratcha|regi|bundes|koninkrijk|kongeriket|konungariket)/i;
  const alts = (c.altSpellings ?? []).filter(
    (a) => a.replace(/[^A-Za-z]/g, '').length > 2 && a.split(/\s+/).length <= 2 && !NATIVE_OFFICIAL.test(a),
  );
  const forms = [c.name.common, countryInfo.get(c.cca2)?.name, ...alts];
  return forms.filter((f, i) => i === 0 || (f && !OFFICIAL.test(f)));
}

// ---------- cities (GeoNames) ----------
function cityLists() {
  const rows = [];
  for (const line of raw('cities15000.txt').split('\n')) {
    if (!line) continue;
    const c = line.split('\t');
    rows.push({ name: c[1], ascii: c[2], alts: c[3], population: Number(c[14]) });
  }
  rows.sort((a, b) => b.population - a.population);
  return rows.map((r) => {
    const forms = [r.name, r.ascii];
    // Alternative (e.g. English or local) names only for big cities, to keep the file small.
    if (r.population >= 1_000_000) {
      for (const a of split(r.alts.replaceAll(',', '|'))) {
        if (a.length >= 4 && /\p{Ll}/u.test(a) && !/\d/.test(a) && isLatin(a)) forms.push(a);
      }
    }
    return forms;
  });
}

// ---------- Wikidata helpers ----------
const wd = (name) => rawJson(name).sort(byLinks);
/** Forms from a Wikidata row: label + aliases, without the scientific (Latin) taxon name. */
function wdForms(row, { useAliases = true } = {}) {
  const taxon = row.taxon ? normalize(row.taxon) : null;
  const forms = [row.label, ...(useAliases ? split(row.aliases) : [])]
    .filter((f) => f && normalize(f) !== taxon)
    .map(cap);
  return forms;
}

function riverForms(row) {
  const out = [];
  for (const f of wdForms(row)) {
    out.push(f);
    const short = f.replace(/\s+river$/i, '').replace(/^river\s+/i, '');
    if (short !== f && short.length >= 2) out.push(short);
  }
  return out;
}

// ---------- first names ----------
function censusNames() {
  const read = (file) => raw(file).split('\n').filter(Boolean).map((l) => {
    const [name, freq] = l.trim().split(/\s+/);
    return { name: titleCase(name), freq: Number(freq) };
  });
  return [...read('census-male.txt'), ...read('census-female.txt')]
    .sort((a, b) => b.freq - a.freq)
    .map((n) => [n.name]);
}
function wikidataNames() {
  return ['wd-names-male.json', 'wd-names-female.json', 'wd-names-unisex.json']
    .flatMap((f) => rawJson(f))
    .sort(byLinks)
    .map((r) => [stripParens(r.label)])
    .filter(([n]) => /^\p{Lu}[\p{Ll}'-]+$/u.test(n)); // single name like "Jürgen", no "Abu Bakr"
}

// ---------- jobs (O*NET) ----------
function onetTitles() {
  const out = [];
  const lines = raw('onet-job-titles.csv').split('\n').slice(1);
  for (const line of lines) {
    // columns: code, occupation title, job title, short title, sources  (job titles rarely contain quotes)
    const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
    if (!cols) continue;
    for (const t of [cols[2], cols[3]]) {
      if (t && /^[A-Za-z][A-Za-z '\-]+$/.test(t) && t.split(/\s+/).length <= 2) out.push([t]);
    }
  }
  return out;
}

// ---------- build all categories ----------
// Order matters: the first source decides which answers are shown as examples (most famous first).
// The curated lists in data-src/extra are short and ordered by fame, so they usually come first;
// the big downloaded lists follow and make sure that rarer correct answers are accepted too.
const SOURCES = {
  country: () => [readExtra('country'), sortedCountries.map(countryForms)],
  capital: () => [
    readExtra('capital'),
    sortedCountries.filter((c) => c.independent).map((c) => c.capital ?? []).filter((c) => c.length),
  ],
  city: () => [readExtra('city'), readExtra('capital'), sortedCountries.map((c) => c.capital ?? []), cityLists()],
  river: () => [readExtra('river'), wd('wd-rivers.json').map(riverForms)],
  animal: () => [readExtra('animal'), wd('wd-animals.json').map((r) => wdForms(r))],
  'fruit-vegetable': () => [readExtra('fruit-vegetable'), wd('wd-fruit-veg.json').map((r) => wdForms(r))],
  element: () => [wd('wd-elements.json').map((r) => wdForms(r, { useAliases: false })), readExtra('element')],
  'dog-breed': () => [readExtra('dog-breed'), wd('wd-dog-breeds.json').map((r) => wdForms(r))],
  'first-name': () => [censusNames(), wikidataNames(), readExtra('first-name')],
  job: () => [readExtra('job'), wd('wd-occupations.json').map((r) => wdForms(r)), onetTitles()],
};

mkdirSync(path('data/categories/'), { recursive: true });
let totalBytes = 0;
for (const cat of ALL_CATEGORIES) {
  const entries = mergeSources(cat.id, ...SOURCES[cat.id]());
  const byLetter = indexByLetter(entries);
  const json = JSON.stringify({ id: cat.id, label: cat.label, byLetter });
  writeFileSync(path(`data/categories/${cat.id}.json`), json + '\n');
  totalBytes += json.length;
  console.log(`${cat.id.padEnd(16)} ${String(entries.length).padStart(6)} entries  ${(json.length / 1024).toFixed(0).padStart(5)} KB`);
}

// ---------- playable countries with facts ----------
const facts = JSON.parse(readFileSync(path('data-src/country-facts.json'), 'utf8'));
const countries = sortedCountries
  .filter((c) => c.independent)
  .map((c) => {
    const info = countryInfo.get(c.cca2) ?? {};
    const curated = facts.find((f) => f.code === c.cca2);
    return {
      name: c.name.common,
      code: c.cca2,
      flag: c.flag,
      official: c.name.official,
      capital: c.capital?.[0] ?? info.capital ?? null,
      capitals: c.capital?.length > 1 ? c.capital : undefined,
      population: info.population || null,
      area: c.area ?? info.area ?? null,
      region: c.region,
      subregion: c.subregion || null,
      currencies: Object.values(c.currencies ?? {}).map((x) => x.name),
      languages: Object.values(c.languages ?? {}),
      landlocked: c.landlocked,
      borders: (c.borders ?? []).map((b) => nameByCca3.get(b)).filter(Boolean),
      demonym: c.demonyms?.eng?.m ?? null,
      fact: curated?.fact,
    };
  });
writeFileSync(path('data/countries.json'), JSON.stringify(countries) + '\n');
console.log(`countries.json   ${countries.length} playable countries`);
console.log(`Total answer data: ${(totalBytes / 1024 / 1024).toFixed(2)} MB (before gzip). Next: npm run data:coverage`);

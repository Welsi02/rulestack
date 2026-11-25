// Downloads all raw data into data-src/raw/ (not committed).
// Run: npm run data:fetch            (skips files that already exist)
//      npm run data:fetch -- --force (downloads everything again)
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { unzip } from './lib-zip.mjs';
import { sparql } from './lib-wikidata.mjs';

const RAW = new URL('../data-src/raw/', import.meta.url);
const UA = 'CountryLettersDataBuilder/1.0 (open-source word game; build-time data script)';
const force = process.argv.includes('--force');
mkdirSync(RAW, { recursive: true });

async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const FILES = {
  // Countries: names, alt spellings, capitals, currencies, languages (ODbL)
  'countries.json': 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json',
  // GeoNames (CC BY 4.0): country info (population) and all cities with 15,000+ inhabitants
  'countryInfo.txt': 'https://download.geonames.org/export/dump/countryInfo.txt',
  'cities15000.txt': { url: 'https://download.geonames.org/export/dump/cities15000.zip', zipEntry: 'cities15000.txt' },
  // US Census 1990 first names (public domain), ranked by frequency
  'census-male.txt': 'https://www2.census.gov/topics/genealogy/1990surnames/dist.male.first',
  'census-female.txt': 'https://www2.census.gov/topics/genealogy/1990surnames/dist.female.first',
  // English words: SCOWL / English Speller Database, size 60 (permissive licence, see sources.html)
  'scowl-60.txt': 'http://app.aspell.net/create?max_size=60&spelling=US&spelling=GBs&max_variant=1&diacritic=strip&download=wordlist&encoding=utf-8&format=inline',
  // Word frequencies from OpenSubtitles 2018 (hermitdave/FrequencyWords, CC BY-SA 4.0)
  'freq-en.txt': 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt',
  // O*NET 31.0 job titles (CC BY 4.0)
  'onet-job-titles.csv': 'https://www.onetcenter.org/dl_files/database/db_31_0_csv/job_titles.csv',
};

// Wikidata (CC0). Sitelinks = number of Wikipedia language versions → popularity.
const LABEL = (v = '?item') => `${v} rdfs:label ?label FILTER(lang(?label)="en")`;
const ALIASES = `OPTIONAL { ?item skos:altLabel ?alias FILTER(lang(?alias)="en") }`;
const GROUP = 'GROUP BY ?item ?label ?links';
const SELECT = 'SELECT ?item ?label ?links (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases)';
const QUERIES = {
  'wd-rivers.json': `${SELECT} WHERE { ?item wdt:P31 wd:Q4022; wikibase:sitelinks ?links. FILTER(?links >= 15) ${LABEL()} ${ALIASES} } ${GROUP}`,
  'wd-dog-breeds.json': `${SELECT} WHERE { ?item wdt:P31 wd:Q39367; wikibase:sitelinks ?links. ${LABEL()} ${ALIASES} } ${GROUP}`,
  'wd-elements.json': `SELECT ?item ?label ?links ?n WHERE { ?item wdt:P31 wd:Q11344; wdt:P1086 ?n; wikibase:sitelinks ?links. FILTER(?n <= 118) ${LABEL()} }`,
  'wd-occupations.json': `${SELECT} WHERE { VALUES ?c { wd:Q28640 wd:Q12737077 } ?item wdt:P31 ?c; wikibase:sitelinks ?links. FILTER(?links >= 10) ${LABEL()} ${ALIASES} } ${GROUP}`,
  'wd-fruit-veg.json': `SELECT ?item ?label ?links ?taxon (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) WHERE {
    VALUES ?c { wd:Q140646522 wd:Q140358161 wd:Q3314483 wd:Q11004 wd:Q138848994 wd:Q20136 wd:Q1470762 wd:Q844144 wd:Q14712 wd:Q41274 wd:Q13184 wd:Q19907 }
    ?item wdt:P31|wdt:P279 ?c; wikibase:sitelinks ?links. FILTER(?links >= 4)
    ${LABEL()}
    OPTIONAL { ?item wdt:P225 ?taxon }
    OPTIONAL { ?item skos:altLabel|wdt:P1843 ?alias FILTER(lang(?alias)="en") }
  } GROUP BY ?item ?label ?links ?taxon`,
  'wd-names-male.json': `SELECT ?item ?label ?links WHERE { ?item wdt:P31 wd:Q12308941; wikibase:sitelinks ?links. FILTER(?links >= 6) ${LABEL()} }`,
  'wd-names-female.json': `SELECT ?item ?label ?links WHERE { ?item wdt:P31 wd:Q11879590; wikibase:sitelinks ?links. FILTER(?links >= 6) ${LABEL()} }`,
  'wd-names-unisex.json': `SELECT ?item ?label ?links WHERE { ?item wdt:P31 wd:Q3409032; wikibase:sitelinks ?links. FILTER(?links >= 6) ${LABEL()} }`,
};

// Animals need two steps: taxa with an English common name, then keep only those below Animalia.
async function fetchAnimals() {
  // Step 1: cheap query – every taxon with an English common name and some popularity.
  const names = await sparql(`SELECT ?item ?name ?links WHERE {
    ?item wdt:P1843 ?name FILTER(lang(?name)="en").
    ?item wikibase:sitelinks ?links FILTER(?links >= 30)
  }`);
  const byItem = new Map();
  for (const r of names) {
    const e = byItem.get(r.item) ?? { item: r.item, links: r.links, names: [] };
    e.names.push(r.name);
    byItem.set(r.item, e);
  }
  // Step 2: in batches, keep animals (parent taxon chain reaches Animalia) and get label + scientific name.
  const result = [];
  const ids = [...byItem.keys()].map((u) => u.split('/').pop());
  for (let i = 0; i < ids.length; i += 250) {
    const batch = ids.slice(i, i + 250).map((id) => `wd:${id}`).join(' ');
    const rows = await sparql(`SELECT ?item ?label ?taxon WHERE {
      VALUES ?item { ${batch} } ?item (wdt:P171|wdt:P279)+ wd:Q729 . hint:Prior hint:gearing "forward".
      OPTIONAL { ?item wdt:P225 ?taxon } OPTIONAL { ${LABEL()} } }`);
    for (const r of rows) {
      const e = byItem.get(r.item);
      if (e.done) continue;
      e.done = true;
      result.push({ item: r.item, label: r.label, taxon: r.taxon, links: e.links, aliases: e.names.join('|') });
    }
    process.stdout.write(`\r  animals: checked ${Math.min(i + 250, ids.length)}/${ids.length}`);
  }
  process.stdout.write('\n');
  return result;
}

const out = (name) => new URL(name, RAW);
const need = (name) => force || !existsSync(out(name));

for (const [name, src] of Object.entries(FILES)) {
  if (!need(name)) { console.log(`✓ ${name} (cached)`); continue; }
  const { url, zipEntry } = typeof src === 'string' ? { url: src } : src;
  console.log(`↓ ${name}`);
  let buf = await download(url);
  if (zipEntry) buf = unzip(buf)[zipEntry];
  writeFileSync(out(name), buf);
}

for (const [name, query] of Object.entries(QUERIES)) {
  if (!need(name)) { console.log(`✓ ${name} (cached)`); continue; }
  console.log(`↓ ${name} (Wikidata)`);
  const rows = await sparql(query);
  writeFileSync(out(name), JSON.stringify(rows));
  console.log(`  ${rows.length} rows`);
}

if (need('wd-animals.json')) {
  console.log('↓ wd-animals.json (Wikidata)');
  const rows = await fetchAnimals();
  writeFileSync(out('wd-animals.json'), JSON.stringify(rows));
  console.log(`  ${rows.length} rows`);
} else console.log('✓ wd-animals.json (cached)');

console.log('Done. Next: npm run data:build');

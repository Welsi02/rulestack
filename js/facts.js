// Fun facts generated from the country data (plus an optional hand-written one).
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const people = (n) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)} billion`
  : n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} million`
  : fmtInt(n >= 10000 ? Math.round(n / 1000) * 1000 : Math.round(n / 100) * 100);

/** Rank of `country` among all countries by `key` (1 = largest). */
function rank(countries, country, key) {
  return countries.filter((c) => (c[key] ?? 0) > (country[key] ?? 0)).length + 1;
}

/** All facts we can say about a country, most interesting first-ish. */
export function allFacts(country, countries) {
  const f = [];
  const { name } = country;
  if (country.fact) f.push(country.fact);

  if (country.population) {
    const r = rank(countries, country, 'population');
    if (r <= 25) f.push(`${name} is the ${r === 1 ? '' : `${ordinal(r)} `}most populous country in the world, with about ${people(country.population)} people.`);
    else if (r > countries.length - 25) f.push(`${name} is one of the least populous countries in the world – only about ${people(country.population)} people live there.`);
  }
  if (country.area) {
    const r = rank(countries, country, 'area');
    if (r <= 25) f.push(`${name} is the ${r === 1 ? '' : `${ordinal(r)} `}largest country in the world by area (${fmtInt(country.area)} km²).`);
    else if (r > countries.length - 25) f.push(`${name} is one of the smallest countries in the world: just ${fmtInt(country.area)} km².`);
  }
  if (country.population && country.area) {
    const density = country.population / country.area;
    if (density > 500) f.push(`${name} is very densely populated: about ${fmtInt(density)} people per km².`);
    else if (density < 10) f.push(`${name} is one of the emptiest countries on Earth, with only about ${density < 1 ? density.toFixed(1) : fmtInt(density)} people per km².`);
  }
  const b = country.borders ?? [];
  if (country.landlocked && b.length) f.push(`${name} is landlocked – it has no coastline and borders ${b.length === 1 ? b[0] : `${b.length} countries: ${list(b)}`}.`);
  else if (b.length >= 7) f.push(`${name} has ${b.length} neighbouring countries: ${list(b)}.`);
  else if (b.length === 0) f.push(`${name} doesn't share a land border with any other country.`);
  else if (b.length === 1) f.push(`${name} has only one neighbour: ${b[0]}.`);

  if (country.capitals?.length > 1) f.push(`${name} has ${country.capitals.length} capitals: ${list(country.capitals)}.`);
  const langs = country.languages ?? [];
  if (langs.length >= 3) f.push(`${name} has ${langs.length} official languages: ${list(langs)}.`);

  const cur = country.currencies?.[0];
  if (cur) {
    const shared = countries.filter((c) => c !== country && c.currencies?.includes(cur)).length;
    if (shared >= 2) f.push(`${name} shares its currency, the ${cur}, with ${shared} other countries.`);
    else f.push(`In ${name} you pay with the ${cur}.`);
  }
  if (country.capital && country.capital[0] === name[0] && country.capital !== name) {
    f.push(`${name} and its capital ${country.capital} start with the same letter.`);
  }
  if (country.demonym) f.push(`The word for someone from ${name} is “${country.demonym}”.`);
  if (country.subregion) f.push(`${name} is in ${country.subregion}.`);
  return f;
}

/** The most interesting few facts (allFacts is ordered by how notable a fact is). */
export function pickFacts(country, countries, count = 3) {
  return allFacts(country, countries).slice(0, count);
}

export function keyFacts(country) {
  const rows = [
    [country.capitals?.length > 1 ? 'Capitals' : 'Capital', (country.capitals ?? [country.capital]).filter(Boolean).join(', ')],
    ['Population', country.population ? people(country.population) : null],
    ['Area', country.area ? `${fmtInt(country.area)} km²` : null],
    [country.currencies?.length > 1 ? 'Currencies' : 'Currency', country.currencies?.join(', ')],
    [country.languages?.length > 1 ? 'Languages' : 'Language', country.languages?.join(', ')],
    ['Region', country.subregion ?? country.region],
  ];
  return rows.filter(([, v]) => v);
}

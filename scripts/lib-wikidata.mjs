// Minimal Wikidata SPARQL client (build time only). Retries on timeouts and network errors.
const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'CountryLettersDataBuilder/1.0 (open-source word game; build-time data script)';

export async function sparql(query, { retries = 4 } = {}) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(90000),
      });
      if (res.ok) {
        const json = await res.json();
        return json.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
      }
      problem = `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
    } catch (e) {
      problem = e.cause?.code ?? e.message;
    }
    if (attempt >= retries) throw new Error(`Wikidata query failed (${problem})`);
    console.warn(`  Wikidata: ${problem} – retrying (${attempt}/${retries - 1})`);
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

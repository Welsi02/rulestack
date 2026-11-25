# Rule Stack

A word game: name one word that fits every rule. Each round a new rule joins.
Daily (10 rounds, the same for everyone) and Survival (endless).

## Start the game

Requires [Node.js](https://nodejs.org) (version 18 or newer).

```bash
npm start
```

Then open http://localhost:8080 in your browser.

Tip for testing: `http://localhost:8080/?date=2026-12-01` plays the daily of another day.

## Run the tests

```bash
npm test
```

## Rebuild the data

Downloads the open data sources (takes about 10 minutes the first time), cleans them and
writes `data/`:

```bash
npm run data
```

Only re-run the cleaning step (uses the already downloaded files):

```bash
npm run data:build
```

- Extra answers: add lines to `data-src/extra/<category>.txt`
- Wrong answers to exclude: `data-src/overrides/blocklist.txt`
- Words that should never appear: `data-src/overrides/offensive.txt`

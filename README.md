# Country Letters

A daily word game: one country, one category per letter.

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
- Answers per category and letter: `data/coverage.md`
- The order of daily countries is frozen in `data/daily-pool.json` (new countries are only appended)

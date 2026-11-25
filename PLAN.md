# Country Letters – Plan

A single-player "Stadt, Land, Fluss"-style browser game, fully in English.
A country is picked; every letter of its name gets a random category; the player
types a word for each letter that starts with that letter.

## Tech
- Static site: plain HTML + CSS + JavaScript (ES modules). No framework, no build step, no backend.
- Data scripts and tests: Node.js (built-in modules only, `node --test`).
- Persistence: `localStorage` (streak, highscore, stats, today's daily result).

## Structure
```
index.html                 all screens
css/style.css              mobile-first, light/dark
js/config.js               ALL tunable numbers (times, bonuses, jokers, min answers, length limits)
js/normalize.js            normalisation + Levenshtein
js/validator.js            answer checking
js/assign.js               category per letter (only solvable combos, via coverage)
js/rng.js                  seeded PRNG (daily = same for everyone, from UTC date)
js/data.js, game.js, storage.js, share.js, ui.js, main.js
data/countries.json        playable countries + facts
data/categories/*.json     one file per category, indexed by first letter
data/coverage.json         generated: answers per category and letter
data-src/                  source lists (hand-written mini data, later downloaded data)
scripts/                   build / download / clean / coverage
tests/                     validator + assignment tests
sources.html               data sources & licences
```

## Data format
```json
{ "id": "city", "label": "City",
  "byLetter": { "P": [ { "name": "Paris" }, { "name": "Philadelphia", "alt": ["Philly"] } ] } }
```
Entries per letter are ordered most-famous first → the first ones are used as example answers.

## Decisions (from feedback)
- Input: the country name is written top-to-bottom, one row per letter. Enter validates the
  current row; a correct answer jumps to the next open row.
- Country length (letters only): Daily 4–10, Survival 3–15.
- Daily score uses the same formula as Survival (word length + speed + completion bonus).
- Joker "skip letter": the letter is NOT counted as solved (no complete-country bonus).
- Capitals count as City. In category Country the round's own country is allowed.
- Answer check: ignore case, diacritics, spaces, hyphens, apostrophes; alt names accepted;
  Levenshtein distance 1 allowed from 6 letters; first letter must always match; no autocomplete.

## Phases
1. Plan
2. Playable Daily prototype with mini data
3. Survival mode (jokers, points, highscore, central config)
4. Real data sets + scripts + coverage table + data-sources page
5. Polish: fun facts from country data, share, stats, tutorial, tests
6. Publishing guide (GitHub Pages / Cloudflare Pages)

# Country Letters

A daily word game: one country, one category per letter.

## Start the game

Requires [Node.js](https://nodejs.org) (version 18 or newer).

```bash
npm start
```

Then open http://localhost:8080 in your browser.

Tip for testing: `http://localhost:8080/?date=2026-12-01` plays the daily of another day.

## Rebuild the data

After editing the word lists in `data-src/mini/`:

```bash
npm run build:mini
```

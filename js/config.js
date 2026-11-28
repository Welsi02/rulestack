// All tunable numbers in one place.
export const CONFIG = {
  gameName: 'Rule Stack',

  // Daily puzzles are numbered from this UTC date ("Rule Stack #1").
  epoch: '2026-11-28',

  // false = nothing is remembered between visits: no statistics, streak or highscore, and the
  // daily can be played again and again (handy while testing). Set to true to save them.
  saveStats: true,

  // Anonymous counting with GoatCounter (see js/analytics.js). Empty code = switched off.
  // Counts only on this host, never while testing on your own computer.
  goatcounter: 'rulestack',
  statsHost: 'welsi02.github.io',

  // Categories that are switched off (ids from js/categories.js). Only affects the database page.
  disabledCategories: ['dog-breed'],

  ruleStack: {
    lives: 3,
    maxRules: 3,              // a new rule each round; the oldest leaves when there are more
    // Survival: time per round at the start, minus roundSecondsStep per round, but never below the minimum
    roundSeconds: 30,
    roundSecondsStep: 1,
    roundSecondsMin: 15,
    // Survival difficulty = how many well-known words still fit. Starts around startTarget and
    // shrinks by targetDecay per round, down to minTarget. Never fewer than minKnown.
    startTarget: 800,
    targetDecay: 0.72,
    minTarget: 15,
    minKnown: 8,
    knownRank: 15000,         // the 15,000 most common English words count as "well-known"
    knownPerLetter: 40,       // and the 40 most famous names per letter in each category
    // A common English word ("miss", "soon") only counts for a category if it is among the
    // first N entries of that category for its letter ("will" as a first name: yes).
    commonWordCategoryLimit: 150,
    semanticWeight: 0.35,     // share of meaning rules ("An animal") vs. letter rules
    candidates: 40,           // rules tried per round when picking the next one
    // Points per word: rules × pointsPerRule + letters × pointsPerLetter + speed (up to speedMax)
    pointsPerRule: 10,
    pointsPerLetter: 2,
    speedMax: 20,
    rareBonus: 15,            // extra points for a word outside the well-known list

    // Daily: the same rounds for everyone. Get through all of them to solve the daily.
    daily: {
      roundSeconds: 45,
      lives: 3,
      // Well-known words that should still fit in each round (one entry per round → 10 rounds).
      targets: [700, 450, 300, 200, 140, 100, 70, 50, 35, 25],
    },
  },
};

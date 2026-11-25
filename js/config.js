// All tunable numbers in one place.
export const CONFIG = {
  gameName: 'Country Letters',

  // A category is only offered for a letter if the database has at least this many answers.
  minAnswers: 5,

  // Categories that are switched off (ids from js/categories.js). Remove an id to switch it back on.
  disabledCategories: ['dog-breed'],

  // Country name length (letters only, spaces skipped).
  daily: { minLetters: 4, maxLetters: 10, seconds: 90 },
  survival: {
    minLetters: 3,
    maxLetters: 15,
    startSeconds: 15,
    // Countries start short and get longer: max letters = startMaxLetters + (level-1) * lettersPerLevel
    startMaxLetters: 6,
    lettersPerLevel: 1,
    // Time bonuses (seconds). They shrink by `bonusDecay` (6 %) per level, down to the minimum.
    wordBonus: 10,
    wordBonusMin: 4,
    countryBonus: 20,
    countryBonusMin: 8,
    bonusDecay: 0.06,
    // Jokers per game
    jokers: { reroll: 1, skip: 1, time: 1 },
    jokerSeconds: 10,
    // Extra points for a complete country, per level above 1 (on top of score.countryComplete)
    levelPoints: 20,
    // The timer bar is full at this many seconds
    barSeconds: 30,
  },

  // Answer checking: allow `typoDistance` edits for answers with at least `typoMinLength` letters.
  typoMinLength: 6,
  typoDistance: 1,

  // Category assignment: weight of a category that is already used in this country
  // (1 = no preference, smaller = more variety).
  repeatWeight: 0.25,

  // Rule Stack (word game): name a word that fits all active rules.
  ruleStack: {
    lives: 3,
    maxRules: 3,              // a new rule each round; the oldest leaves when there are more
    roundSeconds: 30,         // time per round at the start ...
    roundSecondsStep: 1,      // ... minus this per round ...
    roundSecondsMin: 15,      // ... but never less
    // Difficulty = how many well-known words still fit. Starts around startTarget and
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
  },

  // Scoring
  score: {
    perLetter: 10,          // points per letter of the answer
    maxLetters: 12,         // longer answers don't score more
    speedMax: 50,           // speed bonus when answered instantly ...
    speedWindow: 15,        // ... falling to 0 after this many seconds since the previous answer
    countryComplete: 100,   // bonus for solving every letter
    perSecondLeft: 3,       // daily: bonus per second left when all solved
  },

  // How many example answers to show for unsolved letters.
  examples: 3,

  // Days count from this UTC date for "Daily #N".
  epoch: '2026-01-01',
};

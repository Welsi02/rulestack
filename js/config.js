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

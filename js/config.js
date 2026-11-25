// All tunable numbers in one place.
export const CONFIG = {
  gameName: 'Country Letters',

  // A category is only offered for a letter if the database has at least this many answers.
  minAnswers: 5,

  // Country name length (letters only, spaces skipped).
  daily: { minLetters: 4, maxLetters: 10, seconds: 90 },
  survival: { minLetters: 3, maxLetters: 15, startSeconds: 15 },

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

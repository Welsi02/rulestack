// Rule Stack: the word universe and all rules.
import { normalize } from './normalize.js';

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const U = (l) => `“${l.toUpperCase()}”`;
const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/**
 * Every answer the game knows: real English words + names from the category data.
 * item = { n: 'rabbit', show: 'rabbit', known: true, rank: 1234, wordRank: 1234,
 *          cats: ['animal'] | null, catRank: { animal: 12 } | null }
 */
export function buildUniverse(words, data, cfg) {
  const map = new Map();
  const add = (n, show, rank, known) => {
    let it = map.get(n);
    if (!it) {
      it = { n, show, rank, wordRank: Infinity, known, cats: null, catRank: null };
      map.set(n, it);
    } else {
      if (known) it.known = true;
      if (rank < it.rank) it.rank = rank;
    }
    return it;
  };
  words.ranked.split(' ').forEach((w, i) => { add(w, w, i, i < cfg.knownRank).wordRank = i; });
  words.other.split(' ').forEach((w) => add(w, w, 1e6, false));
  for (const id of Object.keys(SEMANTIC)) {
    const cat = data.categories[id];
    if (!cat) continue;
    for (const list of Object.values(cat.byLetter)) {
      list.forEach((e, i) => {
        // City alternatives come from many languages and are mostly noise here.
        const alts = id === 'city' ? [] : (e.alt ?? []);
        for (const f of [e.name, ...alts]) {
          const n = normalize(f);
          if (!/^[a-z]{2,}$/.test(n)) continue;
          const main = f === e.name;
          const catRank = main ? i : 1e5 + i;
          // An everyday English word only counts for a category if it is a well-known member of it:
          // "Will" is a first name, but "miss" or "soon" are not – even if some list contains them.
          const existing = map.get(n);
          if (existing && existing.wordRank < cfg.knownRank && i >= cfg.commonWordCategoryLimit) continue;
          // Alternative names are accepted but never count as well-known or appear as examples first.
          const it = add(n, f, main ? 300 + i * 60 : 1e5 + i, main && i < cfg.knownPerLetter);
          if (!(it.cats ??= []).includes(id)) it.cats.push(id);
          it.catRank ??= {};
          it.catRank[id] = Math.min(it.catRank[id] ?? Infinity, catRank);
          // Show names capitalised ("Paris", not "paris").
          if (main && it.show === n && f !== n) it.show = f;
        }
      });
    }
  }
  return map;
}

// ---------- rule definitions ----------
// A rule: { key, group, text: string | (ctx) => string, test(item, ctx) }.
// Rules in the same group can't be active together (e.g. two "starts with" rules).

export const SEMANTIC = {
  animal: 'An animal',
  'fruit-vegetable': 'A fruit or vegetable',
  country: 'A country',
  capital: 'A capital city',
  city: 'A city',
  'first-name': 'A first name',
  job: 'A job',
  element: 'A chemical element',
  river: 'A river',
};

const CONTAINS = 'eaoirtnslcudpmhgbfywkv'.split('');
const STARTS = 'scpbtmadrfhglewionkuv'.split('');
const ENDS = 'esytdnrlahkogmp'.split('');
const BIGRAMS = ['th', 'ch', 'sh', 'st', 'ou', 'ea', 'oo', 'ee', 'an', 'er', 'in', 'ing', 'ar', 'or', 'ck', 'll'];

const vowelCount = (n) => [...n].filter((c) => VOWELS.has(c)).length;

const MAKERS = {
  contains: (rand) => {
    const l = pick(CONTAINS, rand);
    return { key: `contains:${l}`, group: 'contains', text: `Contains the letter ${U(l)}`, test: (it) => it.n.includes(l) };
  },
  starts: (rand) => {
    const l = pick(STARTS, rand);
    return { key: `starts:${l}`, group: 'start', text: `Starts with ${U(l)}`, test: (it) => it.n.startsWith(l) };
  },
  ends: (rand) => {
    const l = pick(ENDS, rand);
    return { key: `ends:${l}`, group: 'end', text: `Ends with ${U(l)}`, test: (it) => it.n.endsWith(l) };
  },
  minLen: (rand) => {
    const k = 5 + Math.floor(rand() * 5); // 5..9
    return { key: `min:${k}`, group: 'length', text: `At least ${k} letters`, test: (it) => it.n.length >= k };
  },
  maxLen: (rand) => {
    const k = 3 + Math.floor(rand() * 3); // 3..5
    return { key: `max:${k}`, group: 'length', text: `At most ${k} letters`, test: (it) => it.n.length <= k };
  },
  exactLen: (rand) => {
    const k = 4 + Math.floor(rand() * 5); // 4..8
    return { key: `len:${k}`, group: 'length', text: `Exactly ${k} letters`, test: (it) => it.n.length === k };
  },
  double: () => ({ key: 'double', group: 'double', text: 'Has a double letter (like “ee” or “ll”)', test: (it) => /([a-z])\1/.test(it.n) }),
  noLetter: (rand) => {
    const l = pick(['e', 'a', 'o', 'i', 's', 'r', 't'], rand);
    return { key: `no:${l}`, group: 'no', text: `No letter ${U(l)}`, test: (it) => !it.n.includes(l) };
  },
  vowels: (rand) => {
    const k = 1 + Math.floor(rand() * 4); // 1..4
    return { key: `vowels:${k}`, group: 'vowels', text: `Exactly ${k} vowel${k > 1 ? 's' : ''} (a e i o u)`, test: (it) => vowelCount(it.n) === k };
  },
  bigram: (rand) => {
    const b = pick(BIGRAMS, rand);
    return { key: `bigram:${b}`, group: 'contains', text: `Contains ${U(b)}`, test: (it) => it.n.includes(b) };
  },
  sameEnds: () => ({ key: 'sameends', group: 'end', text: 'Starts and ends with the same letter', test: (it) => it.n[0] === it.n.at(-1) }),
  unique: () => ({ key: 'unique', group: 'double', text: 'No letter appears twice', test: (it) => new Set(it.n).size === it.n.length }),
  category: (rand) => {
    const id = pick(Object.keys(SEMANTIC), rand);
    return { key: `cat:${id}`, group: 'category', semantic: true, cat: id, text: SEMANTIC[id], test: (it) => !!it.cats?.includes(id) };
  },
  // Rules that look at your previous answer.
  chain: () => ({
    key: 'chain',
    group: 'start',
    needsPrev: true,
    text: (ctx) => `Starts with the last letter of your last word (${ctx.prev ? U(ctx.prev.n.at(-1)) : '–'})`,
    test: (it, ctx) => !ctx.prev || it.n[0] === ctx.prev.n.at(-1),
  }),
  longer: () => ({
    key: 'longer',
    group: 'length',
    needsPrev: true,
    text: (ctx) => `Longer than your last word (${ctx.prev ? `${ctx.prev.n.length}+ letters` : '–'})`,
    test: (it, ctx) => !ctx.prev || it.n.length > ctx.prev.n.length,
  }),
};

const LETTER_MAKERS = Object.keys(MAKERS).filter((k) => k !== 'category');

/** What a rule looks at – shown as a coloured label: 'meaning' | 'letters' | 'length'. */
export function ruleKind(rule) {
  if (rule.semantic) return 'meaning';
  return rule.group === 'length' ? 'length' : 'letters';
}

export const KIND_LABEL = { meaning: 'Meaning', letters: 'Letters', length: 'Length' };

export function ruleText(rule, ctx) {
  return typeof rule.text === 'function' ? rule.text(ctx) : rule.text;
}

/** A random rule; semantic (meaning) rules with probability cfg.semanticWeight. */
export function randomRule(rand, cfg, ctx) {
  for (;;) {
    const kind = rand() < cfg.semanticWeight ? 'category' : pick(LETTER_MAKERS, rand);
    const rule = MAKERS[kind](rand);
    if (rule.needsPrev && !ctx.prev) continue;
    return rule;
  }
}

/** Target number of known solutions for a round: shrinks every round, down to a minimum. */
export function targetFor(round, cfg) {
  return Math.max(cfg.minTarget, cfg.startTarget * cfg.targetDecay ** (round - 1));
}

/**
 * Picks the rule for the next round. The oldest rule drops out once maxRules are active.
 * Only rules that leave at least cfg.minKnown well-known answers are allowed.
 */
export function chooseNextRules(items, active, ctx, round, rand, cfg, target = targetFor(round, cfg)) {
  const keep = active.length >= cfg.maxRules ? active.slice(1) : [...active];
  const dropped = active.length >= cfg.maxRules ? active[0] : null;
  const base = items.filter((it) => keep.every((r) => r.test(it, ctx)));
  const options = [];
  const tried = new Set();
  for (let i = 0; i < cfg.candidates; i++) {
    const rule = randomRule(rand, cfg, ctx);
    if (tried.has(rule.key) || rule.key === dropped?.key) continue;
    tried.add(rule.key);
    if (keep.some((r) => r.group === rule.group || r.key === rule.key)) continue;
    let known = 0;
    for (const it of base) if (it.known && rule.test(it, ctx)) known++;
    if (known < cfg.minKnown) continue;
    options.push({ rule, known, score: Math.abs(Math.log(known) - Math.log(target)) });
  }
  if (!options.length) return null;
  options.sort((a, b) => a.score - b.score);
  const best = options.slice(0, 3);
  const choice = best[Math.floor(rand() * best.length)];
  return { rules: [...keep, choice.rule], dropped, rule: choice.rule };
}

/**
 * The daily puzzle: a fixed list of rounds (rules don't depend on your answers, so everyone
 * gets the same). `targets` = well-known words that should still fit, per round.
 */
export function buildSequence(items, rand, cfg, targets) {
  const seq = [];
  let active = [];
  targets.forEach((target, i) => {
    // ctx.prev = null → rules that refer to your previous word are never picked.
    let next = chooseNextRules(items, active, { prev: null }, i + 1, rand, cfg, target);
    if (!next) next = chooseNextRules(items, [], { prev: null }, i + 1, rand, cfg, target); // fresh start
    seq.push(next);
    active = next.rules;
  });
  return seq;
}

/**
 * All answers that fit the rules, best examples first: with a meaning rule ("A first name")
 * the most famous members of that category, otherwise the most common words.
 */
export function solutions(items, rules, ctx) {
  const fits = items.filter((it) => rules.every((r) => r.test(it, ctx)));
  const sem = rules.find((r) => r.semantic);
  const key = sem ? (it) => it.catRank?.[sem.cat] ?? Infinity : (it) => it.rank;
  return fits.sort((a, b) => key(a) - key(b));
}

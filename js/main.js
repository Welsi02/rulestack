import { CONFIG } from './config.js';
import { loadData } from './data.js';
import { Round } from './round.js';
import { Clock } from './clock.js';
import { dailyPuzzle, dailyPool, utcDateString } from './daily.js';
import { SurvivalGame } from './survival.js';
import { assignCategories } from './assign.js';
import { idleReel, spinReel } from './reel.js';
import { initRuleStack, openIntro as openRuleStack, homeBest as ruleStackBest } from './rulestack-ui.js';
import { load, save, currentStreak, recordDailyPlayed, loadStats, recordRound, recordSurvival, resetAll } from './storage.js';
import { pickFacts, keyFacts } from './facts.js';
import { CATEGORIES, ALL_CATEGORIES } from './categories.js';
import { shareText, survivalShareText, shareResult } from './share.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// For testing other days: add ?date=2026-12-01 to the URL.
const params = new URLSearchParams(location.search);
const today = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date') : utcDateString();
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

let data;
/**
 * game = {
 *   mode: 'daily' | 'practice' | 'survival',
 *   clock: Clock, round: Round (current country),
 *   puzzle (daily), survival: SurvivalGame (survival), timer, active: row index
 * }
 */
let game = null;

// ---------- helpers ----------
function show(name) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== `screen-${name}`;
  window.scrollTo(0, 0);
}

function toast(msg, ms = 1600) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), ms);
}

const fmtTime = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const fmtSecs = (s) => `+${Number.isInteger(s) ? s : s.toFixed(1)} s`;
// Old saved results may contain a category that has been switched off since.
const catLabel = (id) => data.categories[id]?.label ?? ALL_CATEGORIES.find((c) => c.id === id)?.label ?? id;
const examplesFor = (category, letter) =>
  (data.categories[category]?.byLetter[letter] ?? []).slice(0, CONFIG.examples).map((e) => e.name);

// ---------- home ----------
function renderHome() {
  stopTimer();
  const puzzle = dailyPuzzle(data, today);
  const done = load(`daily.${today}`);
  $('home-daily-label').textContent = `Daily #${puzzle.number}`;
  $('home-daily-seconds').textContent = CONFIG.daily.seconds;
  $('home-streak').textContent = `🔥 ${currentStreak(today)}`;
  const inProgress = load(`daily-progress.${today}`);
  $('btn-daily').textContent = done ? "See today's result" : inProgress ? 'Continue daily' : 'Play daily';

  const best = load('survival.best');
  $('home-best').textContent = best ? `🏆 ${best.score}` : '';
  $('home-rs-best').textContent = ruleStackBest();
  $('home-survival-info').textContent =
    `Start with ${CONFIG.survival.startSeconds} s. Every word adds time, every complete country more. 3 jokers.`;
  show('home');
}

// ---------- start modes ----------
function startDaily() {
  const done = load(`daily.${today}`);
  if (done) return showDailyResult(done);
  const puzzle = dailyPuzzle(data, today);
  const round = new Round(data, puzzle.country, puzzle.slots);
  const clock = new Clock(CONFIG.daily.seconds);
  const progress = load(`daily-progress.${today}`);
  game = { mode: 'daily', round, clock, puzzle };
  if (progress?.endsAt) {
    // Resume after a reload or quitting: same clock, same answers.
    clock.endsAt = progress.endsAt;
    round.lastSolveAt = progress.lastSolveAt;
    progress.slots.forEach((p, i) => Object.assign(round.slots[i], p));
    openGame(true);
    if (clock.left() <= 0) endGame();
  } else {
    openGame(false);
  }
}

function startPractice() {
  const pool = dailyPool(data);
  const prev = game?.round?.country?.name;
  let country;
  do country = pool[Math.floor(Math.random() * pool.length)];
  while (pool.length > 1 && country.name === prev);
  const slots = assignCategories(data.coverage, country.letters, Math.random);
  game = { mode: 'practice', round: new Round(data, country, slots), clock: new Clock(CONFIG.daily.seconds) };
  openGame(false);
}

function startSurvival() {
  const survival = new SurvivalGame(data);
  game = { mode: 'survival', survival, clock: survival.clock, round: null };
  openGame(false);
}

// ---------- game screen ----------
function openGame(running) {
  const { mode, round } = game;
  const isSurvival = mode === 'survival';
  $('jokers').hidden = !isSurvival;
  $('key-help-jokers').hidden = !isSurvival;
  $('key-mod').textContent = isMac ? '⌥' : 'Alt';
  $('country-banner').hidden = !isSurvival;
  $('btn-giveup').textContent = isSurvival ? 'End run' : 'Finish now';
  $('game-flag').textContent = isSurvival || !running ? '' : (round.country.flag ?? '');
  $('game-label').textContent =
    mode === 'daily' ? `Daily #${game.puzzle.number}` : mode === 'practice' ? 'Practice' : 'Survival';

  const ready = $('ready');
  ready.hidden = running;
  ready.classList.add('static');
  ready.classList.remove('quick');
  $('btn-start').hidden = false;
  $('btn-start').disabled = false;
  $('ready-name').textContent = '';
  const info = $('ready-info');
  info.replaceChildren();
  if (running) {
    renderBoard();
  } else {
    // The board stays empty until the reel has picked the country.
    $('board').replaceChildren();
    idleReel($('reel'), data.countries);
    if (isSurvival) {
      const s = CONFIG.survival;
      const best = load('survival.best');
      $('ready-title').textContent = '⏱️ Survival';
      const ul = el('ul');
      [
        `You start with ${s.startSeconds} seconds.`,
        `Correct word: +${s.wordBonus} s. Complete country: +${s.countryBonus} s.`,
        'Bonuses shrink a little every level.',
        `Jokers (one each): 🎲 Reroll = new category for the current letter, ⏭️ Skip = skip it (no country bonus), ⏱️ +${s.jokerSeconds} s.`,
      ].forEach((t) => ul.append(el('li', null, t)));
      info.append(ul);
      if (best) info.append(el('p', 'best', `Highscore: ${best.score} pts · ${best.completed} countries`));
      $('btn-start').textContent = 'Spin & start';
    } else {
      $('ready-title').textContent = mode === 'daily' ? `📅 Daily #${game.puzzle.number}` : '🎲 Practice';
      info.textContent = `${mode === 'daily' ? "Spin to reveal today's country." : 'Spin for a random country.'} The clock (${Math.round(game.clock.ms / 1000)} s) starts when the reel stops.`;
      $('btn-start').textContent = 'Spin';
    }
  }
  updateHud();
  show('game');
  if (running) beginTimer();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

$('btn-start').addEventListener('click', async () => {
  if (game.spinning) return;
  game.spinning = true;
  const btn = $('btn-start');
  btn.disabled = true;
  btn.hidden = true;
  const current = game;
  if (game.mode === 'survival' && !game.survival.round) game.survival.nextCountry();
  if (game.mode === 'survival') game.round = game.survival.round;
  const country = game.round.country;
  $('ready-info').replaceChildren();
  await spinReel($('reel'), data.countries, country, { duration: 3200, count: 90 });
  if (game !== current) return; // player left meanwhile
  $('ready-name').textContent = `${country.letters.length} letters`;
  await sleep(900);
  if (game !== current) return;

  const now = Date.now();
  if (game.mode === 'survival') {
    game.survival.start(now);
  } else {
    game.clock.start(now);
    game.round.start(now);
    saveProgress();
  }
  game.spinning = false;
  $('ready').hidden = true;
  if (game.mode !== 'survival') $('game-flag').textContent = country.flag ?? '';
  renderBoard(true);
  updateHud();
  beginTimer();
  focusRow(game.round.nextOpen(-1));
});

function renderBoard(animate = false) {
  const { round } = game;
  const board = $('board');
  board.replaceChildren();
  game.active = -1;
  if (game.mode === 'survival') {
    $('banner-flag').textContent = round.country.flag ?? '';
    $('banner-name').textContent = round.country.name.toUpperCase();
    $('banner-level').textContent = `Level ${game.survival.level}`;
  }
  round.slots.forEach((slot, i) => {
    const li = el('li', `row ${slot.status}`);
    const main = el('div', 'row-main');
    const cat = el('div', 'cat');
    cat.append(el('span', 'cat-name', catLabel(slot.category)), el('span', 'pts', slot.points ? `+${slot.points}` : ''));
    const input = el('input');
    Object.assign(input, {
      type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next',
      placeholder: slot.status === 'skipped' ? 'skipped' : `${slot.letter}…`,
      value: slot.answer ?? '', readOnly: slot.status !== 'open',
    });
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('aria-label', `${catLabel(slot.category)} starting with ${slot.letter}`);
    input.addEventListener('keydown', (e) => onKey(e, i));
    input.addEventListener('input', () => { li.querySelector('.hint').textContent = ''; });
    input.addEventListener('focus', () => { li.classList.add('active'); game.active = i; });
    input.addEventListener('blur', () => li.classList.remove('active'));
    main.append(cat, input, el('div', 'hint'));
    li.append(el('div', 'letter', slot.letter), main);
    li.addEventListener('click', () => { if (round.slots[i].status === 'open') input.focus(); });
    board.append(li);
  });
  if (animate) {
    board.classList.remove('enter');
    void board.offsetWidth;
    board.classList.add('enter');
  }
}

const rowAt = (i) => $('board').children[i];

function focusRow(i) {
  if (i < 0 || !rowAt(i)) return;
  rowAt(i).querySelector('input').focus({ preventScroll: true });
  // Keep the row visible below the sticky HUD.
  const hud = document.querySelector('.hud').getBoundingClientRect().bottom;
  const r = rowAt(i).getBoundingClientRect();
  if (r.top < hud + 8) window.scrollBy({ top: r.top - hud - 8, behavior: 'smooth' });
  else if (r.bottom > window.innerHeight - 8) window.scrollBy({ top: r.bottom - window.innerHeight + 8, behavior: 'smooth' });
}

const isRunning = () => game?.clock.started && !game.clock.stopped && game.round;

function onKey(e, i) {
  if (!isRunning()) return;
  if (game.spinning) { if (e.key === 'Enter') e.preventDefault(); return; }
  const { round } = game;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    return focusRow(round.nextOpen(i, e.key === 'ArrowDown' ? 1 : -1));
  }
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const input = e.target;
  if (!input.value.trim()) return focusRow(round.nextOpen(i));

  const res = game.mode === 'survival' ? game.survival.submit(i, input.value) : round.submit(i, input.value);
  if (res.ok) {
    if (res.typo) toast(`Close enough: ${res.match}`);
    if (res.timeAdded) popTime(res.timeAdded);
    if (res.countryDone) return onCountryDone(res.countryDone);
    const li = rowAt(i);
    li.className = 'row solved';
    input.value = res.match;
    input.readOnly = true;
    li.querySelector('.pts').textContent = `+${res.points}`;
    saveProgress();
    updateHud();
    if (round.done) return endGame();
    focusRow(round.nextOpen(i));
  } else if (res.reason !== 'closed') {
    const li = rowAt(i);
    const slot = round.slots[i];
    li.querySelector('.hint').textContent =
      res.reason === 'letter' ? `Must start with ${slot.letter}` : `Not in our ${catLabel(slot.category)} list`;
    li.classList.remove('shake');
    void li.offsetWidth;
    li.classList.add('shake');
    input.select();
  }
}

/** Survival: a country is finished (solved or skipped through) – a quick spin to the next one. */
async function onCountryDone({ round, allSolved, bonusTime }) {
  const name = `${round.country.flag ?? ''} ${round.country.name}`;
  if (allSolved) {
    toast(`${name} complete! ${fmtSecs(bonusTime)}`, 1800);
    setTimeout(() => popTime(bonusTime), 250);
  } else {
    toast(`${name} done – no bonus (letter skipped)`, 1800);
  }
  const current = game;
  game.round = game.survival.round;
  game.spinning = true;
  game.clock.pause(); // the spin doesn't cost time
  renderBoard();
  // Don't reveal the next country before the reel stops.
  $('banner-flag').textContent = '🎰';
  $('banner-name').textContent = '…';
  updateHud();
  focusRow(game.round.nextOpen(-1)); // keeps the phone keyboard open

  const ready = $('ready');
  ready.classList.remove('static');
  ready.classList.add('quick');
  $('ready-title').textContent = `Level ${game.survival.level}`;
  $('ready-name').textContent = '';
  $('ready-info').replaceChildren();
  $('btn-start').hidden = true;
  ready.hidden = false;
  await spinReel($('reel'), data.countries, game.round.country, { duration: 1400, count: 30 });
  await sleep(350);
  if (game !== current || game.clock.stopped) return;

  ready.hidden = true;
  $('banner-flag').textContent = game.round.country.flag ?? '';
  $('banner-name').textContent = game.round.country.name.toUpperCase();
  game.clock.resume();
  game.round.start(Date.now()); // speed bonus counts from now
  game.spinning = false;
  const board = $('board');
  board.classList.remove('enter');
  void board.offsetWidth;
  board.classList.add('enter');
  updateHud();
  focusRow(game.round.nextOpen(-1));
}

function popTime(seconds) {
  const b = $('time-bonus');
  b.textContent = fmtSecs(seconds);
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
}

// ---------- jokers ----------
function renderJokers() {
  if (game?.mode !== 'survival') return;
  const { jokers } = game.survival;
  $('joker-time-label').textContent = `+${CONFIG.survival.jokerSeconds} s`;
  document.querySelectorAll('.joker').forEach((btn, k) => {
    const type = btn.dataset.joker;
    btn.querySelector('.j-count').textContent = jokers[type];
    btn.querySelector('.j-key').textContent = `${isMac ? '⌥' : 'Alt+'}${k + 1}`;
    btn.disabled = !isRunning() || !(jokers[type] > 0);
  });
}

function useJoker(type) {
  if (!isRunning() || game.mode !== 'survival' || game.spinning) return;
  const { round } = game;
  // The row whose text field has focus; otherwise the last focused row; otherwise the first open row.
  const inputs = [...$('board').querySelectorAll('input')];
  let i = inputs.indexOf(document.activeElement);
  if (i < 0) i = game.active;
  if (i == null || i < 0 || round.slots[i]?.status !== 'open') i = round.nextOpen(-1);
  const res = game.survival.useJoker(type, i);
  if (!res.ok) return toast('No joker left');
  if (type === 'time') {
    popTime(res.timeAdded);
    focusRow(i);
  } else if (type === 'reroll') {
    const li = rowAt(i);
    li.querySelector('.cat-name').textContent = catLabel(res.category);
    li.querySelector('input').setAttribute('aria-label', `${catLabel(res.category)} starting with ${round.slots[i].letter}`);
    li.querySelector('.hint').textContent = '';
    li.classList.remove('enter');
    focusRow(i);
  } else if (type === 'skip') {
    if (res.countryDone) return onCountryDone(res.countryDone);
    const li = rowAt(i);
    li.className = 'row skipped';
    const input = li.querySelector('input');
    input.readOnly = true;
    input.value = '';
    input.placeholder = 'skipped';
    focusRow(round.nextOpen(i));
  }
  updateHud();
}

document.querySelectorAll('.joker').forEach((btn) => {
  // pointerdown + preventDefault keeps the text field focused, so the phone keyboard stays open.
  btn.addEventListener('pointerdown', (e) => e.preventDefault());
  btn.addEventListener('click', () => useJoker(btn.dataset.joker));
});

document.addEventListener('keydown', (e) => {
  if (!e.altKey || game?.mode !== 'survival') return;
  const k = { Digit1: 'reroll', Digit2: 'skip', Digit3: 'time' }[e.code];
  if (k) { e.preventDefault(); useJoker(k); }
});

// ---------- timer & HUD ----------
function beginTimer() {
  stopTimer();
  game.timer = setInterval(() => {
    updateHud();
    if (game.clock.left() <= 0) endGame();
  }, 100);
}
function stopTimer() { if (game?.timer) clearInterval(game.timer); }

function updateHud() {
  const left = game.clock.left();
  const full = game.mode === 'survival' ? Math.max(CONFIG.survival.barSeconds * 1000, left) : game.clock.ms;
  $('timer-fill').style.width = `${Math.min(100, (left / full) * 100)}%`;
  $('timer-text').textContent = fmtTime(left);
  document.querySelector('.timer').classList.toggle('low', game.clock.started && left <= 10000);
  $('btn-giveup').hidden = !isRunning();
  $('game-score').textContent = game.mode === 'survival' ? game.survival.score : (game.round?.score ?? 0);
  renderJokers();
}

function saveProgress() {
  if (game.mode !== 'daily') return;
  const r = game.round;
  save(`daily-progress.${today}`, {
    endsAt: game.clock.endsAt,
    lastSolveAt: r.lastSolveAt,
    slots: r.slots.map(({ status, answer, points }) => ({ status, answer, points })),
  });
}

// ---------- end ----------
function endGame() {
  if (!game || game.clock.stopped) return;
  stopTimer();
  document.activeElement?.blur();
  $('toast').classList.remove('show');
  if (game.mode === 'survival') return endSurvival();

  const { round, mode, puzzle, clock } = game;
  clock.stop();
  if (round.allSolved) {
    const sc = CONFIG.score;
    round.bonus = sc.countryComplete + Math.floor(clock.left() / 1000) * sc.perSecondLeft;
  }
  const result = {
    mode,
    date: today,
    number: puzzle?.number ?? null,
    name: round.country.name,
    flag: round.country.flag ?? '',
    score: round.score,
    bonus: round.bonus,
    timeLeft: clock.left(),
    slots: round.slots.map(({ letter, category, status, answer, points }) => ({ letter, category, status, answer, points })),
  };
  if (mode === 'daily') {
    save(`daily.${today}`, result);
    try { localStorage.removeItem(`cl.daily-progress.${today}`); } catch { /* ignore */ }
    recordDailyPlayed(today);
  }
  recordRound(mode, result);
  showDailyResult(result);
}

function endSurvival() {
  const s = game.survival;
  s.finish();
  const rounds = [...s.history, s.round].filter(Boolean);
  const result = {
    score: s.score,
    level: s.level,
    completed: s.completed,
    words: s.words,
    date: today,
    countries: rounds.map((r) => ({ name: r.country.name, flag: r.country.flag ?? '', solved: r.solvedCount, total: r.slots.length, all: r.allSolved, score: r.score })),
    last: s.round && !s.round.done
      ? s.round.slots.map(({ letter, category, status, answer, points }) => ({ letter, category, status, answer, points }))
      : [],
    lastName: s.round?.country.name,
  };
  const best = load('survival.best');
  const isBest = !best || result.score > best.score;
  if (isBest && result.score > 0) save('survival.best', { score: result.score, completed: result.completed, words: result.words, level: result.level, date: today });
  const stats = load('survival.stats', { games: 0, words: 0, completed: 0, bestLevel: 0 });
  save('survival.stats', {
    games: stats.games + 1,
    words: stats.words + result.words,
    completed: stats.completed + result.completed,
    bestLevel: Math.max(stats.bestLevel ?? 0, result.level),
  });
  recordSurvival(rounds.map((r) => r.slots));
  showSurvivalResult(result, isBest && result.score > 0, best);
}

// ---------- result screens ----------
function resetResult() {
  for (const id of ['result-best', 'result-stats', 'result-trail-card', 'share-row', 'share-preview', 'result-board-label', 'fact-card']) $(id).hidden = true;
  $('result-board').replaceChildren();
  $('next-daily').textContent = '';
}

function renderResultRows(slots) {
  const board = $('result-board');
  board.replaceChildren();
  for (const s of slots) {
    const li = el('li', `row ${s.status === 'solved' ? 'solved' : 'missed'}`);
    const main = el('div', 'row-main');
    const cat = el('div', 'cat');
    cat.append(el('span', null, catLabel(s.category)), el('span', 'pts', s.points ? `+${s.points}` : ''));
    main.append(cat);
    if (s.status === 'solved') {
      main.append(el('div', 'answer', s.answer));
    } else {
      const p = el('div', 'examples', s.status === 'skipped' ? 'skipped · e.g. ' : 'e.g. ');
      p.append(el('b', null, examplesFor(s.category, s.letter).join(', ')));
      main.append(p);
    }
    li.append(el('div', 'letter', s.letter), main);
    board.append(li);
  }
}

function showDailyResult(result) {
  resetResult();
  const solved = result.slots.filter((s) => s.status === 'solved').length;
  const total = result.slots.length;
  const country = data.countries.find((c) => c.name === result.name);
  $('result-label').textContent = result.mode === 'daily' ? `Daily #${result.number}` : 'Practice';
  $('result-flag').textContent = result.flag;
  $('result-name').textContent = result.name;
  $('result-score').textContent = result.score;
  $('result-summary').textContent =
    solved === total
      ? `All ${total} letters with ${Math.floor(result.timeLeft / 1000)} s left · +${result.bonus} bonus`
      : `${solved} of ${total} letters solved`;

  const isDaily = result.mode === 'daily';
  $('share-row').hidden = !isDaily;
  $('share-preview').hidden = !isDaily;
  if (isDaily) {
    const streak = currentStreak(today);
    $('result-streak').textContent = streak ? `🔥 ${streak}` : '';
    $('share-preview').textContent = shareText(result, streak);
  }
  renderResultRows(result.slots);

  if (country) {
    $('fact-card').hidden = false;
    const facts = pickFacts(country, data.countries);
    const fact = $('fact-text');
    fact.replaceChildren();
    if (facts.length) {
      const ul = el('ul', 'facts');
      facts.forEach((f) => ul.append(el('li', null, f)));
      fact.append(ul);
    }
    const dl = $('fact-list');
    dl.replaceChildren();
    for (const [k, v] of keyFacts(country)) dl.append(el('dt', null, k), el('dd', null, v));
  }

  if (isDaily) {
    const ms = Date.parse(`${utcDateString(new Date(Date.now() + 86400000))}T00:00:00Z`) - Date.now();
    $('next-daily').textContent = `Next daily country in ${Math.floor(ms / 3600000)} h ${Math.floor((ms % 3600000) / 60000)} min`;
  }
  $('btn-again').textContent = 'Play random country';
  $('btn-again').onclick = startPractice;
  show('result');
}

function showSurvivalResult(result, isBest, prevBest) {
  resetResult();
  $('result-label').textContent = 'Survival · Game over';
  $('result-flag').textContent = '⏱️';
  $('result-name').textContent = `Level ${result.level}`;
  $('result-score').textContent = result.score;
  $('result-best').hidden = !isBest;
  $('result-summary').textContent = isBest
    ? (prevBest ? `Previous best: ${prevBest.score}` : '')
    : prevBest ? `Highscore: ${prevBest.score}` : '';

  const stats = $('result-stats');
  stats.hidden = false;
  stats.replaceChildren();
  for (const [v, k] of [
    [result.completed, result.completed === 1 ? 'country' : 'countries'],
    [result.words, result.words === 1 ? 'word' : 'words'],
    [result.level, 'level'],
  ]) {
    const d = el('div', 'stat');
    d.append(el('b', null, v), el('span', null, k));
    stats.append(d);
  }

  $('share-row').hidden = false;
  $('share-preview').hidden = false;
  $('result-streak').textContent = '';
  $('share-preview').textContent = survivalShareText(result);

  if (result.countries.length) {
    $('result-trail-card').hidden = false;
    const trail = $('result-trail');
    trail.replaceChildren();
    for (const c of result.countries) {
      const li = el('li');
      li.append(
        el('span', null, c.all ? '✅' : '⬜'),
        el('span', null, `${c.flag} ${c.name}`),
        el('span', 'muted', `${c.solved}/${c.total}`),
        el('span', 't-score', `${c.score} pts`),
      );
      trail.append(li);
    }
  }

  if (result.last.length) {
    $('result-board-label').hidden = false;
    $('result-board-label').textContent = `Missing in ${result.lastName}`;
    renderResultRows(result.last);
  }
  $('btn-again').textContent = 'Play survival again';
  $('btn-again').onclick = startSurvival;
  show('result');
}

$('btn-share').addEventListener('click', async () => {
  const outcome = await shareResult($('share-preview').textContent);
  if (outcome === 'copied') toast('Copied to clipboard');
  else if (outcome === 'failed') toast('Could not share – copy the text below');
});

// ---------- tutorial & statistics ----------
function showTutorial() {
  save('tutorialSeen', true);
  show('tutorial');
}

function statTiles(container, tiles) {
  container.replaceChildren();
  for (const [v, k] of tiles) {
    const d = el('div', 'stat');
    d.append(el('b', null, v), el('span', null, k));
    container.append(d);
  }
}

function showStats() {
  const stats = loadStats();
  const streak = load('streak', { count: 0, best: 0 });
  const d = stats.daily;
  statTiles($('stats-daily'), [
    [d.played, 'played'],
    [d.played ? `${Math.round((d.perfect / d.played) * 100)}%` : '–', 'all solved'],
    [d.played ? Math.round(d.totalScore / d.played) : '–', 'avg score'],
    [currentStreak(today), 'streak'],
    [streak.best ?? 0, 'best streak'],
    [d.best || '–', 'best score'],
  ]);
  const sv = load('survival.stats', { games: 0, words: 0, completed: 0, bestLevel: 0 });
  const best = load('survival.best');
  statTiles($('stats-survival'), [
    [sv.games, 'games'],
    [best?.score ?? '–', 'highscore'],
    [sv.bestLevel || '–', 'best level'],
    [sv.completed, 'countries'],
    [sv.words, 'words'],
    [sv.games ? (sv.words / sv.games).toFixed(1) : '–', 'words / game'],
  ]);
  const list = $('stats-categories');
  list.replaceChildren();
  const rows = CATEGORIES.map((c) => ({ label: c.label, ...(stats.categories[c.id] ?? { asked: 0, solved: 0 }) }))
    .filter((r) => r.asked > 0)
    .sort((a, b) => b.solved / b.asked - a.solved / a.asked);
  $('stats-cat-info').textContent = rows.length
    ? `${stats.words} words solved in total (${stats.practice.played} practice rounds included). Your best and worst categories:`
    : 'Play a round to see how you do in each category.';
  for (const r of rows) {
    const pct = Math.round((r.solved / r.asked) * 100);
    const li = el('li');
    const bar = el('div', 'bar');
    const fill = el('i');
    fill.style.width = `${pct}%`;
    bar.append(fill);
    li.append(el('span', null, r.label), el('span', 'pct', `${r.solved}/${r.asked} · ${pct}%`), bar);
    list.append(li);
  }
  show('stats');
}

$('btn-help').addEventListener('click', showTutorial);
$('btn-help-2').addEventListener('click', showTutorial);
$('btn-stats').addEventListener('click', showStats);
$('btn-result-stats').addEventListener('click', showStats);
$('btn-tutorial-done').addEventListener('click', renderHome);
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', renderHome));
$('btn-reset').addEventListener('click', () => {
  if (!confirm('Delete all statistics, streak and highscore on this device? This cannot be undone.')) return;
  resetAll();
  save('tutorialSeen', true);
  showStats();
  toast('Statistics reset');
});

// ---------- navigation ----------
$('btn-daily').addEventListener('click', startDaily);
$('btn-practice').addEventListener('click', startPractice);
$('btn-survival').addEventListener('click', startSurvival);
$('btn-home').addEventListener('click', renderHome);
$('btn-giveup').addEventListener('click', () => {
  if (!isRunning()) return renderHome();
  if (confirm(game.mode === 'survival' ? 'End this run?' : 'Finish this round now?')) endGame();
});
$('btn-quit').addEventListener('click', () => {
  if (!isRunning()) return renderHome();
  if (game.mode === 'daily') return renderHome(); // the daily clock keeps running; continue from the menu
  if (confirm('Quit this game? It will not be saved.')) { game.clock.stop(); renderHome(); }
});

// ---------- boot ----------
loadData()
  .then((d) => {
    data = d;
    $('loading').hidden = true;
    initRuleStack({ data, show, toast, onHome: renderHome });
    $('btn-rulestack').addEventListener('click', () => openRuleStack(data));
    if (load('tutorialSeen')) renderHome();
    else showTutorial();
  })
  .catch((err) => {
    $('loading').textContent = `Could not load the game data (${err.message}). Start the game with "npm start".`;
  });


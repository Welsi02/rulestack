import { CONFIG } from './config.js';
import { loadData } from './data.js';
import { Round } from './round.js';
import { dailyPuzzle, dailyPool, utcDateString } from './daily.js';
import { assignCategories } from './assign.js';
import { load, save, currentStreak, recordDailyPlayed } from './storage.js';
import { shareText, shareResult } from './share.js';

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

let data;
let game = null; // { mode, round, puzzle, timer }

// ---------- screens ----------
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
const catLabel = (id) => data.categories[id].label;

// ---------- home ----------
function renderHome() {
  const puzzle = dailyPuzzle(data, today);
  const done = load(`daily.${today}`);
  $('home-daily-label').textContent = `Daily #${puzzle.number}`;
  $('home-daily-seconds').textContent = CONFIG.daily.seconds;
  $('home-streak').textContent = `🔥 ${currentStreak(today)}`;
  const inProgress = load(`daily-progress.${today}`);
  $('btn-daily').textContent = done ? "See today's result" : inProgress ? 'Continue daily' : 'Play daily';
  show('home');
}

// ---------- game ----------
function startDaily() {
  const done = load(`daily.${today}`);
  if (done) return showResult(done);
  const puzzle = dailyPuzzle(data, today);
  const round = new Round(data, puzzle.country, puzzle.slots, CONFIG.daily.seconds);
  const progress = load(`daily-progress.${today}`);
  game = { mode: 'daily', round, puzzle };
  if (progress) {
    // Resume after a reload: same clock, same answers.
    round.startedAt = progress.startedAt;
    round.lastSolveAt = progress.lastSolveAt;
    progress.slots.forEach((p, i) => Object.assign(round.slots[i], p));
    openBoard(true);
    if (round.timeLeft() <= 0) return endRound();
  } else {
    openBoard(false);
  }
}

function startPractice() {
  const pool = dailyPool(data);
  const prev = game?.round?.country?.name;
  let country;
  do country = pool[Math.floor(Math.random() * pool.length)];
  while (pool.length > 1 && country.name === prev);
  const slots = assignCategories(data.coverage, country.letters, Math.random);
  game = { mode: 'practice', round: new Round(data, country, slots, CONFIG.daily.seconds), puzzle: null };
  openBoard(false);
}

function openBoard(running) {
  const { round, mode, puzzle } = game;
  $('game-flag').textContent = round.country.flag ?? '';
  $('game-label').textContent = mode === 'daily' ? `Daily #${puzzle.number}` : 'Practice';
  $('ready-flag').textContent = round.country.flag ?? '';
  $('ready-name').textContent = round.country.name.toUpperCase();
  $('ready-info').textContent = `${round.slots.length} letters · ${Math.round(round.duration / 1000)} seconds`;
  $('ready').hidden = running;
  renderBoard();
  updateHud();
  show('game');
  if (running) beginTimer();
}

function renderBoard() {
  const board = $('board');
  board.replaceChildren();
  game.round.slots.forEach((slot, i) => {
    const li = el('li', `row ${slot.status}`);
    li.dataset.index = i;
    const main = el('div', 'row-main');
    const cat = el('div', 'cat');
    cat.append(el('span', null, catLabel(slot.category)), el('span', 'pts', slot.points ? `+${slot.points}` : ''));
    const input = el('input');
    Object.assign(input, {
      type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next',
      placeholder: `${slot.letter}…`, value: slot.answer ?? '', readOnly: slot.status !== 'open',
    });
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('aria-label', `${catLabel(slot.category)} starting with ${slot.letter}`);
    input.addEventListener('keydown', (e) => onKey(e, i));
    input.addEventListener('input', () => { li.querySelector('.hint').textContent = ''; });
    input.addEventListener('focus', () => li.classList.add('active'));
    input.addEventListener('blur', () => li.classList.remove('active'));
    main.append(cat, input, el('div', 'hint'));
    li.append(el('div', 'letter', slot.letter), main);
    li.addEventListener('click', () => { if (slot.status === 'open') input.focus(); });
    board.append(li);
  });
}

const rowAt = (i) => $('board').children[i];
function focusRow(i) {
  if (i < 0) return;
  const input = rowAt(i).querySelector('input');
  input.focus({ preventScroll: true });
  rowAt(i).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function onKey(e, i) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const { round } = game;
  if (!round.startedAt || round.finished) return;
  const input = e.target;
  const li = rowAt(i);
  if (!input.value.trim()) return focusRow(round.nextOpen(i));

  const res = round.submit(i, input.value);
  if (res.ok) {
    li.className = 'row solved';
    input.value = res.match;
    input.readOnly = true;
    li.querySelector('.pts').textContent = `+${res.points}`;
    if (res.typo) toast(`Close enough: ${res.match}`);
    saveProgress();
    updateHud();
    if (round.allSolved) return endRound();
    focusRow(round.nextOpen(i));
  } else if (res.reason !== 'closed') {
    li.querySelector('.hint').textContent =
      res.reason === 'letter' ? `Must start with ${round.slots[i].letter}` : `Not in our ${catLabel(round.slots[i].category)} list`;
    li.classList.remove('shake');
    void li.offsetWidth;
    li.classList.add('shake');
    input.select();
  }
}

function saveProgress() {
  if (game.mode !== 'daily') return;
  const r = game.round;
  save(`daily-progress.${today}`, {
    startedAt: r.startedAt,
    lastSolveAt: r.lastSolveAt,
    slots: r.slots.map(({ status, answer, points, typed }) => ({ status, answer, points, typed })),
  });
}

function beginTimer() {
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    updateHud();
    if (game.round.timeLeft() <= 0) endRound();
  }, 100);
}

function updateHud() {
  const r = game.round;
  const left = r.timeLeft();
  $('timer-fill').style.width = `${(left / r.duration) * 100}%`;
  $('timer-text').textContent = fmtTime(left);
  document.querySelector('.timer').classList.toggle('low', r.startedAt != null && left <= 10000);
  $('game-score').textContent = r.score;
}

$('btn-start').addEventListener('click', () => {
  game.round.start();
  saveProgress();
  $('ready').hidden = true;
  beginTimer();
  focusRow(0);
});

function endRound() {
  const { round, mode, puzzle } = game;
  clearInterval(game.timer);
  round.finish();
  document.activeElement?.blur();
  const result = {
    mode,
    date: today,
    number: puzzle?.number ?? null,
    name: round.country.name,
    flag: round.country.flag ?? '',
    score: round.score,
    bonus: round.bonus,
    timeLeft: round.timeLeft(),
    slots: round.slots.map(({ letter, category, status, answer, points }) => ({ letter, category, status, answer, points })),
  };
  if (mode === 'daily') {
    save(`daily.${today}`, result);
    try { localStorage.removeItem(`cl.daily-progress.${today}`); } catch { /* ignore */ }
    recordDailyPlayed(today);
  }
  showResult(result);
}

// ---------- result ----------
function showResult(result) {
  const solved = result.slots.filter((s) => s.status === 'solved').length;
  const total = result.slots.length;
  const country = data.countries.find((c) => c.name === result.name);
  $('result-label').textContent = result.mode === 'daily' ? `Daily #${result.number}` : 'Practice';
  $('result-flag').textContent = result.flag;
  $('result-name').textContent = result.name;
  $('result-score').textContent = result.score;
  $('result-summary').textContent =
    solved === total
      ? `All ${total} letters with ${Math.floor(result.timeLeft / 1000)}s left · +${result.bonus} bonus`
      : `${solved} of ${total} letters solved`;

  const isDaily = result.mode === 'daily';
  $('share-row').hidden = !isDaily;
  $('share-preview').hidden = !isDaily;
  if (isDaily) {
    const streak = currentStreak(today);
    $('result-streak').textContent = streak ? `🔥 ${streak}` : '';
    $('share-preview').textContent = shareText(result, streak);
  }

  const board = $('result-board');
  board.replaceChildren();
  for (const s of result.slots) {
    const li = el('li', `row ${s.status === 'solved' ? 'solved' : 'missed'}`);
    const main = el('div', 'row-main');
    const cat = el('div', 'cat');
    cat.append(el('span', null, catLabel(s.category)), el('span', 'pts', s.points ? `+${s.points}` : ''));
    main.append(cat);
    if (s.status === 'solved') {
      main.append(el('div', 'answer', s.answer));
    } else {
      const ex = (data.categories[s.category].byLetter[s.letter] ?? []).slice(0, CONFIG.examples).map((e) => e.name);
      const p = el('div', 'examples', 'e.g. ');
      p.append(el('b', null, ex.join(', ')));
      main.append(p);
    }
    li.append(el('div', 'letter', s.letter), main);
    board.append(li);
  }

  $('fact-text').textContent = country?.fact ?? '';
  const dl = $('fact-list');
  dl.replaceChildren();
  if (country) {
    const facts = [
      ['Capital', country.capital],
      ['Population', country.population ? `${(country.population / 1e6).toFixed(country.population < 1e7 ? 1 : 0)} million` : null],
      ['Currency', country.currency],
      [country.languages?.length > 1 ? 'Languages' : 'Language', country.languages?.join(', ')],
    ];
    for (const [k, v] of facts) if (v) dl.append(el('dt', null, k), el('dd', null, v));
  }

  const ms = Date.parse(`${utcDateString(new Date(Date.now() + 86400000))}T00:00:00Z`) - Date.now();
  $('next-daily').textContent = isDaily ? `Next daily country in ${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m` : '';
  show('result');
}

$('btn-share').addEventListener('click', async () => {
  const outcome = await shareResult($('share-preview').textContent);
  if (outcome === 'copied') toast('Copied to clipboard');
  else if (outcome === 'failed') toast('Could not share – copy the text below');
});

// ---------- navigation ----------
$('btn-daily').addEventListener('click', startDaily);
$('btn-practice').addEventListener('click', startPractice);
$('btn-again').addEventListener('click', startPractice);
$('btn-home').addEventListener('click', renderHome);
$('btn-giveup').addEventListener('click', () => {
  if (!game.round.startedAt) return renderHome();
  if (confirm('Finish this round now?')) endRound();
});
$('btn-quit').addEventListener('click', () => {
  if (!game.round.startedAt || game.round.finished) return renderHome();
  if (game.mode === 'daily') {
    // Daily keeps running in the background; you can continue from the menu.
    clearInterval(game.timer);
    return renderHome();
  }
  if (confirm('Quit this round?')) { clearInterval(game.timer); renderHome(); }
});

// ---------- boot ----------
loadData()
  .then((d) => {
    data = d;
    $('loading').hidden = true;
    renderHome();
  })
  .catch((err) => {
    $('loading').textContent = `Could not load the game data (${err.message}). Start the game with "npm start".`;
  });

import { CONFIG } from './config.js';
import { buildUniverse, SEMANTIC } from './rules.js';
import { initGame, openDaily, openSurvival, dayNumber, dailyState } from './rulestack-ui.js';
import { load, save, currentStreak, loadStats, resetAll } from './storage.js';
import { trackVisit } from './analytics.js';

trackVisit();

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// For testing other days: add ?date=2026-12-01 to the URL.
const params = new URLSearchParams(location.search);
const today = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date') : new Date().toISOString().slice(0, 10);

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

// ---------- data ----------
async function loadUniverse() {
  const get = (p) => fetch(`./data/${p}`).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${p}`);
    return r.json();
  });
  const ids = Object.keys(SEMANTIC);
  const [words, ...cats] = await Promise.all([get('words.json'), ...ids.map((id) => get(`categories/${id}.json`))]);
  const categories = Object.fromEntries(cats.map((c) => [c.id, c]));
  return buildUniverse(words, { categories }, CONFIG.ruleStack);
}

// ---------- home ----------
function renderHome() {
  const d = CONFIG.ruleStack.daily;
  $('home-daily-label').textContent = `Daily #${dayNumber(today)}`;
  $('home-streak').textContent = CONFIG.saveStats ? `🔥 ${currentStreak(today)}` : '';
  $('btn-stats').hidden = !CONFIG.saveStats;
  $('home-daily-info').textContent = `${d.targets.length} rounds · ${d.roundSeconds} s each · the same puzzle for everyone.`;
  $('btn-daily').textContent = { done: "See today's result", running: 'Continue daily', new: 'Play daily' }[dailyState(today)];
  const best = CONFIG.saveStats && loadStats().survival.best;
  $('home-best').textContent = best ? `🏆 ${best}` : '';
  show('home');
}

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
  const { daily: d, survival: s } = loadStats();
  const streak = load('streak', { count: 0, best: 0 });
  statTiles($('stats-daily'), [
    [d.played, 'played'],
    [d.played ? `${Math.round((d.won / d.played) * 100)}%` : '–', 'solved'],
    [d.played ? Math.round(d.totalScore / d.played) : '–', 'avg score'],
    [currentStreak(today), 'streak'],
    [streak.best ?? 0, 'best streak'],
    [d.best || '–', 'best score'],
  ]);
  statTiles($('stats-survival'), [
    [s.games, 'games'],
    [s.best || '–', 'highscore'],
    [s.bestRound || '–', 'best round'],
    [s.words, 'words'],
    [s.games ? (s.words / s.games).toFixed(1) : '–', 'words / game'],
    [d.played + s.games, 'games total'],
  ]);
  show('stats');
}

$('btn-help').addEventListener('click', showTutorial);
$('btn-help-2').addEventListener('click', showTutorial);
$('btn-stats').addEventListener('click', showStats);
$('btn-tutorial-done').addEventListener('click', renderHome);
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', renderHome));
$('btn-reset').addEventListener('click', () => {
  if (!confirm('Delete all statistics, streak and highscore on this device? This cannot be undone.')) return;
  resetAll();
  save('tutorialSeen', true);
  showStats();
  toast('Statistics reset');
});
$('btn-daily').addEventListener('click', openDaily);
$('btn-survival').addEventListener('click', openSurvival);

// ---------- boot ----------
loadUniverse()
  .then((universe) => {
    initGame({ show, toast, onHome: renderHome, universe, today });
    $('loading').hidden = true;
    if (load('tutorialSeen')) renderHome();
    else showTutorial();
  })
  .catch((err) => {
    $('loading').textContent = `Could not load the game data (${err.message}). Start the game with "npm start".`;
  });

// Screen for the Rule Stack word game.
import { CONFIG } from './config.js';
import { Clock } from './clock.js';
import { buildUniverse, ruleText } from './rules.js';
import { RuleStackGame } from './rulestack.js';
import { load, save } from './storage.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const cfg = CONFIG.ruleStack;

let universe = null;
let universePromise = null;
let game = null;
let clock = null;
let timer = null;
let ui = null; // { show, toast, onHome }

/** Loads the word list once (only when Rule Stack is opened). */
function getUniverse(data) {
  universePromise ??= fetch('./data/words.json')
    .then((r) => {
      if (!r.ok) throw new Error('Could not load data/words.json');
      return r.json();
    })
    .then((words) => (universe = buildUniverse(words, data, cfg)));
  return universePromise;
}

export function initRuleStack(helpers) {
  ui = helpers;
  $('rs-start').addEventListener('click', startGame);
  $('rs-again').addEventListener('click', () => openIntro(helpers.data));
  $('rs-home').addEventListener('click', () => { stop(); ui.onHome(); });
  $('rs-quit').addEventListener('click', () => {
    if (game && !game.over && clock?.started && !clock.stopped && !confirm('Quit this run? It will not be saved.')) return;
    stop();
    ui.onHome();
  });
  $('rs-end').addEventListener('click', () => { if (confirm('End this run?')) endGame(); });
  const input = $('rs-input');
  input.addEventListener('input', liveCheck);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submit();
  });
}

export function homeBest() {
  const best = load('rules.best');
  return best ? `🏆 ${best.score}` : '';
}

export async function openIntro(data) {
  stop();
  game = null;
  $('rs-intro').hidden = false;
  $('rs-play').hidden = true;
  $('rs-over').hidden = true;
  $('rs-score').textContent = '0';
  $('rs-label').textContent = 'Rule Stack';
  $('rs-lives').textContent = '❤️'.repeat(cfg.lives);
  $('rs-fits').textContent = '';
  setTimerDisplay(cfg.roundSeconds * 1000, cfg.roundSeconds * 1000);
  const best = load('rules.best');
  $('rs-intro-best').textContent = best ? `Highscore: ${best.score} pts · round ${best.round}` : '';
  ui.show('rules');
  const btn = $('rs-start');
  if (!universe) {
    btn.disabled = true;
    btn.textContent = 'Loading words…';
    try {
      await getUniverse(data);
    } catch (e) {
      btn.textContent = 'Could not load the word list';
      return;
    }
  }
  btn.disabled = false;
  btn.textContent = 'Start';
}

const DEBUG = new URLSearchParams(location.search).has('debug');

function startGame() {
  game = new RuleStackGame(universe, cfg);
  if (DEBUG) window.ruleStackGame = game; // for testing in the browser console
  $('rs-intro').hidden = true;
  $('rs-play').hidden = false;
  $('rs-over').hidden = true;
  $('rs-log').replaceChildren();
  nextRound();
}

function nextRound() {
  game.nextRound();
  clock = new Clock(game.roundSeconds());
  clock.start();
  $('rs-label').textContent = `Round ${game.round}`;
  renderRules(true);
  renderHud();
  const input = $('rs-input');
  input.value = '';
  $('rs-msg').textContent = '';
  liveCheck();
  input.focus({ preventScroll: true });
  clearInterval(timer);
  timer = setInterval(tick, 100);
}

function renderRules(fresh) {
  const ol = $('rs-rules');
  ol.replaceChildren();
  if (fresh && game.dropped) {
    const li = el('li', 'rule dropped');
    li.append(el('span', 'num', '–'), el('span', null, ruleText(game.dropped, game.ctx)), el('span', 'state', ''));
    ol.append(li);
  }
  game.rules.forEach((r, i) => {
    const li = el('li', 'rule');
    li.dataset.i = i;
    const text = el('span', null, ruleText(r, game.ctx));
    if (r === game.newRule && fresh) {
      text.append(el('span', 'new', 'NEW'));
      li.classList.add('enter');
    }
    li.append(el('span', 'num', i + 1), text, el('span', 'state', '·'));
    ol.append(li);
  });
}

function liveCheck() {
  if (!game) return;
  const value = $('rs-input').value;
  const res = game.check(value);
  const lis = [...$('rs-rules').querySelectorAll('.rule:not(.dropped)')];
  lis.forEach((li, i) => {
    const ok = res.rules[i];
    li.classList.toggle('ok', ok);
    li.classList.remove('bad');
    li.querySelector('.state').textContent = ok ? '✓' : '·';
  });
  const w = $('rs-word');
  w.className = 'rs-word';
  if (!res.n) w.textContent = '';
  else if (res.used) w.textContent = 'already used';
  else if (res.isWord) { w.textContent = 'real word ✓'; w.classList.add('yes'); }
  else w.textContent = 'not a word (yet)';
  $('rs-msg').textContent = '';
}

function submit() {
  if (!game || game.over || !clock || clock.stopped) return;
  const input = $('rs-input');
  const res = game.submit(input.value, clock.left() / 1000);
  if (res.ok) {
    clock.stop();
    addLog(game.history.at(-1), $('rs-log'), true);
    ui.toast(`+${res.points}${res.rare ? ' · rare word!' : ''}`, 1200);
    nextRound();
    return;
  }
  if (res.reason === 'empty') return;
  const msg = { used: 'You already used that word', unknown: 'Not in our word list' }[res.reason];
  if (res.reason === 'rules') {
    const lis = [...$('rs-rules').querySelectorAll('.rule:not(.dropped)')];
    res.failed.forEach((i) => lis[i]?.classList.add('bad'));
    $('rs-msg').textContent = `Breaks rule ${res.failed.map((i) => i + 1).join(' and ')}`;
  } else {
    $('rs-msg').textContent = msg;
  }
  const wrap = $('rs-input-wrap');
  wrap.classList.remove('shake');
  void wrap.offsetWidth;
  wrap.classList.add('shake');
  input.select();
}

function tick() {
  if (!clock) return;
  setTimerDisplay(clock.left(), clock.ms);
  if (clock.left() > 0) return;
  clearInterval(timer);
  clock.stop();
  game.timeout();
  addLog(game.history.at(-1), $('rs-log'), true);
  renderHud();
  if (game.over) return endGame();
  ui.toast(`Time's up! ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left`, 1600);
  nextRound();
}

function setTimerDisplay(left, full) {
  $('rs-timer-fill').style.width = `${Math.min(100, (left / full) * 100)}%`;
  const s = Math.ceil(left / 1000);
  $('rs-timer-text').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('rs-timer').classList.toggle('low', left <= 5000);
}

function renderHud() {
  $('rs-score').textContent = game.score;
  $('rs-lives').textContent = '❤️'.repeat(Math.max(0, game.lives)) + '🖤'.repeat(Math.max(0, cfg.lives - game.lives));
  $('rs-fits').textContent = `${game.knownFits} well-known word${game.knownFits === 1 ? '' : 's'} fit`;
}

function addLog(entry, list, prepend) {
  const li = el('li', `${entry.ok ? '' : 'fail'} fresh`);
  const top = el('div', 'top');
  top.append(
    el('span', null, entry.ok ? `✓ ${entry.word}${entry.rare ? ' ✨' : ''}` : '✗ Time\'s up'),
    el('span', null, entry.ok ? `+${entry.points}` : `Round ${entry.round}`),
  );
  li.append(top);
  if (entry.rules) li.append(el('div', 'rules-line', entry.rules.join(' · ')));
  const ex = el('div', 'ex', `${entry.possible} words would have fit${entry.examples.length ? ', e.g. ' : ''}`);
  if (entry.examples.length) ex.append(el('b', null, entry.examples.join(', ')));
  li.append(ex);
  if (prepend) list.prepend(li);
  else list.append(li);
}

function endGame() {
  if (!game) return;
  stop();
  const best = load('rules.best');
  const isBest = game.score > 0 && (!best || game.score > best.score);
  if (isBest) save('rules.best', { score: game.score, round: game.round, words: game.words });
  const stats = load('rules.stats', { games: 0, words: 0, bestRound: 0 });
  save('rules.stats', { games: stats.games + 1, words: stats.words + game.words, bestRound: Math.max(stats.bestRound, game.round) });
  $('rs-play').hidden = true;
  $('rs-over').hidden = false;
  $('rs-label').textContent = 'Game over';
  $('rs-final').textContent = game.score;
  $('rs-newbest').hidden = !isBest;
  $('rs-summary').textContent = `${game.words} word${game.words === 1 ? '' : 's'} · reached round ${game.round}` +
    (!isBest && best ? ` · highscore ${best.score}` : '');
  const list = $('rs-log-final');
  list.replaceChildren();
  game.history.forEach((h) => addLog(h, list, false));
  document.activeElement?.blur();
}

function stop() {
  clearInterval(timer);
  clock?.stop();
}

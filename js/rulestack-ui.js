// Game screen for both modes: Daily (fixed 6 rounds, same for everyone) and Survival (endless).
import { CONFIG } from './config.js';
import { Clock } from './clock.js';
import { ruleText, buildSequence } from './rules.js';
import { RuleStackGame } from './rulestack.js';
import { seeded } from './rng.js';
import { load, save, remove, currentStreak, recordDailyPlayed, recordDaily, recordSurvival } from './storage.js';
import { dailyShareText, survivalShareText, shareResult } from './share.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const cfg = CONFIG.ruleStack;
const DEBUG = new URLSearchParams(location.search).has('debug');

let ui; // { show, toast, onHome, universe, today }
let mode = null; // 'daily' | 'survival'
let game = null;
let clock = null;
let timer = null;
let sequenceCache = null;

// ---------- daily helpers ----------
export function dayNumber(dateStr) {
  return Math.round((Date.parse(dateStr) - Date.parse(CONFIG.epoch)) / 86400000) + 1;
}

/** The daily rounds for a date – identical for everyone because the random generator is seeded with the date. */
export function dailySequence(universe, dateStr) {
  if (sequenceCache?.date === dateStr) return sequenceCache.seq;
  const seq = buildSequence([...universe.values()], seeded(`rulestack-daily-${dateStr}`), cfg, cfg.daily.targets);
  sequenceCache = { date: dateStr, seq };
  return seq;
}

export function dailyState(today) {
  if (!CONFIG.saveStats) return 'new';
  if (load(`daily.${today}`)) return 'done';
  if (load(`daily-progress.${today}`)) return 'running';
  return 'new';
}

// ---------- setup ----------
export function initGame(helpers) {
  ui = helpers;
  $('rs-start').addEventListener('click', startGame);
  $('rs-home').addEventListener('click', () => { stop(); ui.onHome(); });
  $('rs-again').addEventListener('click', () => openSurvival());
  $('rs-daily-again').addEventListener('click', () => openDaily());
  $('rs-quit').addEventListener('click', quit);
  $('rs-skip').addEventListener('click', skip);
  $('rs-end').addEventListener('click', () => {
    if (confirm(mode === 'daily' ? 'Give up today’s daily? It counts as played.' : 'End this run?')) endGame();
  });
  $('rs-share').addEventListener('click', async () => {
    const outcome = await shareResult($('rs-share-preview').textContent);
    if (outcome === 'copied') ui.toast('Copied to clipboard');
    else if (outcome === 'failed') ui.toast('Could not share – copy the text below');
  });
  const input = $('rs-input');
  input.addEventListener('input', liveCheck);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submit();
  });
}

function quit() {
  const running = game && !game.over && clock && !clock.stopped;
  if (running && mode === 'survival' && !confirm('Quit this run? It will not be saved.')) return;
  // A running daily keeps its clock (wall time) – you can continue from the menu.
  stop(mode === 'daily');
  game = null;
  ui.onHome();
}

function showPart(part) {
  $('rs-intro').hidden = part !== 'intro';
  $('rs-play').hidden = part !== 'play';
  $('rs-over').hidden = part !== 'over';
  $('rs-timer').style.visibility = part === 'over' ? 'hidden' : 'visible';
  $('rs-end').textContent = mode === 'daily' ? 'Give up' : 'End run';
  if (part !== 'play') $('rs-fits').textContent = '';
}

// ---------- open a mode ----------
export function openDaily() {
  mode = 'daily';
  stop(true);
  game = null;
  const today = ui.today;
  const number = dayNumber(today);
  $('rs-label').textContent = `Daily #${number}`;
  const done = CONFIG.saveStats && load(`daily.${today}`);
  if (done) {
    ui.show('game');
    return showOver(done);
  }
  const progress = CONFIG.saveStats && load(`daily-progress.${today}`);
  if (progress) return resumeDaily(progress);

  resetHud(cfg.daily.lives, cfg.daily.roundSeconds);
  $('rs-intro-title').textContent = `📅 Daily #${number}`;
  fillIntro([
    `${cfg.daily.targets.length} rounds – the same for everyone today.`,
    'Each round one new rule joins; with three rules the oldest one leaves.',
    `${cfg.daily.roundSeconds} seconds per round, ${cfg.daily.lives} hearts.`,
    `Get through all ${cfg.daily.targets.length} rounds to solve the daily.`,
  ], '');
  showPart('intro');
  ui.show('game');
}

export function openSurvival() {
  mode = 'survival';
  stop();
  game = null;
  $('rs-label').textContent = 'Survival';
  resetHud(cfg.lives, cfg.roundSeconds);
  $('rs-intro-title').textContent = '⏱️ Survival';
  const best = CONFIG.saveStats && load('stats.survival', {}).best;
  fillIntro([
    'Endless rounds. Each round one new rule joins; with three rules the oldest one leaves.',
    `${cfg.roundSeconds} seconds per round at first – it gets shorter, and the rules get tougher.`,
    `${cfg.lives} hearts. Time runs out → you lose one.`,
  ], best ? `Highscore: ${best} pts` : '');
  showPart('intro');
  ui.show('game');
}

function fillIntro(lines, best) {
  $('rs-intro-list').replaceChildren(...lines.map((t) => el('li', null, t)));
  $('rs-intro-best').textContent = best;
}

function resetHud(lives, seconds) {
  $('rs-score').textContent = '0';
  $('rs-lives').textContent = '❤️'.repeat(lives);
  $('rs-progress').textContent = '';
  $('rs-fits').textContent = '';
  setTimerDisplay(seconds * 1000, seconds * 1000);
}

function newGame() {
  if (mode === 'daily') {
    return new RuleStackGame(ui.universe, cfg, {
      sequence: dailySequence(ui.universe, ui.today),
      lives: cfg.daily.lives,
      roundSeconds: cfg.daily.roundSeconds,
    });
  }
  return new RuleStackGame(ui.universe, cfg);
}

function startGame() {
  game = newGame();
  if (DEBUG) window.ruleStackGame = game; // for testing in the browser console
  $('rs-log').replaceChildren();
  showPart('play');
  nextRound();
}

function resumeDaily(progress) {
  game = newGame();
  if (DEBUG) window.ruleStackGame = game;
  game.restore(progress.snap);
  $('rs-log').replaceChildren();
  game.history.forEach((h) => addLog(h, $('rs-log'), true));
  showPart('play');
  ui.show('game');
  if (game.over) return endGame();
  if (game.resolved || !progress.endsAt) return nextRound();
  clock = new Clock(game.roundSeconds());
  clock.endsAt = progress.endsAt;
  startRoundUi(true);
}

// ---------- rounds ----------
function nextRound() {
  game.nextRound();
  clock = new Clock(game.roundSeconds());
  clock.start();
  saveProgress();
  startRoundUi(true);
}

function startRoundUi(fresh) {
  renderRules(fresh);
  renderHud();
  const input = $('rs-input');
  input.value = '';
  $('rs-msg').textContent = '';
  liveCheck();
  input.focus({ preventScroll: true });
  clearInterval(timer);
  timer = setInterval(tick, 100);
  tick();
}

function saveProgress() {
  if (mode !== 'daily' || !game || !CONFIG.saveStats) return;
  save(`daily-progress.${ui.today}`, { snap: game.snapshot(), endsAt: clock?.endsAt ?? null });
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
  const res = game.check($('rs-input').value);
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
  if (!game || game.over || !clock || clock.stopped || game.resolved) return;
  const input = $('rs-input');
  const res = game.submit(input.value, clock.left() / 1000);
  if (res.ok) {
    clock.stop();
    addLog(game.history.at(-1), $('rs-log'), true);
    ui.toast(`+${res.points}${res.rare ? ' · rare word ✨' : ''}`, 1200);
    afterRound();
    return;
  }
  if (res.reason === 'empty' || res.reason === 'closed') return;
  if (res.reason === 'rules') {
    const lis = [...$('rs-rules').querySelectorAll('.rule:not(.dropped)')];
    res.failed.forEach((i) => lis[i]?.classList.add('bad'));
    $('rs-msg').textContent = `Breaks rule ${res.failed.map((i) => i + 1).join(' and ')}`;
  } else {
    $('rs-msg').textContent = { used: 'You already used that word', unknown: 'Not in our word list' }[res.reason];
  }
  const wrap = $('rs-input-wrap');
  wrap.classList.remove('shake');
  void wrap.offsetWidth;
  wrap.classList.add('shake');
  input.select();
}

function tick() {
  if (!clock || clock.stopped || !game) return;
  setTimerDisplay(clock.left(), clock.ms);
  if (clock.left() > 0) return;
  loseRound(false);
}

/** "Next": nothing comes to mind – skip the round for a heart. */
function skip() {
  if (!game || game.over || game.resolved || !clock || clock.stopped) return;
  if (game.lives === 1 && !confirm('This is your last heart – skipping ends the game. Skip anyway?')) return;
  loseRound(true);
}

function loseRound(skipped) {
  clearInterval(timer);
  clock.stop();
  game.timeout(skipped);
  addLog(game.history.at(-1), $('rs-log'), true);
  renderHud();
  const left = `${game.lives} ${game.lives === 1 ? 'heart' : 'hearts'} left`;
  if (!game.over) ui.toast(skipped ? `Skipped · ${left}` : `Time's up! ${left}`, 1600);
  afterRound();
}

function afterRound() {
  saveProgress();
  if (game.over) return endGame();
  nextRound();
}

function setTimerDisplay(left, full) {
  $('rs-timer-fill').style.width = `${Math.min(100, (left / full) * 100)}%`;
  const s = Math.ceil(left / 1000);
  $('rs-timer-text').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('rs-timer').classList.toggle('low', left <= 5000);
}

function progressDots(history, total) {
  return Array.from({ length: total }, (_, i) => (history[i] ? (history[i].ok ? '🟩' : '🟥') : '⬜')).join('');
}

function renderHud() {
  $('rs-score').textContent = game.score;
  $('rs-lives').textContent = '❤️'.repeat(Math.max(0, game.lives)) + '🖤'.repeat(Math.max(0, game.maxLives - game.lives));
  $('rs-progress').textContent = mode === 'daily' ? progressDots(game.history, game.maxRounds) : `Round ${game.round}`;
  $('rs-fits').textContent = `${game.knownFits} well-known word${game.knownFits === 1 ? '' : 's'} fit`;
}

/** One line in the round log. Example answers only for rounds you didn't solve. */
function addLog(entry, list, prepend) {
  const li = el('li', `${entry.ok ? '' : 'fail'} fresh`);
  const top = el('div', 'top');
  top.append(
    el('span', null, entry.ok ? `✓ ${entry.word}${entry.rare ? ' ✨' : ''}` : entry.skipped ? '✗ Skipped' : '✗ Time’s up'),
    el('span', null, entry.ok ? `+${entry.points}` : `Round ${entry.round}`),
  );
  li.append(top);
  if (entry.rules) li.append(el('div', 'rules-line', entry.rules.join(' · ')));
  if (!entry.ok) {
    const ex = el('div', 'ex', `${entry.possible} words would have fitted${entry.examples?.length ? ', e.g. ' : ''}`);
    if (entry.examples?.length) ex.append(el('b', null, entry.examples.join(', ')));
    li.append(ex);
  }
  if (prepend) list.prepend(li);
  else list.append(li);
}

// ---------- end ----------
function endGame() {
  if (!game) return;
  stop();
  if (mode === 'daily') {
    const today = ui.today;
    const result = {
      mode: 'daily', date: today, number: dayNumber(today), won: game.won, score: game.score,
      words: game.words, rounds: game.history.map((h) => h.ok), total: game.maxRounds, history: game.history,
    };
    if (CONFIG.saveStats) {
      save(`daily.${today}`, result);
      remove(`daily-progress.${today}`);
      recordDailyPlayed(today);
      recordDaily(result);
    }
    return showOver(result);
  }
  const result = { mode: 'survival', score: game.score, words: game.words, round: game.round, history: game.history };
  const prevBest = (CONFIG.saveStats && load('stats.survival', {}).best) || 0;
  const isBest = CONFIG.saveStats && recordSurvival(result);
  showOver(result, isBest, prevBest);
}

function showOver(result, isBest = false, prevBest = 0) {
  showPart('over');
  document.activeElement?.blur();
  $('rs-final').textContent = result.score;
  $('rs-score').textContent = result.score;
  $('rs-newbest').hidden = !isBest;
  if (result.mode === 'daily') {
    const solved = result.rounds.filter(Boolean).length;
    $('rs-over-label').textContent = `Daily #${result.number}`;
    $('rs-over-title').textContent = result.won ? '✅ Solved!' : '❌ Not this time';
    $('rs-summary').textContent = `${solved} of ${result.total} rounds · ${result.words} ${result.words === 1 ? 'word' : 'words'}`;
    const streak = CONFIG.saveStats ? currentStreak(ui.today) : 0;
    $('rs-streak').textContent = streak ? `🔥 ${streak}` : '';
    const padded = { ...result, rounds: [...result.rounds, ...Array(Math.max(0, result.total - result.rounds.length)).fill(false)] };
    $('rs-share-preview').textContent = dailyShareText(padded, streak);
    $('rs-again').textContent = 'Play survival';
    $('rs-daily-again').hidden = CONFIG.saveStats;
    const ms = Date.parse(`${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}T00:00:00Z`) - Date.now();
    $('rs-next-daily').textContent = '';
    if (CONFIG.saveStats) $('rs-next-daily').textContent = `Next daily in ${Math.floor(ms / 3600000)} h ${Math.floor((ms % 3600000) / 60000)} min`;
    $('rs-lives').textContent = '';
    $('rs-progress').textContent = progressDots(result.history, result.total);
  } else {
    $('rs-over-label').textContent = 'Survival · Game over';
    $('rs-over-title').textContent = `Round ${result.round}`;
    $('rs-summary').textContent = `${result.words} ${result.words === 1 ? 'word' : 'words'}` +
      (!isBest && prevBest ? ` · highscore ${prevBest}` : isBest && prevBest ? ` · previous best ${prevBest}` : '');
    $('rs-streak').textContent = '';
    $('rs-share-preview').textContent = survivalShareText(result);
    $('rs-again').textContent = 'Play again';
    $('rs-daily-again').hidden = true;
    $('rs-next-daily').textContent = '';
  }
  const list = $('rs-log-final');
  list.replaceChildren();
  // Newest round on top.
  [...result.history].reverse().forEach((h) => addLog(h, list, false));
}

function stop(keepDailyClock = false) {
  clearInterval(timer);
  if (!keepDailyClock) clock?.stop();
}

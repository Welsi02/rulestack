// Game screen for both modes: Daily (fixed 10 rounds, same for everyone) and Survival (endless).
import { CONFIG } from './config.js';
import { Clock } from './clock.js';
import { ruleText, ruleKind, KIND_LABEL, buildSequence } from './rules.js';
import { RuleStackGame } from './rulestack.js';
import { seeded } from './rng.js';
import { load, save, remove, currentStreak, recordDailyPlayed, recordDaily, recordSurvival } from './storage.js';
import { dailyShareText, survivalShareText, shareResult, toughestRound } from './share.js';
import { sound, isMuted, setMuted } from './sound.js';
import { trackEvent } from './analytics.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const cfg = CONFIG.ruleStack;
const DEBUG = new URLSearchParams(location.search).has('debug');
const PAUSE_MS = 650; // short moment to see the green/red card before the next round

let ui; // { show, toast, onHome, universe, today }
let mode = null; // 'daily' | 'survival'
let game = null;
let clock = null;
let timer = null;
let pending = null;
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

// ---------- small building blocks ----------
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.4-4.5-9.4-9.2C1.2 8.4 3.3 5 6.7 5c2 0 3.4 1.1 4.3 2.5h2C13.9 6.1 15.3 5 17.3 5c3.4 0 5.5 3.4 4.1 6.8C19.4 16.5 12 21 12 21z"/></svg>';

function heart(lost, pop) {
  const s = el('span', `heart${lost ? ' lost' : ''}${pop ? ' pop' : ''}`);
  s.innerHTML = HEART;
  return s;
}

const KIND_SYMBOL = { meaning: '✦', letters: 'Aa', length: '↔' };

/** One rule as a row of the card: coloured kind symbol, text, check circle. */
function ruleRow(text, kind, extra = '') {
  const li = el('li', `rule k-${kind} ${extra}`.trim());
  const badge = el('span', 'kind', KIND_SYMBOL[kind] ?? '');
  badge.title = KIND_LABEL[kind] ?? '';
  li.append(badge, el('span', 'txt', text), el('span', 'state', '✓'));
  return li;
}

const SPEAKER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/>';
function renderSoundButtons() {
  document.querySelectorAll('[data-sound]').forEach((b) => {
    b.innerHTML = SPEAKER + (isMuted() ? '<path d="m22 9-6 6M16 9l6 6"/></svg>' : '<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>');
    b.setAttribute('aria-pressed', String(!isMuted()));
  });
}

/** Progress of a daily as little bars: solved green, missed red, current round dark. */
function dots(history, total, current) {
  const box = el('div', 'dots');
  for (let i = 0; i < total; i++) {
    const h = history[i];
    box.append(el('span', `dot${h ? (h.ok ? ' ok' : ' bad') : i === current ? ' now' : ''}`));
  }
  return box;
}

// ---------- setup ----------
export function initGame(helpers) {
  ui = helpers;
  $('rs-start').addEventListener('click', startGame);
  $('rs-home').addEventListener('click', () => { stop(); ui.onHome(); });
  // "Play again" replays the same mode; the daily can only be replayed while statistics aren't saved.
  $('rs-again').addEventListener('click', () => (mode === 'daily' && !CONFIG.saveStats ? openDaily() : openSurvival()));
  $('rs-alt').addEventListener('click', () => openSurvival());
  $('rs-quit').addEventListener('click', quit);
  $('rs-skip').addEventListener('click', skip);
  $('rs-go').addEventListener('click', () => { submit(); $('rs-input').focus({ preventScroll: true }); });
  document.querySelectorAll('[data-sound]').forEach((b) => b.addEventListener('click', () => {
    setMuted(!isMuted());
    renderSoundButtons();
    if (!isMuted()) sound.check(3);
  }));
  renderSoundButtons();
  $('rs-end').addEventListener('click', () => {
    if (confirm(mode === 'daily' ? 'Give up today’s daily? It counts as played.' : 'End this run?')) endGame();
  });
  $('rs-share').addEventListener('click', async () => {
    trackEvent(`${mode}/share`);
    const outcome = await shareResult($('rs-share-preview').textContent);
    if (outcome === 'copied') ui.toast('Copied – paste it to your friends');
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
  if (running) trackEvent(`${mode}/left-in-round-${game.round}`);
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
  $('rs-intro-title').textContent = `Daily #${number}`;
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
  $('rs-intro-title').textContent = 'Survival';
  const best = CONFIG.saveStats && load('stats.survival', {}).best;
  fillIntro([
    'Endless rounds. Each round one new rule joins; with three rules the oldest one leaves.',
    `${cfg.roundSeconds} seconds per round at first – it gets shorter, and the rules get tougher.`,
    `${cfg.lives} hearts. Time runs out or you skip → you lose one.`,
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
  $('rs-lives').replaceChildren(...Array.from({ length: lives }, () => heart(false)));
  $('rs-progress').replaceChildren();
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
  trackEvent(`${mode}/start`);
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
  pending = null;
  game.nextRound();
  clock = new Clock(game.roundSeconds());
  clock.start();
  saveProgress();
  startRoundUi(true);
}

function startRoundUi(fresh) {
  $('rs-stack').classList.remove('win', 'lose');
  if (fresh) sound.newRule();
  lastOkCount = 0;
  lastTickSecond = null;
  renderRules(fresh);
  renderHud();
  const input = $('rs-input');
  input.value = '';
  input.readOnly = false;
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
  if (fresh && game.dropped) ol.append(ruleRow(ruleText(game.dropped, game.ctx), ruleKind(game.dropped), 'dropped'));
  for (const r of game.rules) {
    const isNew = fresh && r === game.newRule;
    const li = ruleRow(ruleText(r, game.ctx), ruleKind(r), isNew ? 'enter' : '');
    if (isNew) li.querySelector('.txt').append(el('span', 'new', 'NEW'));
    ol.append(li);
  }
}

let lastOkCount = 0;
let lastTickSecond = null;

const liveRows = () => [...$('rs-rules').querySelectorAll('.rule:not(.dropped)')];

function liveCheck() {
  if (!game || game.resolved) return;
  const res = game.check($('rs-input').value);
  liveRows().forEach((li, i) => {
    li.classList.toggle('ok', res.rules[i]);
    li.classList.remove('bad');
  });
  const okCount = res.rules.filter(Boolean).length;
  if (okCount > lastOkCount) sound.check(okCount);
  lastOkCount = okCount;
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
    clearInterval(timer);
    clock.stop();
    input.readOnly = true;
    liveRows().forEach((li) => li.classList.add('ok'));
    $('rs-stack').classList.add('win');
    const pill = $('rs-score').parentElement;
    pill.classList.remove('bump');
    void pill.offsetWidth;
    pill.classList.add('bump');
    navigator.vibrate?.(30);
    sound.ok(res.rare);
    addLog(game.history.at(-1), $('rs-log'), true);
    renderHud();
    ui.toast(`+${res.points}${res.rare ? ' · rare word ✨' : ''}`, 1200);
    finishRound();
    return;
  }
  if (res.reason === 'empty' || res.reason === 'closed') return;
  sound.bad();
  if (res.reason === 'rules') {
    const rows = liveRows();
    res.failed.forEach((i) => rows[i]?.classList.add('bad'));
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
  const sec = Math.ceil(clock.left() / 1000);
  if (sec <= 5 && sec > 0 && sec !== lastTickSecond) sound.tick();
  lastTickSecond = sec;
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
  $('rs-input').readOnly = true;
  $('rs-stack').classList.add('lose');
  navigator.vibrate?.([40, 60, 40]);
  sound.lose();
  addLog(game.history.at(-1), $('rs-log'), true);
  renderHud(true);
  const left = `${game.lives} ${game.lives === 1 ? 'heart' : 'hearts'} left`;
  if (!game.over) ui.toast(skipped ? `Skipped · ${left}` : `Time's up! ${left}`, 1600);
  finishRound();
}

function finishRound() {
  saveProgress();
  clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    if (!game) return;
    if (game.over) endGame();
    else nextRound();
  }, PAUSE_MS);
}

function setTimerDisplay(left, full) {
  $('rs-timer-fill').style.width = `${Math.min(100, (left / full) * 100)}%`;
  const s = Math.ceil(left / 1000);
  $('rs-timer-text').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('rs-timer').classList.toggle('low', left <= 5000);
}

function renderHud(lostHeart = false) {
  $('rs-score').textContent = game.score;
  $('rs-lives').replaceChildren(...Array.from({ length: game.maxLives }, (_, i) =>
    heart(i >= game.lives, lostHeart && i === game.lives)));
  if (mode === 'daily') {
    $('rs-progress').replaceChildren(dots(game.history, game.maxRounds, game.resolved ? -1 : game.round - 1));
  } else {
    $('rs-progress').replaceChildren(el('span', 'round-text', `Round ${game.round}`));
  }
  $('rs-fits').textContent = `${game.knownFits} word${game.knownFits === 1 ? '' : 's'} fit`;
}


/** One line in the round log. Example answers only for rounds you didn't solve. */
function addLog(entry, list, prepend) {
  const li = el('li', `${entry.ok ? '' : 'fail'} fresh`);
  const top = el('div', 'top');
  top.append(
    el('span', entry.ok ? 'w' : null, entry.ok ? `✓ ${entry.word}${entry.rare ? ' ✨' : ''}` : entry.skipped ? '✗ Skipped' : '✗ Time’s up'),
    el('span', null, entry.ok ? `+${entry.points}` : `Round ${entry.round}`),
  );
  li.append(top, el('div', 'rules-line', (entry.rules ?? []).join(' · ')));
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
    trackEvent(result.won ? 'daily/solved' : 'daily/failed');
    trackEvent(`daily/rounds-solved-${result.rounds.filter(Boolean).length}`);
    return showOver(result, false, 0, true);
  }
  const result = { mode: 'survival', score: game.score, words: game.words, round: game.round, history: game.history };
  const prevBest = (CONFIG.saveStats && load('stats.survival', {}).best) || 0;
  const isBest = CONFIG.saveStats && recordSurvival(result);
  const r = result.round;
  trackEvent(`survival/reached-round-${r <= 5 ? '1-5' : r <= 10 ? '6-10' : r <= 15 ? '11-15' : r <= 20 ? '16-20' : '21+'}`);
  showOver(result, isBest, prevBest, true);
}

function showChallenge(history) {
  const t = toughestRound(history);
  $('rs-challenge').hidden = !t;
  if (!t) return;
  $('rs-challenge-label').textContent = t.ok ? 'Your toughest round' : 'The one that got you';
  $('rs-challenge-rules').replaceChildren(...t.rules.map((r, i) => ruleRow(r, t.kinds?.[i] ?? 'letters', t.ok ? 'ok' : '')));
  const found = $('rs-challenge-found');
  found.replaceChildren();
  if (t.ok) {
    found.append('You found ', el('b', null, t.word), ` – only ${t.known ?? t.possible} well-known words fit.`);
  } else {
    found.append(`${t.possible} words would have fitted`, ...(t.examples?.length ? [', e.g. ', el('b', null, t.examples.join(', '))] : []));
  }
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['var(--k-meaning-mid)', 'var(--k-letters-mid)', 'var(--k-length-mid)', 'var(--ok)', 'var(--ink)'];
  const box = el('div', 'confetti');
  for (let i = 0; i < 70; i++) {
    const c = el('i');
    c.style.left = `${Math.random() * 100}%`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
    c.style.setProperty('--d', `${1.4 + Math.random() * 1.4}s`);
    c.style.setProperty('--delay', `${Math.random() * 0.4}s`);
    box.append(c);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3500);
}

function showOver(result, isBest = false, prevBest = 0, fresh = false) {
  showPart('over');
  document.activeElement?.blur();
  $('rs-final').textContent = result.score;
  $('rs-score').textContent = result.score;
  $('rs-newbest').hidden = !isBest;
  const overDots = $('rs-over-dots');
  if (result.mode === 'daily') {
    const solved = result.rounds.filter(Boolean).length;
    $('rs-over-label').textContent = `Daily #${result.number}`;
    $('rs-over-title').textContent = result.won ? 'Solved!' : 'Not this time';
    overDots.replaceWith(Object.assign(dots(result.history, result.total, -1), { id: 'rs-over-dots' }));
    $('rs-summary').textContent = `${solved} of ${result.total} rounds · ${result.words} ${result.words === 1 ? 'word' : 'words'}`;
    const streak = CONFIG.saveStats ? currentStreak(ui.today) : 0;
    $('rs-streak').textContent = streak ? `🔥 ${streak}` : '';
    const padded = { ...result, rounds: [...result.rounds, ...Array(Math.max(0, result.total - result.rounds.length)).fill(false)] };
    $('rs-share-preview').textContent = dailyShareText(padded, streak);
    $('rs-again').textContent = CONFIG.saveStats ? 'Play survival' : 'Play again';
    $('rs-alt').hidden = CONFIG.saveStats;
    const ms = Date.parse(`${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}T00:00:00Z`) - Date.now();
    $('rs-next-daily').textContent = CONFIG.saveStats ? `Next daily in ${Math.floor(ms / 3600000)} h ${Math.floor((ms % 3600000) / 60000)} min` : '';
    $('rs-lives').replaceChildren();
    $('rs-progress').replaceChildren();
    if (fresh && result.won) { confetti(); sound.win(); } else if (fresh) sound.over();
  } else {
    overDots.replaceChildren();
    $('rs-over-label').textContent = 'Survival · Game over';
    $('rs-over-title').textContent = `Round ${result.round}`;
    $('rs-summary').textContent = `${result.words} ${result.words === 1 ? 'word' : 'words'}` +
      (!isBest && prevBest ? ` · highscore ${prevBest}` : isBest && prevBest ? ` · previous best ${prevBest}` : '');
    $('rs-streak').textContent = '';
    $('rs-share-preview').textContent = survivalShareText(result);
    $('rs-again').textContent = 'Play again';
    $('rs-alt').hidden = true;
    $('rs-next-daily').textContent = '';
    if (fresh && isBest) { confetti(); sound.win(); } else if (fresh) sound.over();
  }
  showChallenge(result.history);
  const list = $('rs-log-final');
  list.replaceChildren();
  // Newest round on top.
  [...result.history].reverse().forEach((h) => addLog(h, list, false));
}

function stop(keepDailyClock = false) {
  clearInterval(timer);
  clearTimeout(pending);
  pending = null;
  if (!keepDailyClock) clock?.stop();
}

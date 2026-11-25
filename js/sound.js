// Little sound effects, made on the fly with the Web Audio API (no sound files needed).
import { load, save } from './storage.js';

let ctx = null;
let muted = load('muted', false);

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
  }
  // Browsers pause audio in background tabs, after locking the phone ('suspended' / 'interrupted' on Safari).
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

// Wake the audio up on every tap or key press and when the tab comes back – browsers only allow
// starting sound right after the player did something.
function wake() { if (!muted) audio(); }
for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });

/** For checking in the browser console. */
export function audioState() { return ctx?.state ?? 'not started'; }

/**
 * One note: frequency (Hz), start offset and length (seconds), optional slide to another frequency.
 * Only plays right away: if the audio first has to wake up and that takes long, the note is dropped
 * instead of coming late (late sounds feel random).
 */
function note(freq, opts = {}) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  if (a.state === 'running') return schedule(a, freq, opts);
  const asked = performance.now();
  a.resume().then(() => { if (performance.now() - asked < 250) schedule(a, freq, opts); }).catch(() => {});
}

function schedule(a, freq, { at = 0, dur = 0.12, type = 'sine', vol = 0.12, to = null }) {
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  /** A rule turns green while typing – higher for every fulfilled rule. */
  check(count) { note([0, 660, 784, 988][Math.min(count, 3)], { dur: 0.07, vol: 0.06, type: 'triangle' }); },
  /** A new rule lands on the stack. */
  newRule() { note(240, { dur: 0.12, vol: 0.08, to: 480 }); note(720, { at: 0.08, dur: 0.08, vol: 0.05, type: 'triangle' }); },
  /** Correct word. */
  ok(rare) {
    [523, 659, 784].forEach((f, i) => note(f, { at: i * 0.07, dur: 0.16, vol: 0.1, type: 'triangle' }));
    if (rare) [1319, 1568, 2093].forEach((f, i) => note(f, { at: 0.24 + i * 0.05, dur: 0.12, vol: 0.05 }));
  },
  /** Word not accepted. */
  bad() { note(196, { dur: 0.1, vol: 0.07, type: 'square' }); note(156, { at: 0.1, dur: 0.14, vol: 0.07, type: 'square' }); },
  /** Time is up or skipped: a heart is lost. */
  lose() { note(440, { dur: 0.35, vol: 0.09, type: 'triangle', to: 196 }); },
  /** The last seconds of a round. */
  tick() { note(1046, { dur: 0.04, vol: 0.05, type: 'square' }); },
  /** Daily solved or new highscore. */
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => note(f, { at: i * 0.1, dur: i === 5 ? 0.5 : 0.14, vol: 0.1, type: 'triangle' })); },
  /** Game over. */
  over() { [392, 330, 262].forEach((f, i) => note(f, { at: i * 0.16, dur: 0.22, vol: 0.09, type: 'triangle' })); },
};

export function isMuted() { return muted; }

export function setMuted(value) {
  muted = value;
  save('muted', value);
}

// localStorage helpers that never throw (private mode, blocked storage, …).
const PREFIX = 'cl.';

export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* ignore */ }
}

const prevDay = (dateStr) => new Date(Date.parse(dateStr) - 86400000).toISOString().slice(0, 10);

/** Streak that is still alive today (played today or yesterday). */
export function currentStreak(today) {
  const s = load('streak', { count: 0, last: null });
  return s.last === today || s.last === prevDay(today) ? s.count : 0;
}

export function recordDailyPlayed(today) {
  const s = load('streak', { count: 0, last: null, best: 0 });
  if (s.last === today) return s.count;
  s.count = s.last === prevDay(today) ? s.count + 1 : 1;
  s.last = today;
  s.best = Math.max(s.best ?? 0, s.count);
  save('streak', s);
  return s.count;
}

// ---------- statistics ----------
const EMPTY_STATS = () => ({
  words: 0,
  categories: {}, // id -> { asked, solved }
  daily: { played: 0, perfect: 0, totalScore: 0, best: 0 },
  practice: { played: 0 },
});

export function loadStats() {
  const s = load('stats', null) ?? EMPTY_STATS();
  return { ...EMPTY_STATS(), ...s };
}

/** slots: [{ category, status }] of every letter that was shown to the player. */
export function recordSlots(stats, slots) {
  for (const s of slots) {
    const c = (stats.categories[s.category] ??= { asked: 0, solved: 0 });
    c.asked++;
    if (s.status === 'solved') { c.solved++; stats.words++; }
  }
}

export function recordRound(mode, result) {
  const stats = loadStats();
  recordSlots(stats, result.slots);
  if (mode === 'daily') {
    const d = stats.daily;
    d.played++;
    if (result.slots.every((s) => s.status === 'solved')) d.perfect++;
    d.totalScore += result.score;
    d.best = Math.max(d.best, result.score);
  } else if (mode === 'practice') {
    stats.practice.played++;
  }
  save('stats', stats);
}

export function recordSurvival(rounds) {
  const stats = loadStats();
  for (const slots of rounds) recordSlots(stats, slots);
  save('stats', stats);
}

export function resetAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

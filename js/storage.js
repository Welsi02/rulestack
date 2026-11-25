// localStorage helpers that never throw (private mode, blocked storage, …).
const PREFIX = 'rs.';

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

export function remove(key) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

export function resetAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

const prevDay = (dateStr) => new Date(Date.parse(dateStr) - 86400000).toISOString().slice(0, 10);

/** Streak that is still alive today (daily played today or yesterday). */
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
export function loadStats() {
  return {
    daily: { played: 0, won: 0, totalScore: 0, best: 0, ...load('stats.daily', {}) },
    survival: { games: 0, words: 0, bestRound: 0, best: 0, ...load('stats.survival', {}) },
  };
}

export function recordDaily(result) {
  const d = loadStats().daily;
  d.played++;
  if (result.won) d.won++;
  d.totalScore += result.score;
  d.best = Math.max(d.best, result.score);
  save('stats.daily', d);
}

/** Returns true for a new highscore. */
export function recordSurvival(result) {
  const s = loadStats().survival;
  const isBest = result.score > 0 && result.score > s.best;
  s.games++;
  s.words += result.words;
  s.bestRound = Math.max(s.bestRound, result.round);
  s.best = Math.max(s.best, result.score);
  save('stats.survival', s);
  return isBest;
}

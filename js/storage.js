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

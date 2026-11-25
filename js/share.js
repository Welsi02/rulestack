import { CONFIG } from './config.js';

export function shareText(result, streak, cfg = CONFIG) {
  const grid = result.slots.map((s) => `${s.letter}${s.status === 'solved' ? '🟩' : '⬛'}`).join(' ');
  const parts = [`${result.flag} ${grid}`, `${result.score} pts`];
  if (streak > 0) parts.push(`🔥${streak}`);
  return `${cfg.gameName} #${result.number}\n${parts.join(' · ')}`;
}

export function survivalShareText(result, cfg = CONFIG) {
  const flags = result.countries.map((c) => (c.all ? c.flag : '⬜')).join('');
  return `${cfg.gameName} · Survival\n⏱️ ${result.score} pts · ${result.completed} ${result.completed === 1 ? 'country' : 'countries'} · ${result.words} ${result.words === 1 ? 'word' : 'words'}\n${flags}`;
}

/** Native share sheet on phones, clipboard elsewhere. Returns 'shared' | 'copied' | 'failed'. */
export async function shareResult(text) {
  const url = location.origin + location.pathname;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text: `${text}\n${url}` }); return 'shared'; } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); return 'copied'; } catch { return 'failed'; }
}

import { CONFIG } from './config.js';

const KIND_EMOJI = { meaning: '🟪', letters: '🟦', length: '🟧' };

/**
 * The round to share as a challenge: the toughest one you solved (fewest well-known words fit),
 * or – if you solved none – the toughest one you missed. Only rounds that make sense on their own.
 */
export function toughestRound(history) {
  const pool = history.filter((h) => h.rules?.length && h.portable !== false);
  const solved = pool.filter((h) => h.ok);
  const list = solved.length ? solved : pool;
  if (!list.length) return null;
  const size = (h) => h.known ?? h.possible ?? Infinity;
  return list.reduce((a, b) => (size(b) < size(a) ? b : a));
}

function challengeLines(history) {
  const t = toughestRound(history);
  if (!t) return [];
  return [
    t.ok ? 'My toughest round – can you find a word?' : 'This one got me – can you find a word?',
    ...t.rules.map((r, i) => `${KIND_EMOJI[t.kinds?.[i]] ?? '▪️'} ${r}`),
  ];
}

export function dailyShareText(result, streak, cfg = CONFIG) {
  const grid = result.rounds.map((ok) => (ok ? '🟩' : '🟥')).join('');
  return [
    `${cfg.gameName} #${result.number} ${result.won ? '✅' : '❌'} · ${result.score} pts`,
    `${grid}${streak > 0 ? ` 🔥${streak}` : ''}`,
    '',
    ...challengeLines(result.history ?? []),
  ].join('\n').trim();
}

export function survivalShareText(result, cfg = CONFIG) {
  return [
    `${cfg.gameName} · Survival – round ${result.round} · ${result.score} pts`,
    '',
    ...challengeLines(result.history ?? []),
  ].join('\n').trim();
}

function copyFallback(text) {
  // Works where the Clipboard API is unavailable (e.g. plain http on a phone in the local network).
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

/** Native share sheet on phones, clipboard elsewhere. Returns 'shared' | 'copied' | 'cancelled' | 'failed'. */
export async function shareResult(text) {
  const url = location.origin + location.pathname.replace(/index\.html$/, '');
  const full = `${text}\n${url}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text: full });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(full);
    return 'copied';
  } catch {
    return copyFallback(full) ? 'copied' : 'failed';
  }
}

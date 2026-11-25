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

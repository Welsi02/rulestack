import { CONFIG } from './config.js';

export function dailyShareText(result, streak, cfg = CONFIG) {
  const grid = result.rounds.map((ok) => (ok ? '🟩' : '🟥')).join('');
  const parts = [`${grid}`, `${result.score} pts`];
  if (streak > 0) parts.push(`🔥${streak}`);
  return `${cfg.gameName} #${result.number} ${result.won ? '✅' : '❌'}\n${parts.join(' · ')}`;
}

export function survivalShareText(result, cfg = CONFIG) {
  return `${cfg.gameName} · Survival\n🧩 Round ${result.round} · ${result.words} ${result.words === 1 ? 'word' : 'words'} · ${result.score} pts`;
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

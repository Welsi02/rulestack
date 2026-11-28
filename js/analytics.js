// Anonymous counting with GoatCounter (https://www.goatcounter.com): no cookies, no personal data.
// Only totals are visible ("12× daily solved"), never single players. Sends a tiny request directly –
// no third-party script is loaded. Counts only on the published site, never while testing locally.
import { CONFIG } from './config.js';

const { goatcounter: code, statsHost } = CONFIG;
const enabled = !!code && location.hostname === statsHost && !new URLSearchParams(location.search).has('debug');

function send(params) {
  if (!enabled) return;
  try {
    const query = new URLSearchParams({ ...params, rnd: Math.random().toString(36).slice(2) });
    const url = `https://${code}.goatcounter.com/count?${query}`;
    if (!navigator.sendBeacon?.(url)) new Image().src = url;
  } catch { /* counting must never break the game */ }
}

/** One page visit (with where the visitor came from, e.g. reddit.com). */
export function trackVisit() {
  send({ p: location.pathname, t: document.title, r: document.referrer, s: [screen.width, screen.height, devicePixelRatio].join(',') });
}

/** A game event like "daily/solved" – shows up as a counter in GoatCounter. */
export function trackEvent(name) {
  send({ p: name, t: name, e: 'true' });
}

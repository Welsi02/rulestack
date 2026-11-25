// Slot-machine style reel that spins through countries (flag + name) and stops on the target.
import { shuffle } from './rng.js';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function item(country) {
  const li = document.createElement('li');
  li.className = 'reel-item';
  const flag = document.createElement('span');
  flag.className = 'reel-flag';
  flag.textContent = country.flag ?? '🏳️';
  const name = document.createElement('span');
  name.className = 'reel-name';
  name.textContent = country.name;
  li.append(flag, name);
  return li;
}

function strip(host) {
  host.classList.add('reel');
  let ul = host.querySelector('.reel-strip');
  if (!ul) {
    ul = document.createElement('ul');
    ul.className = 'reel-strip';
    host.replaceChildren(ul);
  }
  ul.getAnimations().forEach((a) => a.cancel());
  ul.style.transform = '';
  return ul;
}

/** Shows three random countries, without revealing anything. */
export function idleReel(host, countries) {
  const ul = strip(host);
  ul.replaceChildren(...shuffle(countries, Math.random).slice(0, 3).map(item));
  host.classList.remove('landed');
}

/**
 * Spins through `count` random countries and stops with `target` in the middle row.
 * Resolves when the reel has stopped.
 */
export async function spinReel(host, countries, target, { duration = 3200, count = 80 } = {}) {
  const ul = strip(host);
  host.classList.remove('landed');
  const others = countries.filter((c) => c !== target);
  let pool = [];
  while (pool.length < count + 1) pool = pool.concat(shuffle(others, Math.random));
  // Row 0 is the top row of the window; the target ends up in the middle row.
  const items = [...pool.slice(0, count), target, pool[count]];
  ul.replaceChildren(...items.map(item));
  const h = ul.firstElementChild.getBoundingClientRect().height;
  const end = -(count - 1) * h;
  const time = reducedMotion() ? 300 : duration;
  const anim = ul.animate(
    [
      { transform: 'translateY(0)', filter: 'blur(0)' },
      { filter: 'blur(1.6px)', offset: 0.12 },
      { filter: 'blur(1px)', offset: 0.55 },
      { transform: `translateY(${end}px)`, filter: 'blur(0)' },
    ],
    // Fast start, long slow-down, tiny overshoot at the end like a real reel.
    { duration: time, easing: 'cubic-bezier(.12,.72,.18,1.015)', fill: 'forwards' },
  );
  try { await anim.finished; } catch { /* cancelled */ }
  ul.style.transform = `translateY(${end}px)`;
  anim.cancel();
  ul.children[count]?.classList.add('hit');
  host.classList.add('landed');
  try { navigator.vibrate?.(25); } catch { /* not supported */ }
}

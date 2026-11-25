// Database viewer: counts and full answer lists for every category.
import { ALL_CATEGORIES, CATEGORIES } from './categories.js';
import { CONFIG } from './config.js';
import { normalize } from './normalize.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PAGE = 300;
const fmt = (n) => n.toLocaleString('en-US');

const data = {};
const state = { cat: 'country', letter: 'A', query: '', shown: PAGE };
const isOn = (id) => CATEGORIES.some((c) => c.id === id);

const cats = await Promise.all(ALL_CATEGORIES.map((c) => fetch(`data/categories/${c.id}.json`).then((r) => r.json()).catch(() => null)));
cats.forEach((json, i) => { if (json) data[ALL_CATEGORIES[i].id] = json.byLetter; });
const count = (id, L) => data[id]?.[L]?.length ?? 0;
const total = (id) => LETTERS.reduce((s, L) => s + count(id, L), 0);

function renderCards() {
  const box = $('cards');
  box.replaceChildren();
  for (const c of ALL_CATEGORIES) {
    if (!data[c.id]) continue;
    const b = el('button', `cat-card${state.cat === c.id ? ' active' : ''}`);
    b.append(el('span', null, `${c.icon} ${c.label}`), el('b', null, fmt(total(c.id))));
    if (!isOn(c.id)) b.append(el('span', 'off', 'switched off'));
    b.addEventListener('click', () => select(c.id, state.letter));
    box.append(b);
  }
}

function renderHeat() {
  $('heat-info').textContent = `Red = fewer than ${CONFIG.minAnswers} answers: this letter never gets the category. Click a number to see the answers.`;
  const t = $('heat');
  t.replaceChildren();
  const head = el('tr');
  head.append(el('th', null, 'Category'), ...LETTERS.map((L) => el('th', null, L)), el('th', null, 'Total'));
  t.append(head);
  for (const c of ALL_CATEGORIES) {
    if (!data[c.id]) continue;
    const tr = el('tr', isOn(c.id) ? '' : 'off');
    tr.append(el('td', null, c.label + (isOn(c.id) ? '' : ' (off)')));
    for (const L of LETTERS) {
      const n = count(c.id, L);
      const td = el('td', `num${n < CONFIG.minAnswers ? ' low' : ''}`, fmt(n));
      td.title = `${c.label} – ${L}: ${n}`;
      td.addEventListener('click', () => { select(c.id, L); $('list-title').scrollIntoView({ behavior: 'smooth' }); });
      tr.append(td);
    }
    tr.append(el('td', null, fmt(total(c.id))));
    t.append(tr);
  }
}

function renderLetters() {
  const box = $('letters');
  box.replaceChildren();
  for (const L of LETTERS) {
    const n = count(state.cat, L);
    const b = el('button', `${state.letter === L ? 'active' : ''}${n < CONFIG.minAnswers ? ' low' : ''}`);
    b.append(document.createTextNode(L), el('small', null, fmt(n)));
    b.addEventListener('click', () => select(state.cat, L));
    box.append(b);
  }
}

function renderList() {
  const label = ALL_CATEGORIES.find((c) => c.id === state.cat).label;
  const q = normalize(state.query);
  // Searching looks through all letters of the category; otherwise show the chosen letter.
  let items = q
    ? LETTERS.flatMap((L) => (data[state.cat][L] ?? []).map((e, i) => ({ e, rank: `${L}${i + 1}` })))
      .filter(({ e }) => [e.name, ...(e.alt ?? [])].some((f) => normalize(f).includes(q)))
    : (data[state.cat][state.letter] ?? []).map((e, i) => ({ e, rank: i + 1 }));
  $('list-title').textContent = q ? `${label} – search “${state.query}”` : `${label} – ${state.letter}`;
  $('list-count').textContent = `${fmt(items.length)} answers`;
  const ul = $('entries');
  ul.replaceChildren();
  for (const { e, rank } of items.slice(0, state.shown)) {
    const li = el('li');
    li.append(el('span', 'rank', rank), document.createTextNode(e.name));
    if (e.alt?.length) li.append(el('span', 'alt', `also: ${e.alt.join(', ')}`));
    ul.append(li);
  }
  $('more').hidden = items.length <= state.shown;
  $('more').textContent = `Show more (${fmt(items.length - state.shown)} left)`;
}

function select(cat, letter) {
  Object.assign(state, { cat, letter, shown: PAGE });
  renderCards();
  renderLetters();
  renderList();
}

$('search').addEventListener('input', (e) => { state.query = e.target.value; state.shown = PAGE; renderList(); });
$('more').addEventListener('click', () => { state.shown += PAGE * 3; renderList(); });

renderHeat();
select(state.cat, state.letter);

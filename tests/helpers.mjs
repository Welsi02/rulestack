import { readFileSync } from 'node:fs';
import { buildUniverse, SEMANTIC } from '../js/rules.js';
import { CONFIG } from '../js/config.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));

let cached;
/** The real game universe built from data/ – the same as the browser loads. */
export function realUniverse() {
  if (!cached) {
    const categories = Object.fromEntries(Object.keys(SEMANTIC).map((id) => [id, read(`categories/${id}.json`)]));
    cached = buildUniverse(read('words.json'), { categories }, CONFIG.ruleStack);
  }
  return cached;
}

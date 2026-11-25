// All categories the data scripts know about. Which ones the game uses is set in js/config.js
// (disabledCategories) – the data for disabled ones is still built, so they can be switched back on.
import { CONFIG } from './config.js';

export const ALL_CATEGORIES = [
  { id: 'country', label: 'Country', icon: '🌍' },
  { id: 'capital', label: 'Capital', icon: '🏛️' },
  { id: 'city', label: 'City', icon: '🏙️' },
  { id: 'river', label: 'River', icon: '🌊' },
  { id: 'animal', label: 'Animal', icon: '🐾' },
  { id: 'fruit-vegetable', label: 'Fruit / Vegetable', icon: '🍎' },
  { id: 'element', label: 'Chemical Element', icon: '⚗️' },
  { id: 'dog-breed', label: 'Dog Breed', icon: '🐕' },
  { id: 'first-name', label: 'First Name', icon: '👤' },
  { id: 'job', label: 'Job', icon: '💼' },
];

/** Categories used in the game. */
export const CATEGORIES = ALL_CATEGORIES.filter((c) => !CONFIG.disabledCategories?.includes(c.id));

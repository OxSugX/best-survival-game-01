// Tidehollow — crafting. Six recipes; each spends one resource to save another.
import { CONFIG } from './config.js';
import { keyPressed } from './input.js';
import { sfx } from './audio.js';

export const RECIPE_ORDER = ['campfire', 'spear', 'shelter', 'torch', 'bandage', 'cookedFish'];

function canAfford(inv, recipe) {
  for (const [item, cost] of Object.entries(recipe)) {
    if (item === 'label' || item === 'key' || item === 'needsFire') continue;
    if ((inv[item] || 0) < cost) return false;
  }
  return true;
}

function pay(inv, recipe) {
  for (const [item, cost] of Object.entries(recipe)) {
    if (item === 'label' || item === 'key' || item === 'needsFire') continue;
    inv[item] -= cost;
  }
}

function nearFire(state) {
  const p = state.player;
  return state.world.campfires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 130);
}

export function craft(state, name) {
  const recipe = CONFIG.recipes[name];
  const p = state.player;
  if (!recipe) return false;
  if (name === 'spear' && p.spear) return false;
  if (name === 'torch' && p.torchLit) return false;
  if (recipe.needsFire && !nearFire(state)) {
    state.floats.push({ x: p.x, y: p.y - 30, text: 'Need a campfire!', t: 0, life: 1.1 });
    sfx('deny');
    return false;
  }
  if (!canAfford(p.inv, recipe)) {
    state.floats.push({ x: p.x, y: p.y - 30, text: 'Not enough materials', t: 0, life: 1.1 });
    sfx('deny');
    return false;
  }
  pay(p.inv, recipe);
  const w = state.world;
  if (name === 'campfire') {
    w.campfires.push({ x: p.x + 40 * p.dir, y: p.y + 26, lit: true, flicker: 0 });
    state.stats.crafted += 1;
  } else if (name === 'spear') {
    p.spear = true;
    state.stats.crafted += 1;
  } else if (name === 'shelter') {
    w.shelters.push({ x: p.x + 46 * p.dir, y: p.y + 20 });
    state.stats.crafted += 1;
  } else if (name === 'torch') {
    p.torchLit = true;
    p.inv.torch += 1;
    state.stats.crafted += 1;
  } else if (name === 'bandage') {
    p.inv.bandage += 1;
    state.stats.crafted += 1;
  } else if (name === 'cookedFish') {
    p.inv.cookedFish += 1;
    state.stats.crafted += 1;
  }
  state.floats.push({ x: p.x, y: p.y - 34, text: `Crafted ${recipe.label}`, t: 0, life: 1.2 });
  sfx('craft');
  return true;
}

export function updateCrafting(state) {
  for (const name of RECIPE_ORDER) {
    const recipe = CONFIG.recipes[name];
    if (keyPressed(`Digit${recipe.key}`)) craft(state, name);
  }
}

// Short one-line recipe list for the HUD.
export function recipeLine(name) {
  const r = CONFIG.recipes[name];
  const costs = Object.entries(r)
    .filter(([k]) => !['label', 'key', 'needsFire'].includes(k))
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
  return `[${r.key}] ${r.label} — ${costs}${r.needsFire ? ' (needs fire)' : ''}`;
}

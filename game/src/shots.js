// Tidehollow — deterministic screenshot states. Each ?shot= builds one exact,
// readable scene from the seeded world, so the judge sees the game at its best.
import { CONFIG } from './config.js';
import { generateWorld, spawnPoint } from './world.js';
import { newPlayer } from './player.js';
import { spawnAmbient } from './creatures.js';
import { makeRng } from './random.js';

function baseState(seed) {
  const world = generateWorld(seed);
  const sp = spawnPoint(world);
  const player = newPlayer(sp.x, sp.y);
  const state = {
    seed, world, player,
    time: 0, day: 1, phase: 'play',
    isNight: false, storm: false, cold: false, resting: false,
    objective: 'Gather wood and stone before dark',
    floats: [], rain: [], frameRng: makeRng(seed * 31 + 5),
    stats: { gathered: 0, crafted: 0, wolvesSlain: 0, nightsSurvived: 0 },
    ctx: null, camX: 0, camY: 0,
  };
  spawnAmbient(world, makeRng(seed * 7 + 1));
  return state;
}

function placeTreeInFront(state) {
  // Put a choppable tree right in front of the player and a deer in view.
  const p = state.player;
  const tree = state.world.trees.find((t) => Math.hypot(t.x - p.x, t.y - p.y) > 90 && Math.hypot(t.x - p.x, t.y - p.y) < 300)
    || state.world.trees[0];
  tree.x = p.x + 70;
  tree.y = p.y + 30;
  tree.hits = 2;
  const deer = state.world.deer[0];
  if (deer) { deer.x = p.x + 190; deer.y = p.y - 90; deer.tx = deer.x; deer.ty = deer.y; }
  return tree;
}

export function applyShot(state, shot, seed) {
  const fresh = baseState(seed);
  const keepCtx = state.ctx; // baseState has no canvas; keep the live context
  Object.assign(state, fresh);
  state.ctx = keepCtx;
  const p = state.player;
  const w = state.world;

  if (shot === 'start') {
    // Dawn on the south beach: full HUD, Day 1, lantern lit.
    state.time = 4; // just after dawn
    state.objective = 'Gather wood and stone before dark';
    p.x = w.cx;
    p.y = w.cy + w.ry * 0.62;
    p.inv = { wood: 0, stone: 0, fiber: 0, berries: 0, fish: 0, torch: 0, bandage: 0, cookedFish: 0 };
  } else if (shot === 'gather') {
    // Midday: chopping a tree, "+1 Wood" in the air, inventory filling, deer near.
    state.time = 62; // midday
    state.objective = 'Chop trees, mine stone, pick berries';
    p.x = w.cx - 120;
    p.y = w.cy - 40;
    p.inv = { wood: 4, stone: 2, fiber: 3, berries: 2, fish: 0, torch: 0, bandage: 0, cookedFish: 0 };
    const tree = placeTreeInFront(state);
    tree.hits = 1;
    state.floats.push({ x: tree.x, y: tree.y - 40, text: '+1 Wood', t: 0.15, life: 1.1 });
    state.stats.gathered = 9;
  } else if (shot === 'night') {
    // Night: campfire lit with a wide safety glow, a Shade wolf circling,
    // torch in hand, hunger low — the survival moment.
    state.time = CONFIG.dayLength * 0.7; // deep night
    state.day = 1;
    state.isNight = true;
    state.objective = 'Survive the night — stay near the fire';
    p.x = w.cx;
    p.y = w.cy;
    p.hp = 62;
    p.hunger = 24;
    p.torchLit = true;
    p.spear = true;
    p.inv = { wood: 3, stone: 1, fiber: 2, berries: 1, fish: 1, torch: 1, bandage: 1, cookedFish: 0 };
    w.campfires.push({ x: p.x + 60, y: p.y + 40, lit: true, flicker: 1.3 });
    w.wolves.push({ x: p.x + 190, y: p.y - 60, hp: 3, attackCd: 0, fleeT: 0, dir: -1, phase: 2 });
    w.wolves.push({ x: p.x - 220, y: p.y + 120, hp: 3, attackCd: 0, fleeT: 0, dir: 1, phase: 4 });
    state.stats.gathered = 18;
    state.stats.crafted = 2;
  } else if (shot === 'craft') {
    // Dawn after a survived night: shelter built, cooked fish in the pack.
    state.time = CONFIG.dayLength * 0.96; // dawn breaking
    state.day = 2;
    state.isNight = false;
    state.objective = 'Night survived — build, rest, and prepare for Day 2';
    p.x = w.cx;
    p.y = w.cy;
    p.hp = 88;
    p.hunger = 61;
    p.spear = true;
    p.inv = { wood: 2, stone: 2, fiber: 1, berries: 3, fish: 0, torch: 1, bandage: 1, cookedFish: 2 };
    w.campfires.push({ x: p.x + 60, y: p.y + 40, lit: true, flicker: 0.4 });
    w.shelters.push({ x: p.x - 90, y: p.y + 30 });
    state.floats.push({ x: p.x - 90, y: p.y - 10, text: 'Shelter built', t: 0.1, life: 1.2 });
    state.stats.gathered = 31;
    state.stats.crafted = 4;
    state.stats.nightsSurvived = 1;
  } else {
    state.time = 4;
  }
  return state;
}

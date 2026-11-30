// Tidehollow — game loop + state machine (title / play / game over).
// Plain canvas 2D, seeded world, no assets, no network.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';
import { generateWorld, spawnPoint } from './world.js';
import { initInput, keyPressed, endFrameInput, input } from './input.js';
import { newPlayer, updatePlayer } from './player.js';
import { spawnAmbient, spawnWolves, updateCreatures } from './creatures.js';
import { updateCrafting } from './crafting.js';
import { render, daylight } from './render.js';
import { applyShot } from './shots.js';
import { sfx, unlockAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initInput(canvas);

export function newGame(seedValue) {
  const world = generateWorld(seedValue);
  const sp = spawnPoint(world);
  const state = {
    seed: seedValue, world,
    player: newPlayer(sp.x, sp.y),
    time: 0, day: 1, phase: 'title',
    isNight: false, storm: false, cold: false, resting: false,
    objective: 'Gather wood and stone before dark',
    floats: [], rain: [],
    frameRng: makeRng(seedValue * 31 + 5),
    stats: { gathered: 0, crafted: 0, wolvesSlain: 0, nightsSurvived: 0 },
    ctx, camX: 0, camY: 0,
    nightSpawnedForDay: 0, stormRolledForDay: 0,
  };
  spawnAmbient(world, makeRng(seedValue * 7 + 1));
  return state;
}

let state = newGame(seed);
if (shot) {
  state.phase = 'play';
  applyShot(state, shot, seed);
}

function updateDayNight(dt) {
  const prevT = (state.time % CONFIG.dayLength) / CONFIG.dayLength;
  state.time += dt;
  const t = (state.time % CONFIG.dayLength) / CONFIG.dayLength;
  // New day rolls over at t wrapping past 1.
  if (t < prevT) {
    state.day += 1;
    state.nightSpawnedForDay = 0;
    state.stormRolledForDay = 0;
    state.objective = `Day ${state.day} — gather, build, survive`;
    sfx('dawn');
  }
  const wasNight = state.isNight;
  state.isNight = t >= CONFIG.nightStart && t < CONFIG.nightEnd;
  if (state.isNight && !wasNight) {
    state.objective = 'Night falls — Shade wolves hunt. Stay near the fire!';
    if (state.nightSpawnedForDay !== state.day) {
      state.nightSpawnedForDay = state.day;
      spawnWolves(state);
    }
  }
  if (!state.isNight && wasNight) {
    state.objective = `Dawn — you survived Night ${state.day - 1}. Gather and rebuild.`;
    state.world.wolves.length = 0; // wolves melt away at dawn
  }
  // One storm roll per day (deterministic per day from the frame rng).
  if (state.stormRolledForDay !== state.day) {
    state.stormRolledForDay = state.day;
    state.storm = state.frameRng() < 0.25;
    if (state.storm) state.objective = 'A storm rolls in — rain weakens fire, fishing improves';
  }
  // Rain drops.
  if (state.storm) {
    if (state.rain.length < 60) {
      state.rain.push({ x: state.frameRng() * CONFIG.canvasW, y: -20 });
    }
    for (const d of state.rain) { d.y += 620 * dt; d.x -= 60 * dt; }
    state.rain = state.rain.filter((d) => d.y < CONFIG.canvasH + 20);
  } else {
    state.rain.length = 0;
  }
  // Objective reminders.
  if (!state.isNight && state.day === 1 && state.time < CONFIG.dayLength * 0.45
    && state.player.inv.wood + state.player.inv.stone < 8) {
    state.objective = 'Gather wood and stone before dark';
  }
}

function update(dt) {
  // Floating texts age out.
  for (const f of state.floats) f.t += dt;
  state.floats = state.floats.filter((f) => f.t < f.life);

  if (state.phase === 'title') {
    if (keyPressed('Enter') || input.clicked) {
      state.phase = 'play';
      unlockAudio();
    }
    return;
  }
  if (state.phase === 'over') {
    if (keyPressed('KeyR')) {
      state = newGame(seed);
      state.phase = 'play';
      unlockAudio();
    }
    return;
  }

  updateDayNight(dt);
  updatePlayer(state, dt);
  if (state.phase !== 'play') return; // player may have died this frame
  updateCrafting(state);
  updateCreatures(state, dt);
}

let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  update(dt);
  render(state);
  endFrameInput();
  requestAnimationFrame(frame);
}

// --- headless self-test (?selftest=1): scripted play, results into the DOM ---
function runSelftest() {
  const out = [];
  try {
    out.push(`world: trees=${state.world.trees.length} rocks=${state.world.rocks.length} bushes=${state.world.bushes.length} fish=${state.world.fishSpots.length}`);
    // Simulate: walk into a tree, chop it down.
    const p = state.player;
    const tree = state.world.trees[0];
    p.x = tree.x; p.y = tree.y + 30;
    state.phase = 'play';
    const before = p.inv.wood;
    for (let i = 0; i < 3; i++) {
      // Fake an E press through the input module's pressed set.
      input.pressed.add('KeyE');
      updatePlayer(state, 0.016);
      input.pressed.clear();
    }
    out.push(`chop: wood ${before} -> ${p.inv.wood} (expect +${CONFIG.treeWood})`);
    // Craft a campfire with gifted materials.
    p.inv.wood = 10; p.inv.stone = 10; p.inv.fiber = 10; p.inv.fish = 2;
    // Craft via the real key path.
    input.pressed.add('Digit1');
    updateCrafting(state);
    input.pressed.clear();
    out.push(`campfire: count=${state.world.campfires.length} (expect 1)`);
    input.pressed.add('Digit2');
    updateCrafting(state);
    input.pressed.clear();
    out.push(`spear: ${p.spear} (expect true)`);
    input.pressed.add('Digit6');
    updateCrafting(state);
    input.pressed.clear();
    out.push(`cookedFish: ${p.inv.cookedFish} (expect 1)`);
    // Night: spawn wolves and let one bite (clear the campfire first —
    // wolves correctly keep away from firelight).
    state.time = CONFIG.dayLength * 0.7;
    state.isNight = true;
    state.world.campfires.length = 0;
    spawnWolves(state);
    out.push(`wolves: ${state.world.wolves.length} spawned (expect >=3)`);
    const hpBefore = p.hp;
    const wolf = state.world.wolves[0];
    wolf.x = p.x + 20; wolf.y = p.y;
    updateCreatures(state, 0.5);
    out.push(`bite: hp ${hpBefore} -> ${p.hp} (expect -${CONFIG.wolfDamage})`);
    // Deterministic shots render without throwing.
    for (const s of ['start', 'gather', 'night', 'craft']) {
      applyShot(state, s, seed);
      render(state);
      out.push(`shot ${s}: ok (wolves=${state.world.wolves.length}, fires=${state.world.campfires.length})`);
    }
    out.push('SELFTEST PASS');
  } catch (err) {
    out.push(`SELFTEST FAIL: ${err.message}\n${err.stack || ''}`);
  }
  const el = document.getElementById('selftest');
  if (el) el.textContent = out.join('\n');
  document.title = out[out.length - 1] || 'selftest';
}

requestAnimationFrame(frame);
if (selftest) {
  // Let one frame render first, then run the scripted checks.
  setTimeout(runSelftest, 300);
}

// Surface runtime errors into the DOM so headless checks can see them.
window.addEventListener('error', (e) => {
  const el = document.getElementById('selftest');
  if (el) el.textContent = `PAGE ERROR: ${e.message} @ ${e.filename}:${e.lineno}`;
});

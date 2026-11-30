// Tidehollow — the castaway: movement, dodge-roll, gathering, eating, resting.
import { CONFIG } from './config.js';
import { keyDown, keyPressed, input } from './input.js';
import { sfx } from './audio.js';

export function newPlayer(x, y) {
  return {
    x, y, dir: 1, moving: false, walkPhase: 0,
    hp: CONFIG.maxHp, hunger: CONFIG.maxHunger,
    rollT: 0, rollCd: 0, rollDx: 0, rollDy: 0,
    inv: { wood: 0, stone: 0, fiber: 0, berries: 0, fish: 0, torch: 0, bandage: 0, cookedFish: 0 },
    spear: false, torchLit: false,
    attackCd: 0, attackT: 0, hurtT: 0,
    fishCd: 0, gatherTarget: null,
  };
}

export function addItem(p, item, n, floats, x, y) {
  p.inv[item] = (p.inv[item] || 0) + n;
  const label = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berries: 'Berries', fish: 'Fish', torch: 'Torch', bandage: 'Bandage', cookedFish: 'Cooked Fish' }[item] || item;
  floats.push({ x, y: y - 24, text: `+${n} ${label}`, t: 0, life: 1.1 });
}

function nearest(list, x, y, maxD) {
  let best = null;
  let bestD = maxD;
  for (const e of list) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

export function updatePlayer(state, dt) {
  const p = state.player;
  const w = state.world;
  if (p.rollCd > 0) p.rollCd -= dt;
  if (p.attackCd > 0) p.attackCd -= dt;
  if (p.attackT > 0) p.attackT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.fishCd > 0) p.fishCd -= dt;

  // --- movement (WASD / arrows) ---
  let mx = 0;
  let my = 0;
  if (keyDown('KeyA', 'ArrowLeft')) mx -= 1;
  if (keyDown('KeyD', 'ArrowRight')) mx += 1;
  if (keyDown('KeyW', 'ArrowUp')) my -= 1;
  if (keyDown('KeyS', 'ArrowDown')) my += 1;
  const moving = mx !== 0 || my !== 0;
  p.moving = moving;

  if (p.rollT > 0) {
    // Dodge-roll: fast, brief, and invulnerable to wolf bites mid-roll.
    p.rollT -= dt;
    p.x += p.rollDx * CONFIG.dodgeSpeed * dt;
    p.y += p.rollDy * CONFIG.dodgeSpeed * dt;
    p.walkPhase += dt * 18;
  } else if (moving) {
    const len = Math.hypot(mx, my);
    p.x += (mx / len) * CONFIG.playerSpeed * dt;
    p.y += (my / len) * CONFIG.playerSpeed * dt;
    p.dir = mx !== 0 ? Math.sign(mx) : p.dir;
    p.walkPhase += dt * 11;
  }
  if (keyPressed('Space') && p.rollCd <= 0 && moving) {
    p.rollT = CONFIG.dodgeTime;
    p.rollCd = CONFIG.dodgeCooldown;
    const len = Math.hypot(mx, my) || 1;
    p.rollDx = mx / len;
    p.rollDy = my / len;
    sfx('roll');
  }
  const [cx, cy] = w.clampInside(p.x, p.y);
  p.x = cx;
  p.y = cy;

  // --- gather / interact (E or click on a nearby resource) ---
  p.gatherTarget = nearest([...w.trees, ...w.rocks, ...w.bushes], p.x, p.y, CONFIG.gatherRange)
    || nearest(w.fishSpots, p.x, p.y, CONFIG.gatherRange);
  if (keyPressed('KeyE') || (input.clicked && p.gatherTarget)) {
    gather(state, p.gatherTarget);
  }

  // --- attack with spear (F, or click when no resource is near) ---
  if ((keyPressed('KeyF') || (input.clicked && !p.gatherTarget)) && p.spear && p.attackCd <= 0) {
    p.attackCd = 0.45;
    p.attackT = 0.22;
    sfx('swing');
    for (const wolf of w.wolves) {
      if (Math.hypot(wolf.x - p.x, wolf.y - p.y) < 78) {
        wolf.hp -= 1;
        wolf.fleeT = 1.4;
        wolf.x += (wolf.x - p.x) * 0.35;
        wolf.y += (wolf.y - p.y) * 0.35;
        state.floats.push({ x: wolf.x, y: wolf.y - 20, text: 'Hit!', t: 0, life: 0.7 });
        sfx('hit');
        if (wolf.hp <= 0) {
          wolf.dead = true;
          state.stats.wolvesSlain += 1;
          state.floats.push({ x: wolf.x, y: wolf.y - 26, text: 'Wolf driven off', t: 0, life: 1.2 });
        }
      }
    }
  }

  // --- eat (Q): cooked fish first, then berries, then raw fish (risky) ---
  if (keyPressed('KeyQ')) eat(state);

  // --- use bandage (B) ---
  if (keyPressed('KeyB') && p.inv.bandage > 0 && p.hp < CONFIG.maxHp) {
    p.inv.bandage -= 1;
    p.hp = Math.min(CONFIG.maxHp, p.hp + CONFIG.bandageHeal);
    state.floats.push({ x: p.x, y: p.y - 30, text: `+${CONFIG.bandageHeal} HP`, t: 0, life: 1.1 });
    sfx('heal');
  }

  // --- survival drains ---
  const night = state.isNight;
  p.hunger -= CONFIG.hungerPerSec * (night ? CONFIG.hungerNightMult : 1) * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.hp -= CONFIG.starveDps * dt;
  }
  const nearFire = w.campfires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < CONFIG.fireWarmRadius);
  const nearShelter = w.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 90);
  if (night && !nearFire && !p.torchLit) {
    p.hp -= CONFIG.freezeDps * dt; // freezing: spend wood on fire/torch, or shelter up
    state.cold = true;
  } else {
    state.cold = false;
  }
  if (nearShelter && p.hp < CONFIG.maxHp) {
    p.hp = Math.min(CONFIG.maxHp, p.hp + CONFIG.shelterHeal * dt);
    state.resting = true;
  } else state.resting = false;

  if (p.hp <= 0) {
    p.hp = 0;
    state.phase = 'over';
    sfx('gameover');
  }
}

function gather(state, target) {
  const p = state.player;
  const w = state.world;
  if (!target) return;
  if (w.trees.includes(target)) {
    target.hits -= 1;
    sfx('chop');
    state.floats.push({ x: target.x, y: target.y - 34, text: 'Chop…', t: 0, life: 0.5 });
    if (target.hits <= 0) {
      w.trees.splice(w.trees.indexOf(target), 1);
      addItem(p, 'wood', CONFIG.treeWood, state.floats, target.x, target.y);
      state.stats.gathered += CONFIG.treeWood;
    }
  } else if (w.rocks.includes(target)) {
    target.hits -= 1;
    sfx('chop');
    if (target.hits <= 0) {
      w.rocks.splice(w.rocks.indexOf(target), 1);
      addItem(p, 'stone', CONFIG.rockStone, state.floats, target.x, target.y);
      state.stats.gathered += CONFIG.rockStone;
    }
  } else if (w.bushes.includes(target)) {
    if (target.berries > 0) {
      addItem(p, 'berries', target.berries, state.floats, target.x, target.y);
      addItem(p, 'fiber', CONFIG.bushFiber, state.floats, target.x, target.y + 8);
      target.berries = 0;
      state.stats.gathered += CONFIG.bushBerries;
      sfx('pickup');
    }
  } else if (w.fishSpots.includes(target)) {
    if (p.fishCd <= 0) {
      p.fishCd = CONFIG.fishCooldown;
      const n = state.storm ? 2 : 1; // storm boosts fishing
      addItem(p, 'fish', n, state.floats, target.x, target.y);
      state.stats.gathered += n;
      sfx('splash');
    }
  }
}

function eat(state) {
  const p = state.player;
  if (p.inv.cookedFish > 0) {
    p.inv.cookedFish -= 1;
    p.hunger = Math.min(CONFIG.maxHunger, p.hunger + CONFIG.eatValues.cookedFish);
    state.floats.push({ x: p.x, y: p.y - 30, text: `+${CONFIG.eatValues.cookedFish} Hunger`, t: 0, life: 1.1 });
    sfx('eat');
  } else if (p.inv.berries > 0) {
    p.inv.berries -= 1;
    p.hunger = Math.min(CONFIG.maxHunger, p.hunger + CONFIG.eatValues.berries);
    state.floats.push({ x: p.x, y: p.y - 30, text: `+${CONFIG.eatValues.berries} Hunger`, t: 0, life: 1.1 });
    sfx('eat');
  } else if (p.inv.fish > 0) {
    // Raw fish: some food, but a chance of sickness — cook it if you can.
    p.inv.fish -= 1;
    p.hunger = Math.min(CONFIG.maxHunger, p.hunger + CONFIG.eatValues.fish);
    if (Math.random() < 0.25) {
      p.hp = Math.max(1, p.hp - 6);
      state.floats.push({ x: p.x, y: p.y - 30, text: 'Sick! -6 HP', t: 0, life: 1.2 });
    } else {
      state.floats.push({ x: p.x, y: p.y - 30, text: `+${CONFIG.eatValues.fish} Hunger`, t: 0, life: 1.1 });
    }
    sfx('eat');
  }
}

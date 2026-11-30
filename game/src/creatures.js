// Tidehollow — creatures: Shade wolves (night hunters) and ambient deer/rabbits.
import { CONFIG } from './config.js';
import { makeRng, range } from './random.js';
import { sfx } from './audio.js';

export function spawnAmbient(world, rng) {
  for (let i = 0; i < 4; i++) {
    const [x, y] = world.clampInside(world.cx + range(rng, -500, 500), world.cy + range(rng, -400, 400));
    world.deer.push({ x, y, tx: x, ty: y, wait: range(rng, 1, 4), dir: 1 });
  }
  for (let i = 0; i < 6; i++) {
    const [x, y] = world.clampInside(world.cx + range(rng, -500, 500), world.cy + range(rng, -400, 400));
    world.rabbits.push({ x, y, tx: x, ty: y, wait: range(rng, 0.5, 2), dir: 1, hop: 0 });
  }
}

export function spawnWolves(state) {
  const w = state.world;
  const rng = makeRng(state.seed * 1000 + state.day);
  const count = Math.min(CONFIG.wolfNightSpawn + state.day - 1, 7);
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + range(rng, -0.4, 0.4);
    const [x, y] = w.clampInside(
      state.player.x + Math.cos(ang) * 620,
      state.player.y + Math.sin(ang) * 620,
    );
    w.wolves.push({ x, y, hp: CONFIG.wolfHp, attackCd: 0, fleeT: 0, dir: 1, phase: range(rng, 0, 6) });
  }
  state.stats.nightsSurvived = state.day;
  sfx('howl');
}

function wander(animal, world, dt, speed, rng) {
  animal.wait -= dt;
  const d = Math.hypot(animal.tx - animal.x, animal.ty - animal.y);
  if (d < 12) {
    if (animal.wait <= 0) {
      const [nx, ny] = world.clampInside(animal.x + range(rng, -260, 260), animal.y + range(rng, -200, 200));
      animal.tx = nx;
      animal.ty = ny;
      animal.wait = range(rng, 2, 6);
    }
    return;
  }
  const vx = (animal.tx - animal.x) / d;
  const vy = (animal.ty - animal.y) / d;
  animal.x += vx * speed * dt;
  animal.y += vy * speed * dt;
  animal.dir = vx !== 0 ? Math.sign(vx) : animal.dir;
}

export function updateCreatures(state, dt) {
  const w = state.world;
  const p = state.player;
  const rng = state.frameRng;

  for (const d of w.deer) wander(d, w, dt, 46, rng);
  for (const r of w.rabbits) {
    r.hop += dt;
    wander(r, w, dt, 95, rng);
  }
  // Ambient animals flee the player when approached.
  for (const a of [...w.deer, ...w.rabbits]) {
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < 90) {
      a.tx = a.x + (a.x - p.x) * 2.2;
      a.ty = a.y + (a.y - p.y) * 2.2;
      a.wait = 0;
    }
  }

  // Wolves: hunt the player, but keep away from campfire light.
  for (const wolf of w.wolves) {
    if (wolf.dead) continue;
    wolf.phase += dt * 6;
    if (wolf.attackCd > 0) wolf.attackCd -= dt;
    if (wolf.fleeT > 0) {
      wolf.fleeT -= dt;
      wolf.x += (wolf.x - p.x) * 0.9 * dt * 3;
      wolf.y += (wolf.y - p.y) * 0.9 * dt * 3;
      continue;
    }
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const d = Math.hypot(dx, dy) || 1;
    const fire = w.campfires.find((f) => Math.hypot(f.x - wolf.x, f.y - wolf.y) < CONFIG.wolfFireKeepAway);
    if (fire) {
      // Circle the firelight, never entering it.
      const fx = wolf.x - fire.x;
      const fy = wolf.y - fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      wolf.x += (-fy / fd) * CONFIG.wolfSpeed * 0.55 * dt;
      wolf.y += (fx / fd) * CONFIG.wolfSpeed * 0.55 * dt;
      if (fd < CONFIG.wolfFireKeepAway) {
        wolf.x += (fx / fd) * 40 * dt;
        wolf.y += (fy / fd) * 40 * dt;
      }
    } else if (d > 34) {
      wolf.x += (dx / d) * CONFIG.wolfSpeed * dt;
      wolf.y += (dy / d) * CONFIG.wolfSpeed * dt;
      wolf.dir = dx !== 0 ? Math.sign(dx) : wolf.dir;
    } else if (wolf.attackCd <= 0 && p.rollT <= 0) {
      // Bite.
      wolf.attackCd = CONFIG.wolfAttackCooldown;
      p.hp -= CONFIG.wolfDamage;
      p.hurtT = 0.5;
      state.floats.push({ x: p.x, y: p.y - 34, text: `-${CONFIG.wolfDamage} HP`, t: 0, life: 0.9 });
      sfx('bite');
      if (p.hp <= 0) {
        p.hp = 0;
        state.phase = 'over';
        sfx('gameover');
      }
    }
    const [cx, cy] = w.clampInside(wolf.x, wolf.y);
    wolf.x = cx;
    wolf.y = cy;
  }
  w.wolves = w.wolves.filter((wolf) => !wolf.dead);
}

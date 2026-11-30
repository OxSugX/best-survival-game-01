// Tidehollow — all canvas drawing: terrain, entities, day/night lighting,
// weather particles, and the HUD. One flat dusk palette, drawn procedurally.
import { CONFIG } from './config.js';
import { RECIPE_ORDER, recipeLine } from './crafting.js';
import { noise2 } from './random.js';

const PAL = {
  water: '#1d4e5f', waterDeep: '#143c4b',
  sand: '#d9c08a', grass: '#5f8f4e', grassDark: '#4c7a3e',
  forest: '#3f6b34', tree: '#2f5d2a', trunk: '#6b4a2f',
  rock: '#8d8d94', rockDark: '#6e6e75',
  berry: '#c94f6d', fish: '#7fb3c8',
  fire: '#ff9a3c', ember: '#ffc46b',
  wolf: '#241f33', wolfEye: '#ffd23e',
  deer: '#8a6b4a', rabbit: '#b8a894',
  player: '#3a2f4d', hood: '#2c2340', skin: '#e8c39a', lantern: '#ffd98a',
  hudBg: 'rgba(12, 16, 24, 0.72)', hudText: '#f2ead8', hudDim: '#b8ad94',
  hp: '#e5484d', hunger: '#f5a524',
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Daylight factor 0 (deep night) → 1 (full day) for a day fraction t.
export function daylight(t) {
  const { nightStart, nightEnd } = CONFIG;
  if (t < 0.45) return 1;
  if (t < nightStart) return 1 - ((t - 0.45) / (nightStart - 0.45)) * 0.55;
  if (t < nightEnd) return 0.45 - ((t - nightStart) / (nightEnd - nightStart)) * 0.25;
  return 0.2 + ((t - nightEnd) / (1 - nightEnd)) * 0.8;
}

export function render(state) {
  const ctx = state.ctx;
  const { canvasW, canvasH } = CONFIG;
  const p = state.player;
  const w = state.world;

  // Camera follows the player, clamped to the world.
  const camX = Math.max(0, Math.min(CONFIG.worldW - canvasW, p.x - canvasW / 2));
  const camY = Math.max(0, Math.min(CONFIG.worldH - canvasH, p.y - canvasH / 2));
  state.camX = camX;
  state.camY = camY;

  // --- water ---
  ctx.fillStyle = PAL.waterDeep;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = PAL.water;
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.translate(-camX, -camY);

  // --- island: sand ring, grass, forest patches ---
  ctx.beginPath();
  ctx.ellipse(w.cx, w.cy, w.rx, w.ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = PAL.sand;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w.cx, w.cy, w.rx - 46, w.ry - 40, 0, 0, Math.PI * 2);
  ctx.fillStyle = PAL.grass;
  ctx.fill();
  // Forest floor patches (deterministic noise).
  const tile = CONFIG.tile;
  for (let ty = 0; ty < CONFIG.worldH / tile; ty++) {
    for (let tx = 0; tx < CONFIG.worldW / tile; tx++) {
      const x = tx * tile;
      const y = ty * tile;
      if (w.depthAt(x + 16, y + 16) < 0.15) continue;
      const n = noise2(w.seed + 3, tx, ty);
      if (n > 0.66) {
        ctx.fillStyle = PAL.forest;
        ctx.fillRect(x, y, tile, tile);
      } else if (n > 0.58) {
        ctx.fillStyle = PAL.grassDark;
        ctx.fillRect(x, y, tile, tile);
      }
    }
  }
  // Shore foam.
  ctx.strokeStyle = 'rgba(240, 244, 230, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(w.cx, w.cy, w.rx - 8, w.ry - 8, 0, 0, Math.PI * 2);
  ctx.stroke();

  // --- fishing spots ---
  for (const f of w.fishSpots) {
    const bob = Math.sin(state.time * 2 + f.bob) * 3;
    ctx.fillStyle = 'rgba(127, 179, 200, 0.55)';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAL.fish;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(f.x, f.y + bob, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- shelters ---
  for (const s of w.shelters) drawShelter(ctx, s.x, s.y);

  // --- campfires (under entities, light applied later) ---
  for (const f of w.campfires) drawCampfire(ctx, f, state.time);

  // --- rocks / bushes / trees, sorted by y for depth ---
  const drawables = [];
  for (const r of w.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r) });
  for (const b of w.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b, state.time) });
  for (const t of w.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, state.time) });
  for (const d of w.deer) drawables.push({ y: d.y, fn: () => drawDeer(ctx, d) });
  for (const r of w.rabbits) drawables.push({ y: r.y, fn: () => drawRabbit(ctx, r, state.time) });
  for (const wolf of w.wolves) drawables.push({ y: wolf.y, fn: () => drawWolf(ctx, wolf, state.time) });
  drawables.push({ y: p.y, fn: () => drawPlayer(ctx, state) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // --- floating texts ---
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const f of state.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    ctx.fillStyle = '#fff6d8';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y - f.t * 34);
    ctx.fillText(f.text, f.x, f.y - f.t * 34);
  }
  ctx.globalAlpha = 1;

  // --- weather particles (rain / embers) in world space ---
  drawParticles(ctx, state, camX, camY);

  ctx.restore();

  // --- day/night lighting overlay (screen space) ---
  const t = (state.time % CONFIG.dayLength) / CONFIG.dayLength;
  const light = daylight(t);
  const nightAlpha = (1 - light) * 0.62;
  if (nightAlpha > 0.01) {
    ctx.fillStyle = `rgba(8, 10, 34, ${nightAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
    // Lantern / fire / torch glow cut out of the darkness.
    ctx.globalCompositeOperation = 'lighter';
    const glows = [];
    glows.push({ x: p.x - camX, y: p.y - camY, r: p.torchLit ? CONFIG.torchRadius : CONFIG.lanternRadius, a: 0.5 });
    for (const f of w.campfires) {
      const r = CONFIG.fireRadius * (state.storm ? 0.7 : 1) * (1 + Math.sin(state.time * 9 + f.flicker) * 0.06);
      glows.push({ x: f.x - camX, y: f.y - camY, r, a: 0.75 });
    }
    for (const g of glows) {
      const grad = ctx.createRadialGradient(g.x, g.y, 8, g.x, g.y, g.r);
      grad.addColorStop(0, `rgba(255, 190, 90, ${g.a})`);
      grad.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // --- storm rain streaks (screen space) ---
  if (state.storm) {
    ctx.strokeStyle = 'rgba(180, 200, 220, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of state.rain) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - 6, drop.y + 16);
    }
    ctx.stroke();
  }

  drawHud(state, t, light);
  if (state.phase === 'title') drawTitle(state);
  if (state.phase === 'over') drawGameOver(state);
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.8 + t.sway) * 2;
  ctx.fillStyle = PAL.trunk;
  ctx.fillRect(t.x - 3, t.y - 6, 6, 16);
  ctx.fillStyle = t.hits < t.maxHits ? '#3a6b33' : PAL.tree;
  ctx.beginPath();
  ctx.arc(t.x + sway, t.y - 18 * t.size, 17 * t.size, 0, Math.PI * 2);
  ctx.arc(t.x - 10 + sway, t.y - 8 * t.size, 11 * t.size, 0, Math.PI * 2);
  ctx.arc(t.x + 10 + sway, t.y - 8 * t.size, 11 * t.size, 0, Math.PI * 2);
  ctx.fill();
  if (t.hits < t.maxHits) {
    ctx.fillStyle = '#fff6d8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.hits}/${t.maxHits}`, t.x, t.y - 40 * t.size);
  }
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  ctx.fillStyle = PAL.rock;
  ctx.beginPath();
  ctx.moveTo(-14 * r.size, 6);
  ctx.lineTo(-8 * r.size, -10 * r.size);
  ctx.lineTo(8 * r.size, -12 * r.size);
  ctx.lineTo(15 * r.size, 4);
  ctx.lineTo(6 * r.size, 9);
  ctx.lineTo(-8 * r.size, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.rockDark;
  ctx.beginPath();
  ctx.moveTo(-8 * r.size, -10 * r.size);
  ctx.lineTo(8 * r.size, -12 * r.size);
  ctx.lineTo(6 * r.size, 2);
  ctx.lineTo(-6 * r.size, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (r.hits < r.maxHits) {
    ctx.fillStyle = '#fff6d8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.hits}/${r.maxHits}`, r.x, r.y - 20);
  }
}

function drawBush(ctx, b, time) {
  ctx.fillStyle = '#3d6b35';
  ctx.beginPath();
  ctx.arc(b.x - 8, b.y, 10 * b.size, 0, Math.PI * 2);
  ctx.arc(b.x + 8, b.y, 10 * b.size, 0, Math.PI * 2);
  ctx.arc(b.x, b.y - 7, 11 * b.size, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    for (let i = 0; i < b.berries + 2; i++) {
      const a = (i / (b.berries + 2)) * Math.PI * 2 + time * 0.2;
      ctx.fillStyle = PAL.berry;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 9, b.y - 4 + Math.sin(a) * 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCampfire(ctx, f, time) {
  ctx.fillStyle = '#5a4632';
  ctx.beginPath();
  ctx.arc(f.x, f.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a6a52';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y - 6);
  ctx.lineTo(f.x + 12, f.y + 6);
  ctx.moveTo(f.x + 12, f.y - 6);
  ctx.lineTo(f.x - 12, f.y + 6);
  ctx.stroke();
  const fl = 1 + Math.sin(time * 9 + f.flicker) * 0.15;
  ctx.fillStyle = PAL.fire;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 26 * fl);
  ctx.quadraticCurveTo(f.x + 10, f.y - 8, f.x, f.y + 2);
  ctx.quadraticCurveTo(f.x - 10, f.y - 8, f.x, f.y - 26 * fl);
  ctx.fill();
  ctx.fillStyle = PAL.ember;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 16 * fl);
  ctx.quadraticCurveTo(f.x + 5, f.y - 4, f.x, f.y + 2);
  ctx.quadraticCurveTo(f.x - 5, f.y - 4, f.x, f.y - 16 * fl);
  ctx.fill();
}

function drawShelter(ctx, x, y) {
  ctx.fillStyle = '#8a6f4d';
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 10);
  ctx.lineTo(x, y - 26);
  ctx.lineTo(x + 34, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b563c';
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 10);
  ctx.lineTo(x, y - 14);
  ctx.lineTo(x + 22, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c2340';
  ctx.fillRect(x - 8, y - 4, 16, 14);
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  const rolling = p.rollT > 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.hurtT > 0 && Math.floor(state.time * 16) % 2 === 0) ctx.globalAlpha = 0.45;
  if (rolling) ctx.rotate(p.rollDx * 0.9);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: hooded cloak.
  ctx.fillStyle = PAL.player;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(13, -12, 11, 8);
  ctx.lineTo(-11, 8);
  ctx.quadraticCurveTo(-13, -12, 0, -20);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = PAL.hood;
  ctx.beginPath();
  ctx.arc(0, -16, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.skin;
  ctx.beginPath();
  ctx.arc(p.dir * 3, -15, 5, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand.
  ctx.fillStyle = PAL.lantern;
  ctx.beginPath();
  ctx.arc(p.dir * 13, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a2a';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.dir * 13 - 4.5, -9, 9, 10);
  // Spear, when crafted.
  if (p.spear) {
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-p.dir * 12, 6);
    ctx.lineTo(p.dir * 16, -22);
    ctx.stroke();
    ctx.fillStyle = '#d7d7de';
    ctx.beginPath();
    ctx.moveTo(p.dir * 16, -22);
    ctx.lineTo(p.dir * 10, -16);
    ctx.lineTo(p.dir * 20, -14);
    ctx.closePath();
    ctx.fill();
  }
  // Attack swipe.
  if (p.attackT > 0) {
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, p.dir > 0 ? -1.2 : Math.PI - 1.2, p.dir > 0 ? 0.6 : Math.PI + 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWolf(ctx, wolf, time) {
  const lope = Math.sin(wolf.phase) * 2;
  ctx.save();
  ctx.translate(wolf.x, wolf.y + lope);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.wolf;
  // Body + head.
  ctx.beginPath();
  ctx.ellipse(0, -2, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(wolf.dir * 18, -10, 9, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(wolf.dir * 12, -16);
  ctx.lineTo(wolf.dir * 14, -24);
  ctx.lineTo(wolf.dir * 20, -16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wolf.dir * 20, -16);
  ctx.lineTo(wolf.dir * 24, -23);
  ctx.lineTo(wolf.dir * 27, -14);
  ctx.closePath();
  ctx.fill();
  // Tail.
  ctx.beginPath();
  ctx.moveTo(-wolf.dir * 18, -4);
  ctx.quadraticCurveTo(-wolf.dir * 30, -12, -wolf.dir * 26, -18);
  ctx.quadraticCurveTo(-wolf.dir * 20, -10, -wolf.dir * 18, -2);
  ctx.fill();
  // Glowing eyes.
  ctx.fillStyle = PAL.wolfEye;
  ctx.beginPath();
  ctx.arc(wolf.dir * 21, -12, 2.2, 0, Math.PI * 2);
  ctx.arc(wolf.dir * 21, -7, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDeer(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 13, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.deer;
  ctx.beginPath();
  ctx.ellipse(0, -4, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(d.dir * 14, -14, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.deer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(d.dir * 12, -18);
  ctx.lineTo(d.dir * 8, -26);
  ctx.moveTo(d.dir * 16, -18);
  ctx.lineTo(d.dir * 20, -26);
  ctx.stroke();
  ctx.restore();
}

function drawRabbit(ctx, r, time) {
  const hop = Math.abs(Math.sin(r.hop * 6)) * -4;
  ctx.save();
  ctx.translate(r.x, r.y + hop);
  ctx.fillStyle = PAL.rabbit;
  ctx.beginPath();
  ctx.ellipse(0, -2, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r.dir * 7, -6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(r.dir * 4 - 1, -16, 2.5, 8);
  ctx.fillRect(r.dir * 7 - 1, -16, 2.5, 8);
  ctx.restore();
}

function drawParticles(ctx, state, camX, camY) {
  // Embers drifting up from campfires.
  for (const f of state.world.campfires) {
    for (let i = 0; i < 3; i++) {
      const seed = f.flicker + i * 2.1;
      const rise = ((state.time * 22 + seed * 40) % 60);
      ctx.fillStyle = `rgba(255, ${170 + Math.floor(Math.sin(seed) * 40)}, 90, ${Math.max(0, 0.8 - rise / 70)})`;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(seed * 5 + state.time) * 8, f.y - 10 - rise, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Night fog wisps.
  if (state.isNight) {
    ctx.fillStyle = 'rgba(160, 170, 200, 0.05)';
    for (let i = 0; i < 6; i++) {
      const fx = ((state.time * 12 + i * 397) % (CONFIG.worldW + 400)) - 200;
      ctx.beginPath();
      ctx.ellipse(fx, 240 + i * 210, 220, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHud(state, t, light) {
  const ctx = state.ctx;
  const p = state.player;
  const W = CONFIG.canvasW;

  // Top bar: hearts + hunger + day + dial.
  ctx.fillStyle = PAL.hudBg;
  rr(ctx, 12, 12, 420, 54, 10);
  ctx.fill();
  // Hearts.
  for (let i = 0; i < 5; i++) {
    const filled = p.hp > i * 20;
    const partial = p.hp > i * 20 ? Math.min(1, (p.hp - i * 20) / 20) : 0;
    drawHeart(ctx, 34 + i * 30, 39, 11, filled ? '#e5484d' : '#3a3f4a', partial);
  }
  // Hunger bar.
  ctx.fillStyle = '#2a2f3a';
  rr(ctx, 178, 26, 150, 14, 7);
  ctx.fill();
  ctx.fillStyle = PAL.hunger;
  rr(ctx, 178, 26, 150 * (p.hunger / CONFIG.maxHunger), 14, 7);
  ctx.fill();
  ctx.fillStyle = PAL.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Hunger', 178, 56);
  ctx.fillText(`Day ${state.day}`, 348, 34);
  // Day/night dial.
  const dialX = 396;
  const dialY = 40;
  ctx.strokeStyle = PAL.hudDim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 13, 0, Math.PI * 2);
  ctx.stroke();
  const sunA = -Math.PI / 2 + t * Math.PI * 2;
  ctx.fillStyle = state.isNight ? '#c9d4ff' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(dialX + Math.cos(sunA) * 13, dialY + Math.sin(sunA) * 13, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.hudText;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(state.isNight ? 'Night' : 'Day', 348, 56);

  // Storm / cold / rest warnings.
  let warnY = 78;
  ctx.font = 'bold 13px system-ui, sans-serif';
  if (state.storm) {
    ctx.fillStyle = '#9fc4e8';
    ctx.fillText('⛈ Storm — rain weakens fire, fishing is better', 16, warnY);
    warnY += 20;
  }
  if (state.cold) {
    ctx.fillStyle = '#a8c8ff';
    ctx.fillText('Freezing! Get to a campfire or light a torch', 16, warnY);
    warnY += 20;
  }
  if (state.resting) {
    ctx.fillStyle = '#9fe8a8';
    ctx.fillText('Resting at shelter — health recovering', 16, warnY);
  }

  // Crafting panel (right).
  ctx.fillStyle = PAL.hudBg;
  rr(ctx, W - 268, 12, 256, 24 + RECIPE_ORDER.length * 20 + 8, 10);
  ctx.fill();
  ctx.fillStyle = PAL.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('Craft', W - 256, 30);
  ctx.font = '12px system-ui, sans-serif';
  RECIPE_ORDER.forEach((name, i) => {
    const r = CONFIG.recipes[name];
    const owned = name === 'spear' ? p.spear : name === 'torch' ? p.torchLit : false;
    ctx.fillStyle = owned ? '#7dd87d' : PAL.hudText;
    ctx.fillText(recipeLine(name), W - 256, 52 + i * 20);
  });

  // Inventory slots (bottom).
  const items = [
    ['wood', 'Wood'], ['stone', 'Stone'], ['fiber', 'Fiber'], ['berries', 'Berries'],
    ['fish', 'Fish'], ['torch', 'Torch'], ['bandage', 'Bandage'], ['cookedFish', 'Cooked'],
  ];
  const slotW = 62;
  const totalW = items.length * (slotW + 6);
  const startX = (W - totalW) / 2;
  const y = CONFIG.canvasH - 52;
  items.forEach(([key, label], i) => {
    const x = startX + i * (slotW + 6);
    ctx.fillStyle = PAL.hudBg;
    rr(ctx, x, y, slotW, 40, 8);
    ctx.fill();
    ctx.fillStyle = PAL.hudText;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.inv[key] || 0), x + slotW / 2, y + 19);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = PAL.hudDim;
    ctx.fillText(label, x + slotW / 2, y + 33);
  });
  ctx.textAlign = 'left';

  // Context hint (bottom-left, short so it never meets the inventory row).
  if (p.gatherTarget) {
    const hint = 'E — gather (tree / rock / berries / fish)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PAL.hudBg;
    const hw = ctx.measureText(hint).width + 20;
    rr(ctx, 12, CONFIG.canvasH - 40, hw, 26, 8);
    ctx.fill();
    ctx.fillStyle = PAL.hudText;
    ctx.fillText(hint, 22, CONFIG.canvasH - 22);
  }
  // Controls reminder (bottom-right, above the inventory row).
  const controls = 'WASD move · E gather · Space dodge · F attack · Q eat · B bandage · 1–6 craft';
  ctx.font = '12px system-ui, sans-serif';
  const cw = ctx.measureText(controls).width + 20;
  ctx.fillStyle = PAL.hudBg;
  rr(ctx, W - 6 - cw, CONFIG.canvasH - 78, cw, 24, 8);
  ctx.fill();
  ctx.fillStyle = PAL.hudText;
  ctx.textAlign = 'right';
  ctx.fillText(controls, W - 16, CONFIG.canvasH - 60);
  ctx.textAlign = 'left';

  // Objective line.
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#fff6d8';
  ctx.textAlign = 'center';
  ctx.fillText(state.objective, W / 2, 92);
  ctx.textAlign = 'left';
}

function drawHeart(ctx, x, y, s, color, partial) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath();
  ctx.moveTo(0, s * 0.8);
  ctx.bezierCurveTo(-s, 0, -s * 0.6, -s, 0, -s * 0.3);
  ctx.bezierCurveTo(s * 0.6, -s, s, 0, 0, s * 0.8);
  ctx.fill();
  if (partial > 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.8);
    ctx.bezierCurveTo(-s, 0, -s * 0.6, -s, 0, -s * 0.3);
    ctx.bezierCurveTo(s * 0.6, -s, s, 0, 0, s * 0.8);
    ctx.fill();
    if (partial < 1) {
      ctx.fillStyle = '#3a3f4a';
      ctx.fillRect(-s + s * 2 * partial, -s, s * 2 * (1 - partial), s * 1.8);
    }
  }
  ctx.restore();
}

function drawTitle(state) {
  const ctx = state.ctx;
  const W = CONFIG.canvasW;
  const H = CONFIG.canvasH;
  ctx.fillStyle = 'rgba(10, 14, 26, 0.66)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('TIDEHOLLOW', W / 2, 210);
  ctx.fillStyle = PAL.hudText;
  ctx.font = '20px Georgia, serif';
  ctx.fillText('A castaway survival tale — one lantern, one island, one long night.', W / 2, 252);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = PAL.hudDim;
  ctx.fillText('Gather by day. Build a fire before dark. The Shade wolves hunt at night.', W / 2, 292);
  ctx.fillStyle = '#fff6d8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Click or press Enter to begin', W / 2, 360);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = PAL.hudDim;
  ctx.fillText('WASD / arrows — move · E — gather · Space — dodge-roll · F — attack · Q — eat · 1–6 — craft', W / 2, 400);
  ctx.textAlign = 'left';
}

function drawGameOver(state) {
  const ctx = state.ctx;
  const W = CONFIG.canvasW;
  const H = CONFIG.canvasH;
  ctx.fillStyle = 'rgba(10, 8, 18, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e5484d';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('The tide took you.', W / 2, 250);
  ctx.fillStyle = PAL.hudText;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · gathered ${state.stats.gathered} resources · crafted ${state.stats.crafted} things · drove off ${state.stats.wolvesSlain} wolves`, W / 2, 300);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#fff6d8';
  ctx.fillText('Press R to wash ashore again', W / 2, 360);
  ctx.textAlign = 'left';
}

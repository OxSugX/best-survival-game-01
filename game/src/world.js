// Tidehollow — seeded island generation. Beach ring, grass inside, forest
// clusters, rocks, berry bushes and fishing spots along the shore.
import { CONFIG } from './config.js';
import { makeRng, range, noise2 } from './random.js';

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const { worldW, worldH } = CONFIG;
  const cx = worldW / 2;
  const cy = worldH / 2;
  const rx = worldW / 2 - 90;
  const ry = worldH / 2 - 70;

  // Ellipse test: inside island, and how deep (0 = edge, 1 = centre).
  const depthAt = (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return 1 - (dx * dx + dy * dy);
  };
  const clampInside = (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= 0.92) return [x, y];
    const s = 0.92 / d;
    return [cx + (x - cx) * s, cy + (y - cy) * s];
  };

  const scatter = (count, minDepth, maxDepth) => {
    const pts = [];
    let guard = 0;
    while (pts.length < count && guard++ < count * 40) {
      const x = range(rng, 80, worldW - 80);
      const y = range(rng, 80, worldH - 80);
      const d = depthAt(x, y);
      if (d > minDepth && d < maxDepth) pts.push([x, y]);
    }
    return pts;
  };

  const trees = scatter(150, 0.18, 0.95).map(([x, y]) => ({
    x, y, hits: CONFIG.treeHits, maxHits: CONFIG.treeHits,
    size: range(rng, 0.85, 1.25), sway: range(rng, 0, Math.PI * 2),
  }));
  const rocks = scatter(46, 0.12, 0.95).map(([x, y]) => ({
    x, y, hits: CONFIG.rockHits, maxHits: CONFIG.rockHits,
    size: range(rng, 0.8, 1.4), rot: range(rng, 0, Math.PI),
  }));
  const bushes = scatter(30, 0.15, 0.95).map(([x, y]) => ({
    x, y, berries: CONFIG.bushBerries, size: range(rng, 0.85, 1.2),
  }));
  // Fishing spots sit on the shore band.
  const fishSpots = scatter(10, 0.02, 0.22).map(([x, y]) => ({
    x, y, cooldown: 0, bob: range(rng, 0, Math.PI * 2),
  }));

  // Forest patches: dense clusters of extra trees where noise is high.
  for (let i = 0; i < 260; i++) {
    const x = range(rng, 80, worldW - 80);
    const y = range(rng, 80, worldH - 80);
    if (depthAt(x, y) > 0.2 && noise2(seed + 7, Math.floor(x / 140), Math.floor(y / 140)) > 0.62) {
      trees.push({ x, y, hits: CONFIG.treeHits, maxHits: CONFIG.treeHits, size: range(rng, 0.8, 1.15), sway: range(rng, 0, Math.PI * 2) });
    }
  }

  return {
    seed, cx, cy, rx, ry, depthAt, clampInside,
    trees, rocks, bushes, fishSpots,
    campfires: [], shelters: [],
    deer: [], rabbits: [], wolves: [],
  };
}

// Player starts on the south beach, facing the island.
export function spawnPoint(world) {
  const [x, y] = world.clampInside(world.cx, world.cy + world.ry * 0.72);
  return { x, y };
}

// Tidehollow — tuning constants. One place for every number the design cares about.
export const CONFIG = {
  canvasW: 1280,
  canvasH: 720,
  worldW: 2400,
  worldH: 1600,
  tile: 32,

  // Day cycle: one full day is 180 seconds. Day is safe, night is dangerous.
  dayLength: 180,
  nightStart: 0.58, // fraction of the day when wolves arrive
  nightEnd: 0.94, // fraction when dawn breaks

  playerSpeed: 210,
  dodgeSpeed: 520,
  dodgeTime: 0.28,
  dodgeCooldown: 0.9,

  maxHp: 100,
  maxHunger: 100,
  hungerPerSec: 0.32, // ~5 minutes of hunger from full
  hungerNightMult: 1.8,
  starveDps: 2.5,
  freezeDps: 1.6, // night cold away from fire / torch
  wolfDamage: 9,
  wolfAttackCooldown: 1.1,
  wolfHp: 3, // spear hits to kill
  wolfSpeed: 165,
  wolfNightSpawn: 3, // wolves per night (grows +1 each night)

  gatherRange: 56,
  treeHits: 3,
  treeWood: 3,
  rockHits: 3,
  rockStone: 2,
  bushBerries: 2,
  bushFiber: 1,
  fishCooldown: 2.5,

  fireRadius: 170, // campfire light + safety radius at night
  fireWarmRadius: 200,
  torchRadius: 130,
  lanternRadius: 110,
  wolfFireKeepAway: 150,

  recipes: {
    campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
    spear: { wood: 2, stone: 1, label: 'Spear', key: '2' },
    shelter: { wood: 6, fiber: 4, label: 'Shelter', key: '3' },
    torch: { wood: 2, fiber: 1, label: 'Torch', key: '4' },
    bandage: { fiber: 2, label: 'Bandage', key: '5' },
    cookedFish: { fish: 1, label: 'Cooked Fish', key: '6', needsFire: true },
  },

  eatValues: { berries: 14, cookedFish: 45, fish: 10 },
  bandageHeal: 35,
  shelterHeal: 2.5, // hp per second while resting at a shelter
};

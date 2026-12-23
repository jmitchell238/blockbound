/** What can be grown. Times are seconds of world time (a day is 480). */
import { BLOCK } from './blocks.js';

export const CROPS = {
  [BLOCK.CARROT_CROP]:  { seed: 'seed_carrot', secs: 360, gives: [['carrot', 2], ['seed_carrot', 1]] },
  [BLOCK.WHEAT_CROP]:   { seed: 'seed_wheat', secs: 480, gives: [['wheat', 2], ['seed_wheat', 1]] },
  [BLOCK.BERRY_CROP]:   { seed: 'seed_berry', secs: 480, gives: [['berries', 3], ['seed_berry', 1]] },
  [BLOCK.PUMPKIN_CROP]: { seed: 'seed_pumpkin', secs: 720, gives: [['pumpkin', 1], ['seed_pumpkin', 1]] },
  // Grows into a tree by itself, so there is nothing to pick.
  [BLOCK.SAPLING]:      { seed: 'sapling', secs: 600, gives: null },
  [BLOCK.PINE_SAPLING]: { seed: 'sapling_pine', secs: 600, gives: null },
  [BLOCK.SPRUCE_SAPLING]: { seed: 'sapling_spruce', secs: 600, gives: null },
};

export const SEED_ITEMS = Object.values(CROPS).map(c => c.seed);

const PLANTS = Object.fromEntries(Object.entries(CROPS).map(([id, c]) => [c.seed, Number(id)]));

/** Block a seed item plants, or 0 when it is not a seed. */
export const cropFor = (item) => (typeof item === 'string' && PLANTS[item]) || 0;
export const isSeed = (item) => cropFor(item) !== 0;

/** Water within reach makes things grow this much faster. */
export const WET_RATE = 1.5;
export const WATER_REACH = 3;
/** Pictures a crop goes through; the last one is ripe. */
export const STAGES = 4;

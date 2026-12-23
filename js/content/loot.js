/** What is inside a treasure chest. Deeper chests hold better things. Pure. */
import { BLOCK } from './blocks.js';
import { TOOLS } from './tools.js';

/** Depth below the surface where the better tables start. */
export const DEEP = [24, 48];

// A chest is filled from the world's seed, so these lists may not grow with the
// game: the same seed has to give the same world. Later saplings are not here.
const SEEDS = ['seed_carrot', 'seed_wheat', 'seed_berry', 'seed_pumpkin', 'sapling', 'sapling_pine', 'sapling_spruce'];
// [id, least, most]
const BASIC = [
  [BLOCK.TORCH, 4, 10], [BLOCK.LADDER, 4, 8], [BLOCK.COAL, 3, 8], ['apple', 2, 4], ['bread', 1, 3],
  ['carrot', 2, 5], ...SEEDS.map(s => [s, 2, 4]),
];
const BETTER = [
  [BLOCK.TORCH, 6, 14], ['copper_ingot', 2, 6], ['iron_ingot', 1, 4], ['bread', 2, 4], ['stew', 1, 2],
  ['copper_helmet', 1, 1], ['copper_boots', 1, 1], ['copper_chestplate', 1, 1], ['stone_pick', 1, 1],
];
const BEST = [
  [BLOCK.TORCH, 8, 16], ['iron_ingot', 3, 8], ['copper_ingot', 4, 9], ['stew', 2, 3], ['pie', 1, 2],
  ['iron_helmet', 1, 1], ['iron_boots', 1, 1], ['iron_leggings', 1, 1], ['iron_pick', 1, 1], ['iron_sword', 1, 1],
];
export const GOLD_CHANCE = [0, 0.05, 0.18];

export const LOOT = [BASIC, BETTER, BEST];

/** Gadgets turn up now and then in the deeper chests, rarest near the top of that. */
export const RARE = ['grapple_hook', 'glow_helmet', 'cloud_boots'];
export const RARE_CHANCE = [0, 0.04, 0.12];

const tierOf = (depth) => (depth >= DEEP[1] ? 2 : depth >= DEEP[0] ? 1 : 0);

/** Maybe one gadget in a free slot. Its own `rng`, so the rest of a chest never changes. */
export function addRare(rng, slots, depth) {
  if (rng() >= RARE_CHANCE[tierOf(depth)]) return;
  const id = RARE[Math.floor(rng() * RARE.length)];
  let at = Math.floor(rng() * slots.length);
  while (slots[at]) at = (at + 1) % slots.length;
  slots[at] = { id, count: 1, durability: TOOLS[id].durability };
}

/** A chest's 16 slots, filled from `rng`. Never empty. */
export function rollLoot(rng, depth) {
  const tier = tierOf(depth);
  const slots = Array.from({ length: 16 }, () => null);
  const picks = [];
  const pool = LOOT[tier].slice();
  // The first thing always comes from this depth's table; the rest may be plainer.
  const take = (from) => {
    if (!from.length) return;
    const [id, lo, hi] = from.splice(Math.floor(rng() * from.length), 1)[0];
    if (!picks.some(p => p.id === id)) picks.push({ id, count: lo + Math.floor(rng() * (hi - lo + 1)) });
  };
  const basic = BASIC.slice();
  take(pool);
  const more = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < more; i++) take(rng() < 0.5 ? pool : basic);
  if (rng() < GOLD_CHANCE[tier]) picks.push({ id: 'gold_ingot', count: 1 + Math.floor(rng() * 2) });
  for (const p of picks) {
    if (TOOLS[p.id]) p.durability = TOOLS[p.id].durability;
    let at = Math.floor(rng() * 16);
    while (slots[at]) at = (at + 1) % 16;
    slots[at] = p;
  }
  return slots;
}

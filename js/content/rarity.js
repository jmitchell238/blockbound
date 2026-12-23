/**
 * How special an item is. Common things are not listed and get no mark. Each
 * level has its own shape as well as its own colour, for colour-blind players.
 */
import { BLOCK } from './blocks.js';
import { MATERIALS, gearIds } from './materials.js';

export const RARITY = [
  { id: 'common', color: '#f2fff7', mark: null },
  { id: 'uncommon', color: '#ffe27a', mark: 'triangle' },
  { id: 'rare', color: '#6fe6ff', mark: 'diamond' },
  { id: 'epic', color: '#ff9cf5', mark: 'crown' },
];

const LEVELS = [
  [BLOCK.LANTERN, 'stew', 'soup', BLOCK.SOFT_BED, BLOCK.BENCH2],
  ['grapple_hook', 'glow_helmet', 'pie', BLOCK.GOLD_BED, BLOCK.BENCH3],
  [BLOCK.PORTAL, BLOCK.HEART_CRYSTAL, 'heart_crystal', 'cloud_boots'],
];
// A material's ore, ingot or gem, tools and armor are all as rare as its row says.
for (const m of MATERIALS) {
  if (!m.rarity) continue;
  LEVELS[m.rarity - 1].push(...gearIds(m), ...[m.item, m.ore && m.ore.block].filter(x => x != null));
}

const BY_ID = new Map(LEVELS.flatMap((ids, i) => ids.map(id => [id, RARITY[i + 1]])));

export const rarityOf = (id) => BY_ID.get(id) || RARITY[0];

/**
 * How special an item is. Common things are not listed and get no mark. Each
 * level has its own shape as well as its own colour, for colour-blind players.
 */
import { BLOCK } from './blocks.js';

export const RARITY = [
  { id: 'common', color: '#f2fff7', mark: null },
  { id: 'uncommon', color: '#ffe27a', mark: 'triangle' },
  { id: 'rare', color: '#6fe6ff', mark: 'diamond' },
  { id: 'epic', color: '#ff9cf5', mark: 'crown' },
];

const LEVELS = [
  [BLOCK.IRON, BLOCK.LANTERN, 'iron_ingot', 'iron_pick', 'iron_axe', 'iron_shovel', 'iron_sword',
    'iron_helmet', 'iron_chestplate', 'iron_leggings', 'iron_boots', 'stew', 'soup', BLOCK.SOFT_BED, BLOCK.BENCH2],
  [BLOCK.GOLD, 'gold_ingot', 'gold_pick', 'gold_helmet', 'gold_chestplate', 'gold_leggings', 'gold_boots', 'grapple_hook', 'glow_helmet', 'pie', BLOCK.GOLD_BED, BLOCK.BENCH3, 'gold_axe', 'gold_shovel', 'gold_sword'],
  [BLOCK.PORTAL, BLOCK.HEART_CRYSTAL, 'heart_crystal', 'cloud_boots'],
];

const BY_ID = new Map(LEVELS.flatMap((ids, i) => ids.map(id => [id, RARITY[i + 1]])));

export const rarityOf = (id) => BY_ID.get(id) || RARITY[0];

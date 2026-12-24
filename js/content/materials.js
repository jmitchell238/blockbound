/**
 * What tools, armor, ingots and ore are made of: ONE row each. Items, names,
 * recipes, rarity, pictures and the worn armor are all read from here, so a new
 * material is a new row and nothing else (a new ore also needs its block id).
 *
 * Rows run from weakest to strongest. Every material beats the ones before it,
 * except gold: a soft metal, quick but soon worn out (see SOFT).
 *
 *   dark, shade, base, light, shine  its colors, darkest to brightest
 *   trim      sword guard, grip wrap and bindings
 *   finish    'grain' | 'fleck' | 'metal' | 'glow' | 'gem'
 *   item      the ingot or gem its things are made of
 *   tools     pick/axe/shovel: [power, durability, damage]; sword adds reach
 *   armour    shields for helmet, chestplate, leggings, boots, and durability
 *   craft     what recipes use and where; leave out for things nobody can make
 *   level     how hard an ore its pick gets something from (see ROCK_LEVEL)
 *   digSpeed  how quick its pick is through stone and ore
 *   pickUse   words added to the pick's line about what it gets
 *   ore       the block it is dug from, its map color, nugget colors and layout seed
 *   rarity    0 common to 3 epic
 *   debugOnly handed out by the debug menu and by nothing else
 */
import { BLOCK } from './blocks.js';

export const TOOL_KINDS = { pick: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', sword: 'Sword' };
export const PIECES = ['helmet', 'chestplate', 'leggings', 'boots'];
export const SOFT = 'gold';

/**
 * Stone and ore, and the pick `level` that gets anything out of each (0: hands
 * do). A new ore is one row here. Seconds to dig one are its `mine` in
 * blocks.js over the pick's `digSpeed`.
 */
export const ROCK_LEVEL = {
  [BLOCK.STONE]: 0,
  [BLOCK.POLISHED_STONE]: 0,
  [BLOCK.COAL]: 1,
  [BLOCK.COPPER]: 1,
  [BLOCK.IRON]: 2,
  [BLOCK.GOLD]: 3,
};

export const MATERIALS = [
  {
    id: 'wood', name: 'Wood', finish: 'grain',
    dark: '#6b4322', shade: '#98683a', base: '#c99a5c', light: '#e8c184', shine: '#ffeac4', trim: '#6d4324',
    tools: { pick: [2.2, 80, 6], axe: [2.5, 80, 7], shovel: [2.0, 70, 5], sword: [1.2, 100, 12, 2.0] },
    craft: { from: BLOCK.PLANKS },
    level: 1, digSpeed: 1, chops: 1.2,
  },
  {
    id: 'copper', name: 'Copper', finish: 'metal',
    dark: '#80391a', shade: '#a84d24', base: '#e2804a', light: '#ffc59a', shine: '#fff0e2', trim: '#2f9c82',
    item: 'copper_ingot',
    armour: { shields: [1, 2, 1, 1], durability: 80 },
    craft: { from: 'copper_ingot' },
    ore: { block: BLOCK.COPPER, seed: 109, map: 0xf08a3c, tones: { base: '#df7136', light: '#ff9e5e', shade: '#a8481f', line: '#6e2c12', glint: '#ffd9bd', fleck: '#4fbf9c' } },
  },
  {
    id: 'stone', name: 'Stone', finish: 'fleck',
    dark: '#47444a', shade: '#66626a', base: '#8b868c', light: '#b0aaac', shine: '#d6d0ca', trim: '#8a5a32',
    tools: { pick: [3.5, 160, 7], axe: [3.8, 160, 8], shovel: [3.2, 140, 6], sword: [1.3, 180, 16, 2.1] },
    craft: { from: BLOCK.STONE },
    level: 2, digSpeed: 1.5, chops: 1.2,
  },
  {
    id: 'iron', name: 'Iron', finish: 'metal',
    dark: '#5f6e86', shade: '#8798ae', base: '#cfdae6', light: '#ffffff', shine: '#ffffff', trim: '#4a68ac',
    item: 'iron_ingot',
    tools: { pick: [5.5, 320, 8], axe: [5.2, 300, 9], shovel: [4.8, 280, 7], sword: [1.4, 350, 22, 2.25] },
    armour: { shields: [2, 3, 2, 2], durability: 200 },
    craft: { from: 'iron_ingot' },
    ore: { block: BLOCK.IRON, seed: 103, map: 0xeab795, tones: { base: '#d8a284', light: '#f6cdb0', shade: '#ab735c', line: '#6b4334', glint: '#fff1e6' } },
    rarity: 1, level: 3, digSpeed: 2.15,
  },
  {
    id: 'gold', name: 'Gold', finish: 'glow',
    dark: '#9c6405', shade: '#cf8a0c', base: '#ffc928', light: '#fff3a0', shine: '#fffdea', trim: '#c9402f',
    item: 'gold_ingot',
    tools: { pick: [7.5, 200, 7], axe: [7.2, 190, 10], shovel: [6.6, 170, 7], sword: [1.5, 220, 27, 2.3] },
    armour: { shields: [2, 4, 3, 2], durability: 120 },
    craft: { from: 'gold_ingot', station: { axe: 'bench3', shovel: 'bench3', sword: 'bench3' } },
    ore: { block: BLOCK.GOLD, seed: 107, map: 0xffd42e, tones: { base: '#ffcb2e', light: '#ffe879', shade: '#dd9612', line: '#8a5a0a', glint: '#ffffff' } },
    rarity: 2, level: 3, digSpeed: 3, pickUse: ', very fast',
    uses: { axe: 'Chops very fast', shovel: 'Digs dirt very fast', sword: 'A very strong sword' },
  },
  {
    id: 'diamond', name: 'Diamond', finish: 'gem',
    dark: '#0e6a7d', shade: '#1b9fb6', base: '#45d6e0', light: '#aef6f1', shine: '#ffffff', trim: '#5a4bb0',
    item: 'diamond',
    tools: { pick: [9.5, 800, 10], axe: [9, 750, 12], shovel: [8.5, 700, 9], sword: [1.6, 900, 32, 2.35] },
    armour: { shields: [3, 5, 4, 3], durability: 500 },
    // No ore block yet; these color its nuggets when it gets one.
    ore: { tones: { base: '#45d6e0', light: '#bdf9f5', shade: '#1b9fb6', line: '#0e5a6b', glint: '#ffffff' } },
    rarity: 3, debugOnly: true, level: 4, digSpeed: 4.5, pickUse: ', fastest',
    uses: { axe: 'Chops faster than anything', shovel: 'Digs dirt fastest of all', sword: 'The strongest sword' },
  },
];

export const materialById = (id) => MATERIALS.find((m) => m.id === id) || null;

/** Every tool and armor id a material comes in. */
export const gearIds = (m) => [
  ...(m.tools ? Object.keys(m.tools).map((k) => m.id + '_' + k) : []),
  ...(m.armour ? PIECES.map((p) => m.id + '_' + p) : []),
];

/** Ore blocks that are really in the world, with their rows. */
export const ORES = MATERIALS.filter((m) => m.ore && m.ore.block != null);

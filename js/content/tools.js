import { BLOCK, COLORS, BENCHES, variantsOf } from './blocks.js';

const everyWood = (ids) => ids.flatMap(id => [id, ...variantsOf(id)]);

/** What each kind of tool digs: Auto tool picks by it and it earns the bonus. */
export const TOOL_BLOCKS = {
  pick: [BLOCK.STONE, BLOCK.COAL, BLOCK.IRON, BLOCK.GOLD, BLOCK.COPPER, BLOCK.BRICK, BLOCK.FURNACE, BLOCK.MAGMA,
    BLOCK.PILLAR, BLOCK.PLANT_POT, ...COLORS.map((c, i) => BLOCK.RED_TILE + i),
    BLOCK.SANDSTONE, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK,
    ...[BLOCK.HALF_STONE, BLOCK.SLOPE_STONE, BLOCK.SLOPE_STONE_L].flatMap(id => [id, id + 1, id + 2])],
  axe: everyWood([BLOCK.WOOD, BLOCK.PINE_WOOD, BLOCK.SPRUCE_WOOD, BLOCK.PLANKS, BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.CHEST, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, ...BENCHES,
    BLOCK.HALF_WOOD, BLOCK.SLOPE_WOOD, BLOCK.SLOPE_WOOD_L, BLOCK.TABLE, BLOCK.CHAIR, BLOCK.HOUSE_SIGN, BLOCK.SHELF, BLOCK.PICTURE, BLOCK.BANNER,
    BLOCK.TRAMPOLINE, BLOCK.LAMP_POST, BLOCK.LAMP_TOP]),
  shovel: [BLOCK.DIRT, BLOCK.GRASS, BLOCK.MOSS, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY],
};
// An axe is quick through these too, though Auto tool saves its wear.
const AXE_BONUS = [...TOOL_BLOCKS.axe, ...everyWood([BLOCK.FENCE]), BLOCK.LEAVES, BLOCK.PINE_LEAVES, BLOCK.PALM_LEAVES, BLOCK.BIRCH_LEAVES, BLOCK.AUTUMN_LEAVES,
  BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES, BLOCK.BAMBOO,
  BLOCK.SPRUCE_LEAVES, BLOCK.SNOWY_SPRUCE_LEAVES, BLOCK.CACTUS];

/** Tool power multiplies mining speed. Weapons also have damage + reach. */
export const TOOLS = {
  hand:      { id: 'hand', name: 'Hands', power: 1, durability: Infinity, damage: 9, reach: 1.65 },
  wood_pick: { id: 'wood_pick', name: 'Wood Pickaxe', power: 2.2, durability: 80, mineBonus: TOOL_BLOCKS.pick, damage: 6, reach: 1.5 },
  stone_pick:{ id: 'stone_pick', name: 'Stone Pickaxe', power: 3.5, durability: 160, mineBonus: TOOL_BLOCKS.pick, damage: 7, reach: 1.5 },
  iron_pick: { id: 'iron_pick', name: 'Iron Pickaxe', power: 5.5, durability: 320, mineBonus: TOOL_BLOCKS.pick, damage: 8, reach: 1.5 },
  gold_pick: { id: 'gold_pick', name: 'Gold Pickaxe', power: 7.5, durability: 200, mineBonus: TOOL_BLOCKS.pick, damage: 7, reach: 1.5 },
  wood_axe:  { id: 'wood_axe', name: 'Wood Axe', power: 2.5, durability: 80, mineBonus: AXE_BONUS, damage: 7, reach: 1.5 },
  stone_axe: { id: 'stone_axe', name: 'Stone Axe', power: 3.8, durability: 160, mineBonus: AXE_BONUS, damage: 8, reach: 1.5 },
  iron_axe:  { id: 'iron_axe', name: 'Iron Axe', power: 5.2, durability: 300, mineBonus: AXE_BONUS, damage: 9, reach: 1.5 },
  wood_shovel:  { id: 'wood_shovel', name: 'Wood Shovel', power: 2.0, durability: 70, mineBonus: TOOL_BLOCKS.shovel, damage: 5, reach: 1.5, shovel: true },
  stone_shovel: { id: 'stone_shovel', name: 'Stone Shovel', power: 3.2, durability: 140, mineBonus: TOOL_BLOCKS.shovel, damage: 6, reach: 1.5, shovel: true },
  iron_shovel:  { id: 'iron_shovel', name: 'Iron Shovel', power: 4.8, durability: 280, mineBonus: TOOL_BLOCKS.shovel, damage: 7, reach: 1.5, shovel: true },
  // Gold: quicker than iron, but it wears out sooner.
  gold_axe:  { id: 'gold_axe', name: 'Gold Axe', power: 7.2, durability: 190, mineBonus: AXE_BONUS, damage: 10, reach: 1.5 },
  gold_shovel: { id: 'gold_shovel', name: 'Gold Shovel', power: 6.6, durability: 170, mineBonus: TOOL_BLOCKS.shovel, damage: 7, reach: 1.5, shovel: true },
  gold_sword:  { id: 'gold_sword', name: 'Gold Sword', power: 1.5, durability: 220, damage: 27, reach: 2.3, weapon: true },
  wood_sword:  { id: 'wood_sword', name: 'Wood Sword', power: 1.2, durability: 100, damage: 12, reach: 2.0, weapon: true },
  stone_sword: { id: 'stone_sword', name: 'Stone Sword', power: 1.3, durability: 180, damage: 16, reach: 2.1, weapon: true },
  iron_sword:  { id: 'iron_sword', name: 'Iron Sword', power: 1.4, durability: 350, damage: 22, reach: 2.25, weapon: true },
};

/** Food: eat with F when selected. hunger restore + optional heal. */
export const FOOD = {
  apple: { name: 'Apple', hunger: 28, heal: 6, color: '#e74c3c' },
  bread: { name: 'Bread', hunger: 45, heal: 12, color: '#d4a060' },
  stew:  { name: 'Hearty Stew', hunger: 70, heal: 25, color: '#c07040' },
  carrot:  { name: 'Carrot', hunger: 20, heal: 3, color: '#f08a24' },
  berries: { name: 'Berries', hunger: 14, heal: 4, color: '#6a4ac0' },
  soup:    { name: 'Carrot Soup', hunger: 65, heal: 20, color: '#e8862a' },
  pie:     { name: 'Pumpkin Pie', hunger: 85, heal: 30, color: '#d8791e' },
  cooked_egg: { name: 'Cooked Egg', hunger: 35, heal: 8, color: '#ffd24a' },
  fish:        { name: 'Raw Fish', hunger: 10, color: '#d5e3ee' },
  cooked_fish: { name: 'Cooked Fish', hunger: 25, heal: 8, color: '#e0a060' },
  // A drink: the empty bucket stays with him.
  bucket_milk: { name: 'Milk', hunger: 40, heal: 8, color: '#f4f8ff', leaves: 'bucket' },
};

export const ITEM_NAMES = {
  stick: 'Stick',
  wood_pick: 'Wood Pickaxe',
  stone_pick: 'Stone Pickaxe',
  iron_pick: 'Iron Pickaxe',
  gold_pick: 'Gold Pickaxe',
  wood_axe: 'Wood Axe',
  stone_axe: 'Stone Axe',
  iron_axe: 'Iron Axe',
  wood_shovel: 'Wood Shovel',
  stone_shovel: 'Stone Shovel',
  iron_shovel: 'Iron Shovel',
  wood_sword: 'Wood Sword',
  stone_sword: 'Stone Sword',
  iron_sword: 'Iron Sword',
  gold_axe: 'Gold Axe',
  gold_shovel: 'Gold Shovel',
  gold_sword: 'Gold Sword',
  firework: 'Firework',
  apple: 'Apple',
  bread: 'Bread',
  stew: 'Hearty Stew',
  carrot: 'Carrot',
  berries: 'Berries',
  soup: 'Carrot Soup',
  pie: 'Pumpkin Pie',
  wheat: 'Wheat',
  pumpkin: 'Pumpkin',
  seed_carrot: 'Carrot Seeds',
  seed_wheat: 'Wheat Seeds',
  seed_berry: 'Berry Seeds',
  seed_pumpkin: 'Pumpkin Seeds',
  sapling: 'Sapling',
  sapling_pine: 'Pine Sapling',
  sapling_spruce: 'Spruce Sapling',
  iron_ingot: 'Iron Ingot',
  gold_ingot: 'Gold Ingot',
  copper_ingot: 'Copper Ingot',
  heart_crystal: 'Heart Crystal',
  boat: 'Boat',
  bucket: 'Bucket',
  bucket_water: 'Water Bucket',
  bucket_milk: 'Milk',
  cooked_egg: 'Cooked Egg',
  egg: 'Egg',
  wool: 'Wool',
  fish: 'Raw Fish',
  cooked_fish: 'Cooked Fish',
  wall_wood: 'Wood Wall', wall_pine: 'Pine Wall', wall_spruce: 'Spruce Wall',
  wall_stone: 'Stone Wall',
  wall_brick: 'Brick Wall',
  wall_glass: 'Glass Wall',
  wall_sand: 'Sandstone Wall',
  wall_dirt: 'Dirt Wall',
};

/** Worn pieces live in TOOLS too: no stacking, a wear bar, never put away, like tools. */
export const ARMOUR_PIECES = ['helmet', 'chestplate', 'leggings', 'boots'];
const ARMOUR_METALS = {
  copper: { name: 'Copper', shields: [1, 2, 1, 1], durability: 80 },
  iron: { name: 'Iron', shields: [2, 3, 2, 2], durability: 200 },
  gold: { name: 'Gold', shields: [2, 4, 3, 2], durability: 120 },
};
for (const [metal, m] of Object.entries(ARMOUR_METALS)) {
  ARMOUR_PIECES.forEach((piece, slot) => {
    const id = metal + '_' + piece;
    const name = m.name + ' ' + piece[0].toUpperCase() + piece.slice(1);
    TOOLS[id] = {
      id, name, power: 1, durability: m.durability, damage: TOOLS.hand.damage, reach: TOOLS.hand.reach,
      armour: { slot, shields: m.shields[slot], metal },
    };
    ITEM_NAMES[id] = name;
  });
}

// Gadgets. The two worn ones are no metal, so they never count toward a matching set.
TOOLS.grapple_hook = {
  id: 'grapple_hook', name: 'Grappling Hook', power: 1, durability: 1, noWear: true,
  damage: TOOLS.hand.damage, reach: TOOLS.hand.reach, info: 'Tap a block to pull yourself to it',
};
for (const [id, name, slot, look, info] of [
  ['glow_helmet', 'Glow Helmet', 0, 'glow', 'Lights up the dark around you.'],
  ['cloud_boots', 'Cloud Boots', 3, 'cloud', 'Jump again in the air.'],
]) {
  TOOLS[id] = {
    id, name, power: 1, durability: 200, damage: TOOLS.hand.damage, reach: TOOLS.hand.reach, info,
    armour: { slot, shields: 1, metal: null, look },
  };
}
// It wears only when something is caught, never from knocking on blocks.
TOOLS.fishing_rod = {
  id: 'fishing_rod', name: 'Fishing Rod', power: 1, durability: 60, noWear: true,
  damage: TOOLS.hand.damage, reach: TOOLS.hand.reach,
};
for (const id of ['grapple_hook', 'glow_helmet', 'cloud_boots', 'fishing_rod']) ITEM_NAMES[id] = TOOLS[id].name;

export function isArmour(id) {
  return !!(TOOLS[id] && TOOLS[id].armour);
}

export function isWeapon(id) {
  return !!(TOOLS[id] && TOOLS[id].weapon);
}

export function isTool(id) {
  return typeof id === 'string' && !!TOOLS[id];
}

export function isFood(id) {
  return typeof id === 'string' && !!FOOD[id];
}

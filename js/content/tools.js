import { BLOCK, COLORS, BENCHES, WOODS, TIMBER, LOG_IDS, saplingItem, isLeaves, variantsOf, BED_FEET,
  POLISHED, STEP_MATS } from './blocks.js';
import { MATERIALS, TOOL_KINDS, PIECES, ROCK_LEVEL, gearIds } from './materials.js';

const everyWood = (ids) => ids.flatMap(id => [id, ...variantsOf(id)]);

/** What each kind of tool digs: Auto tool picks by it and it earns the bonus. */
export const TOOL_BLOCKS = {
  pick: [...Object.keys(ROCK_LEVEL).map(Number), BLOCK.BRICK, BLOCK.FURNACE, BLOCK.MAGMA,
    BLOCK.PILLAR, BLOCK.PLANT_POT, ...COLORS.map((c, i) => BLOCK.RED_TILE + i),
    BLOCK.SANDSTONE, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK,
    ...[BLOCK.HALF_STONE, BLOCK.SLOPE_STONE, BLOCK.SLOPE_STONE_L].flatMap(id => [id, id + 1, id + 2]),
    ...POLISHED.flatMap(m => [m.block, m.half, m.slope, m.slopeL]).filter(id => id !== BLOCK.POLISHED_STONE),
    ...STEP_MATS.flatMap(m => [m.steps, m.stepsL]), BLOCK.IRON_TRAPDOOR],
  axe: everyWood([...LOG_IDS, BLOCK.PLANKS, BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.CHEST, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED,
    ...BED_FEET, ...BENCHES,
    BLOCK.HALF_WOOD, BLOCK.SLOPE_WOOD, BLOCK.SLOPE_WOOD_L, BLOCK.TABLE, BLOCK.CHAIR, BLOCK.HOUSE_SIGN, BLOCK.SHELF, BLOCK.PICTURE, BLOCK.BANNER,
    BLOCK.STEPS, BLOCK.STEPS_L, BLOCK.TRAPDOOR,
    BLOCK.TRAMPOLINE, BLOCK.LAMP_POST, BLOCK.LAMP_TOP, BLOCK.WELL_BUCKET, BLOCK.WELL_POST]),
  shovel: [BLOCK.DIRT, BLOCK.GRASS, BLOCK.MOSS, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY],
};
// An axe is quick through these too, though Auto tool saves its wear.
const AXE_BONUS = [...TOOL_BLOCKS.axe, ...everyWood([BLOCK.FENCE, BLOCK.FENCE_GATE]), ...Object.values(BLOCK).filter(isLeaves),
  BLOCK.BAMBOO, BLOCK.CACTUS];

/** Tool power multiplies mining speed. Weapons also have damage + reach. */
export const TOOLS = {
  hand:      { id: 'hand', name: 'Hands', power: 1, durability: Infinity, damage: 9, reach: 1.65 },
};

// Every material's tools, a kind at a time (that is their order in the catalog).
const BONUS = { pick: TOOL_BLOCKS.pick, axe: AXE_BONUS, shovel: TOOL_BLOCKS.shovel };
for (const [kind, word] of Object.entries(TOOL_KINDS)) {
  for (const m of MATERIALS) {
    const stats = m.tools && m.tools[kind];
    if (!stats) continue;
    const id = m.id + '_' + kind;
    const [power, durability, damage, reach = 1.5] = stats;
    const t = TOOLS[id] = { id, name: m.name + ' ' + word, power, durability, damage, reach };
    if (BONUS[kind]) t.mineBonus = BONUS[kind];
    if (kind === 'shovel') t.shovel = true;
    if (kind === 'sword') t.weapon = true;
    // Extra quickness through timber for the two plainest axes.
    if (kind === 'axe' && m.chops) t.chops = m.chops;
  }
}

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
  ...Object.fromEntries(WOODS.slice(1).map(w => [saplingItem(w), TIMBER[w].name + ' Sapling'])),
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
  wall_wood: 'Oak Wall', ...Object.fromEntries(WOODS.slice(1).map(w => ['wall_' + w, TIMBER[w].name + ' Wall'])),
  wall_fence: 'Oak Back Fence', ...Object.fromEntries(WOODS.slice(1).map(w => ['wall_fence_' + w, TIMBER[w].name + ' Back Fence'])),
  wall_plaster: 'Plaster Wall', wall_screen: 'Screen Wall', wall_timber: 'Timber Post Wall', wall_moon: 'Moon Window',
  wall_stone: 'Stone Wall',
  wall_brick: 'Brick Wall',
  wall_glass: 'Glass Wall',
  wall_sand: 'Sandstone Wall',
  wall_dirt: 'Dirt Wall',
};

/** Worn pieces live in TOOLS too: no stacking, a wear bar, never put away, like tools. */
export const ARMOUR_PIECES = PIECES;
for (const m of MATERIALS) {
  if (m.item) ITEM_NAMES[m.item] = m.finish === 'gem' ? m.name : m.name + ' Ingot';
  if (!m.armour) continue;
  ARMOUR_PIECES.forEach((piece, slot) => {
    const id = m.id + '_' + piece;
    const name = m.name + ' ' + piece[0].toUpperCase() + piece.slice(1);
    TOOLS[id] = {
      id, name, power: 1, durability: m.armour.durability, damage: TOOLS.hand.damage, reach: TOOLS.hand.reach,
      armour: { slot, shields: m.armour.shields[slot], metal: m.id },
    };
  });
}
for (const m of MATERIALS) for (const id of gearIds(m)) ITEM_NAMES[id] = TOOLS[id].name;

/** Only the debug menu hands these out: no recipe, chest, villager or Creative list has them. */
export const DEBUG_ITEMS = MATERIALS.filter((m) => m.debugOnly).flatMap(gearIds);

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

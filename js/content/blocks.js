/** Block IDs and simulation + presentation metadata. */

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  COAL: 7,
  IRON: 8,
  GOLD: 9,
  LAVA: 10,
  BEDROCK: 11,
  WATER: 12,
  SNOW: 13,
  CLAY: 14,
  LADDER: 15,
  TORCH: 16,
  WORKBENCH: 17,
  PLANKS: 18,
  GLASS: 19,
  BRICK: 20,
  COPPER: 21,
  DOOR: 22,
  BED: 23,
  CHEST: 24,
  HEART_CRYSTAL: 60,
  FENCE: 61,
  SOFT_BED: 62,
  GOLD_BED: 63,
  FURNACE: 25,
  PLATFORM: 26,
  CAMPFIRE: 27,
  LANTERN: 28,
  /** Hardened crust capping the molten LAVA below it. */
  MAGMA: 29,
  /**
   * Upper half of a door. Never placed or carried directly — DOOR writes it,
   * and breaking either half removes both. The player is 1.55 tiles tall, so a
   * one-tile doorway is a wall with a handle on it.
   */
  DOOR_TOP: 30,
  /** Writable label. Text lives in world meta, keyed by tile. */
  SIGN: 31,

  // Portals (ids 40 up). The item and its bottom-left cell; see PORTAL_CELLS.
  PORTAL: 40,

  // Growing things (ids 50 up). The tile says what was planted; how far it has
  // grown is worked out from world.meta.crops.
  CARROT_CROP: 50,
  WHEAT_CROP: 51,
  BERRY_CROP: 52,
  PUMPKIN_CROP: 53,
  SAPLING: 54,

  // Decorations (ids 64 up). Colored blocks follow the order of COLORS.
  TABLE: 64,
  CHAIR: 65,
  SHELF: 66,
  PLANT_POT: 67,
  BANNER: 68,
  PICTURE: 69,
  RUG: 70,
  PILLAR: 71,
  VINE: 72,
  RED_WOOL: 80, ORANGE_WOOL: 81, YELLOW_WOOL: 82, GREEN_WOOL: 83,
  BLUE_WOOL: 84, PURPLE_WOOL: 85, WHITE_WOOL: 86, BLACK_WOOL: 87,
  RED_TILE: 88, ORANGE_TILE: 89, YELLOW_TILE: 90, GREEN_TILE: 91,
  BLUE_TILE: 92, PURPLE_TILE: 93, WHITE_TILE: 94, BLACK_TILE: 95,

  WALL_LAMP: 96,
  CANDLE: 97,
  HOUSE_SIGN: 98,

  // Made at a better Workbench (ids 100 up).
  BENCH2: 100,
  BENCH3: 101,
  RED_GLASS: 102, YELLOW_GLASS: 103, GREEN_GLASS: 104, BLUE_GLASS: 105,
  /** Two tiles: the post, and the lamp written above it. */
  LAMP_POST: 106,
  LAMP_TOP: 107,
  TRAMPOLINE: 108,
  // Shapes (ids 110 up), in the order of SHAPE_MATS. UP rises to the right and
  // is the item carried; DOWN is the same slope placed facing left.
  HALF_WOOD: 110, HALF_STONE: 111, HALF_BRICK: 112, HALF_SANDSTONE: 113,
  SLOPE_WOOD: 114, SLOPE_STONE: 115, SLOPE_BRICK: 116, SLOPE_SANDSTONE: 117,
  SLOPE_WOOD_L: 118, SLOPE_STONE_L: 119, SLOPE_BRICK_L: 120, SLOPE_SANDSTONE_L: 121,
  ARCH_STONE: 122, ARCH_BRICK: 123,
  SANDSTONE: 124,

  // Leaves of other trees (ids 125 up); each drops itself.
  PINE_LEAVES: 125, PALM_LEAVES: 126, BIRCH_LEAVES: 127, AUTUMN_LEAVES: 128,
  // Flowers and a mushroom, to pick and put down again.
  DAISY: 129, POPPY: 130, BLUEBELL: 131, MUSHROOM: 132,
  // The Bamboo Forest: its bamboo, two more trees' leaves and its mossy turf.
  BAMBOO: 133, BLOSSOM_LEAVES: 134, MAPLE_LEAVES: 135, MOSS: 136,
  // The two conifers, each with its own wood (PINE_LEAVES is 125 above).
  PINE_WOOD: 137, SPRUCE_WOOD: 138, SPRUCE_LEAVES: 139, SNOWY_SPRUCE_LEAVES: 140,
  CACTUS: 141, PINE_SAPLING: 142, SPRUCE_SAPLING: 143,
  // East Asian building (ids 144-159), what the Bamboo Forest villages are made of.
  JADE_ROOF: 144, JADE_ROOF_L: 145, SLATE_ROOF: 146, SLATE_ROOF_L: 147,
  JADE_TILES: 148, SLATE_TILES: 149, JADE_EAVE: 150, SLATE_EAVE: 151, ROOF_RIDGE: 152,
  PLASTER: 153, PAPER_SCREEN: 154, PAPER_LANTERN: 155, STONE_LANTERN: 156,
  RED_POST: 157, RED_BRIDGE: 158, GARDEN_TREE: 159,

  // Everything made of wood, again in pine and spruce (ids 160 and 180 up); see WOODEN.
  PINE_PLANKS: 160, PINE_DOOR: 161, PINE_DOOR_TOP: 162, PINE_FENCE: 163, PINE_HALF: 164,
  PINE_SLOPE: 165, PINE_SLOPE_L: 166, PINE_PLATFORM: 167, PINE_LADDER: 168, PINE_TABLE: 169,
  PINE_CHAIR: 170, PINE_SHELF: 171, PINE_CHEST: 172, PINE_BED: 173, PINE_HOUSE_SIGN: 174,
  PINE_SIGN: 175,
  SPRUCE_PLANKS: 180, SPRUCE_DOOR: 181, SPRUCE_DOOR_TOP: 182, SPRUCE_FENCE: 183, SPRUCE_HALF: 184,
  SPRUCE_SLOPE: 185, SPRUCE_SLOPE_L: 186, SPRUCE_PLATFORM: 187, SPRUCE_LADDER: 188,
  SPRUCE_TABLE: 189, SPRUCE_CHAIR: 190, SPRUCE_SHELF: 191, SPRUCE_CHEST: 192, SPRUCE_BED: 193,
  SPRUCE_HOUSE_SIGN: 194, SPRUCE_SIGN: 195,

  // Only inside a shrine (ids 196 up): never carried, dug, built or saved.
  SHRINE_WALL: 196, SHRINE_DOOR: 197, SHRINE_VINE: 198, ROOT: 199, SHRINE_LEAVES: 200,
  // Ids 201 to 272 are birch, palm, maple and cherry: see TIMBER.

  // The wishing well's crank and bucket, and the stout post that holds its beam.
  WELL_BUCKET: 273, WELL_POST: 274,

  // The foot of a wide bed (ids 282 up; the other woods' are in TIMBER). Only
  // ever written beside its head, never carried. The head keeps the bed's id.
  SOFT_BED_FOOT: 289, GOLD_BED_FOOT: 290,

  // Inside a shrine only, like 196-200.
  SHRINE_LOG: 291, SHRINE_CRYSTAL: 292, SHRINE_LIFT: 293,

  // The Forest Stone, ids 294-302: see STONE_CELLS. Never carried.
  FOREST_STONE: 294,

  // Ids 303-348, kept in saves. 303-305 polished blocks, 306-308 their half
  // blocks, 309-311 their slopes (312-314 facing left), in the order of POLISHED.
  // 315-327 steps (328-340 facing left): the seven woods in TIMBER order, then
  // the six of STEP_MATS. 341-347 trap doors of the woods, 348 of iron.
  // The wooden ones are in TIMBER.
  POLISHED_STONE: 303, POLISHED_BRICK: 304, POLISHED_SANDSTONE: 305,
  HALF_POLISHED_STONE: 306, HALF_POLISHED_BRICK: 307, HALF_POLISHED_SANDSTONE: 308,
  SLOPE_POLISHED_STONE: 309, SLOPE_POLISHED_BRICK: 310, SLOPE_POLISHED_SANDSTONE: 311,
  SLOPE_POLISHED_STONE_L: 312, SLOPE_POLISHED_BRICK_L: 313, SLOPE_POLISHED_SANDSTONE_L: 314,
  STEPS_STONE: 322, STEPS_BRICK: 323, STEPS_SANDSTONE: 324,
  STEPS_POLISHED_STONE: 325, STEPS_POLISHED_BRICK: 326, STEPS_POLISHED_SANDSTONE: 327,
  STEPS_STONE_L: 335, STEPS_BRICK_L: 336, STEPS_SANDSTONE_L: 337,
  STEPS_POLISHED_STONE_L: 338, STEPS_POLISHED_BRICK_L: 339, STEPS_POLISHED_SANDSTONE_L: 340,
  IRON_TRAPDOOR: 348,
};

/**
 * One row for each wood, in the order the menus show them. Oak, pine and spruce
 * have their ids written in BLOCK; a later wood takes 18 in a row from `first`:
 * its log, the things in KINDS, its sapling. A new wood is a row here, its
 * colors in render/woodTones.js and its tree in world/flora.js. Ids and `wall`
 * numbers are kept in saves, so none may ever change.
 *
 * `leaves` say whose crown it is, `tree` what its sapling grows into, `color`
 * and `top` paint the planks, `log` the trunk, `map` the trunk on a map and
 * `back` the back wall. `fenceWall` is the number of its background fence and
 * `gate` the id of its Fence Gate (275 up, outside the 18 in a row), `foot` that of
 * the foot of its bed (282 up, the same way), `steps`, `stepsL` and `trap` those
 * of its steps and trap door (315 up, see BLOCK).
 */
export const TIMBER = {
  oak: { name: 'Oak', wall: 1, fenceWall: 17, gate: 275, foot: 282, steps: 315, stepsL: 328, trap: 341, leaves: ['LEAVES', 'AUTUMN_LEAVES'] },
  birch: { name: 'Birch', first: 201, wall: 13, fenceWall: 18, gate: 276, foot: 283, steps: 316, stepsL: 329, trap: 342, tree: 'birch', leaves: ['BIRCH_LEAVES'],
    color: '#ddc995', top: '#f2e4bc', log: ['#dedacb', '#f4f1e6'], map: 0xe4e0d0, back: '#a89468' },
  pine: { name: 'Pine', wall: 7, fenceWall: 19, gate: 277, foot: 284, steps: 317, stepsL: 330, trap: 343, tree: 'pine', leaves: ['PINE_LEAVES'],
    color: '#c66a32', top: '#e08a4a', log: ['#b4582a', '#d0743c'], map: 0xc86a30, back: '#8a4824' },
  spruce: { name: 'Spruce', wall: 8, fenceWall: 20, gate: 278, foot: 285, steps: 318, stepsL: 331, trap: 344, tree: 'spruce', leaves: ['SPRUCE_LEAVES', 'SNOWY_SPRUCE_LEAVES'],
    color: '#66493d', top: '#836455', log: ['#4a2e1c', '#5e3d26'], map: 0x3a2414, back: '#46332c' },
  palm: { name: 'Palm', first: 219, wall: 14, fenceWall: 21, gate: 279, foot: 286, steps: 319, stepsL: 332, trap: 345, tree: 'palm', leaves: ['PALM_LEAVES'],
    color: '#bda04e', top: '#d8c074', log: ['#a5895a', '#c2a672'], map: 0xb49660, back: '#7e6a34' },
  maple: { name: 'Maple', first: 237, wall: 15, fenceWall: 22, gate: 280, foot: 287, steps: 320, stepsL: 333, trap: 346, tree: 'redmaple', leaves: ['MAPLE_LEAVES'],
    color: '#a23c22', top: '#c2582e', log: ['#80776c', '#999086'], map: 0x8a8074, back: '#6e2a1a' },
  cherry: { name: 'Cherry', first: 255, wall: 16, fenceWall: 23, gate: 281, foot: 288, steps: 321, stepsL: 334, trap: 347, tree: 'blossom', leaves: ['BLOSSOM_LEAVES'],
    color: '#bc7474', top: '#d89694', log: ['#4e3034', '#684246'], map: 0x5a363c, back: '#80484c' },
};
const KINDS = ['PLANKS', 'DOOR', 'DOOR_TOP', 'FENCE', 'HALF', 'SLOPE', 'SLOPE_L', 'PLATFORM', 'LADDER', 'TABLE', 'CHAIR',
  'SHELF', 'CHEST', 'BED', 'HOUSE_SIGN', 'SIGN'];
for (const [wood, row] of Object.entries(TIMBER)) {
  if (!row.first) continue;
  ['WOOD', ...KINDS, 'SAPLING'].forEach((kind, i) => { BLOCK[wood.toUpperCase() + '_' + kind] = row.first + i; });
}
for (const [wood, row] of Object.entries(TIMBER)) {
  BLOCK[(wood === 'oak' ? '' : wood.toUpperCase() + '_') + 'FENCE_GATE'] = row.gate;
  BLOCK[(wood === 'oak' ? '' : wood.toUpperCase() + '_') + 'BED_FOOT'] = row.foot;
  BLOCK[(wood === 'oak' ? '' : wood.toUpperCase() + '_') + 'STEPS'] = row.steps;
  BLOCK[(wood === 'oak' ? '' : wood.toUpperCase() + '_') + 'STEPS_L'] = row.stepsL;
  BLOCK[(wood === 'oak' ? '' : wood.toUpperCase() + '_') + 'TRAPDOOR'] = row.trap;
}
/** The wooden things of each wood, by name, in the order of WOODEN. */
const NAMES = [...KINDS, 'FENCE_GATE', 'STEPS', 'STEPS_L', 'TRAPDOOR'];

/**
 * Length of every lookup table indexed by block id: past the largest id, with
 * room to spare. A world holds ids in 16 bits, so none may pass 65535. An id off
 * the end of a table reads as nothing: not clear, not rock, not natural.
 */
export const BLOCK_TABLE_SIZE = Math.max(2048, ...Object.values(BLOCK).map(id => id + 1));

/** The kinds of wood. Oak is the plain one, with the old ids and names. */
export const WOODS = Object.keys(TIMBER);
const ownId = (wood, kind) => BLOCK[wood === 'oak' ? kind : wood.toUpperCase() + '_' + kind];
/** The log of each wood's tree, and the sapling that grows one. */
export const LOG_OF = Object.fromEntries(WOODS.map(w => [w, ownId(w, 'WOOD')]));
export const SAPLING_OF = Object.fromEntries(WOODS.map(w => [w, ownId(w, 'SAPLING')]));
export const saplingItem = (wood) => (wood === 'oak' ? 'sapling' : 'sapling_' + wood);
/** Which wood's crown these leaves are, or null. */
export const woodOfLeaves = (id) => WOODS.find(w => TIMBER[w].leaves.some(k => BLOCK[k] === id)) || null;
/** Every wooden block, by its oak id. */
export const WOODEN = [BLOCK.PLANKS, BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.FENCE, BLOCK.HALF_WOOD, BLOCK.SLOPE_WOOD,
  BLOCK.SLOPE_WOOD_L, BLOCK.PLATFORM, BLOCK.LADDER, BLOCK.TABLE, BLOCK.CHAIR, BLOCK.SHELF, BLOCK.CHEST, BLOCK.BED,
  BLOCK.HOUSE_SIGN, BLOCK.SIGN, BLOCK.FENCE_GATE, BLOCK.STEPS, BLOCK.STEPS_L, BLOCK.TRAPDOOR];
const OAK_OF = new Map();
const WOOD_OF = new Map(WOODEN.map(id => [id, 'oak']));
const IN_WOOD = { oak: new Map(WOODEN.map(id => [id, id])) };
for (const wood of WOODS.slice(1)) {
  IN_WOOD[wood] = new Map();
  WOODEN.forEach((oak, i) => {
    const id = BLOCK[wood.toUpperCase() + '_' + NAMES[i]];
    IN_WOOD[wood].set(oak, id);
    OAK_OF.set(id, oak);
    WOOD_OF.set(id, wood);
  });
}
/** The oak block a pine or spruce one behaves as; anything else is itself. Ask this wherever any wood counts. */
export const oakOf = (id) => OAK_OF.get(id) ?? id;
/** Which wood, or null for a block that comes in one kind only. */
export const woodOf = (id) => WOOD_OF.get(id) || null;
/** The same thing in another wood. */
export const inWood = (id, wood) => IN_WOOD[wood]?.get(oakOf(id)) ?? id;
/** The other woods' ones of an oak block, if it has them. */
export const variantsOf = (id) => (WOOD_OF.get(id) === 'oak' ? WOODS.slice(1).map(w => IN_WOOD[w].get(id)) : []);

/** What the shapes are made of: name, full block, color, digging time. */
export const SHAPE_MATS = [
  { key: 'wood', name: 'Oak', from: BLOCK.PLANKS, color: '#c49a5a', top: '#d4aa6a', mine: 0.4 },
  { key: 'stone', name: 'Stone', from: BLOCK.STONE, color: '#7a7f88', top: '#8e949e', mine: 0.9 },
  { key: 'brick', name: 'Brick', from: BLOCK.BRICK, color: '#b05040', top: '#c06050', mine: 0.8 },
  { key: 'sandstone', name: 'Sandstone', from: BLOCK.SANDSTONE, color: '#d3b56c', top: '#e6cd8a', mine: 0.6 },
];

const masonry = (key, name, from, color, top, mine) => ({ key, name, from, color, top, mine });
/**
 * The smooth stones, each made from one plain block. `block` digs like the plain
 * one; its half block and slopes are painted from it. Found through these rows,
 * never by counting.
 */
export const POLISHED = [
  { ...masonry('polished_stone', 'Polished Stone', BLOCK.STONE, '#939aa8', '#c4cad6', 0.9),
    block: BLOCK.POLISHED_STONE, blockMine: 0.6, half: BLOCK.HALF_POLISHED_STONE,
    slope: BLOCK.SLOPE_POLISHED_STONE, slopeL: BLOCK.SLOPE_POLISHED_STONE_L },
  { ...masonry('polished_brick', 'Polished Brick', BLOCK.BRICK, '#bc4f40', '#e8968a', 0.8),
    block: BLOCK.POLISHED_BRICK, blockMine: 0.8, half: BLOCK.HALF_POLISHED_BRICK,
    slope: BLOCK.SLOPE_POLISHED_BRICK, slopeL: BLOCK.SLOPE_POLISHED_BRICK_L },
  { ...masonry('polished_sandstone', 'Polished Sandstone', BLOCK.SANDSTONE, '#e3c578', '#fae8b2', 0.6),
    block: BLOCK.POLISHED_SANDSTONE, blockMine: 0.6, half: BLOCK.HALF_POLISHED_SANDSTONE,
    slope: BLOCK.SLOPE_POLISHED_SANDSTONE, slopeL: BLOCK.SLOPE_POLISHED_SANDSTONE_L },
];
/** The steps that are not of a wood: what each is made of and painted from. */
export const STEP_MATS = [
  ...SHAPE_MATS.slice(1).map((m) => ({ ...m })),
  ...POLISHED.map(({ key, name, block, color, top, mine }) => masonry(key, name, block, color, top, mine)),
].map((m) => ({ ...m, steps: BLOCK['STEPS_' + m.key.toUpperCase()], stepsL: BLOCK['STEPS_' + m.key.toUpperCase() + '_L'] }));

/** The colors of wool and tile, each with the one thing that dyes it. */
export const COLORS = [
  { key: 'RED', name: 'Red', hex: '#c4544a', from: 'apple' },
  { key: 'ORANGE', name: 'Orange', hex: '#d9843a', from: 'carrot' },
  { key: 'YELLOW', name: 'Yellow', hex: '#e0bd4a', from: 'wheat' },
  { key: 'GREEN', name: 'Green', hex: '#5d9e4c', from: BLOCK.LEAVES },
  { key: 'BLUE', name: 'Blue', hex: '#4f86c4', from: BLOCK.COPPER },
  { key: 'PURPLE', name: 'Purple', hex: '#8a63b8', from: 'berries' },
  { key: 'WHITE', name: 'White', hex: '#e8e4da', from: BLOCK.SNOW },
  { key: 'BLACK', name: 'Black', hex: '#45414e', from: BLOCK.COAL },
];

/** Stained glass, each with the one thing that colors it. */
export const STAINED = [
  { key: 'RED', name: 'Red', hex: '#e0554a', from: 'apple' },
  { key: 'YELLOW', name: 'Yellow', hex: '#f2c838', from: 'wheat' },
  { key: 'GREEN', name: 'Green', hex: '#48b04e', from: BLOCK.LEAVES },
  { key: 'BLUE', name: 'Blue', hex: '#3f7fe0', from: BLOCK.COPPER },
];

/** `mine` is seconds by hand, except stone and ore: see ROCK_LEVEL in materials.js. */
export const BLOCK_META = {
  [BLOCK.AIR]:       { name: 'Air', solid: false, mine: 0, drops: null, color: null },
  [BLOCK.GRASS]:     { name: 'Grass', solid: true, mine: 0.35, drops: BLOCK.DIRT, color: '#5a9e3a', top: '#6fbf45' },
  [BLOCK.DIRT]:      { name: 'Dirt', solid: true, mine: 0.35, drops: BLOCK.DIRT, color: '#8b5a2b', top: '#9a6a3a' },
  [BLOCK.STONE]:     { name: 'Stone', solid: true, mine: 0.6, drops: BLOCK.STONE, color: '#7a7f88', top: '#8e949e' },
  [BLOCK.SAND]:      { name: 'Sand', solid: true, mine: 0.3, drops: BLOCK.SAND, color: '#e0c878', top: '#edd89a', gravity: true },
  [BLOCK.WOOD]:      { name: 'Oak Log', solid: true, mine: 0.55, drops: BLOCK.WOOD, color: '#8b5a2b', top: '#a06a38', face: '#6e4520' },
  [BLOCK.LEAVES]:    { name: 'Leaves', solid: false, mine: 0.2, drops: BLOCK.LEAVES, color: '#3d8c3a', top: '#4eaa48', alpha: 0.92, fruitChance: 0.12 },
  [BLOCK.COAL]:      { name: 'Coal Ore', solid: true, mine: 0.75, drops: BLOCK.COAL, color: '#3a3a3a', spark: '#1a1a1a' },
  [BLOCK.IRON]:      { name: 'Iron Ore', solid: true, mine: 1.75, drops: BLOCK.IRON, color: '#8a7a70', spark: '#d4a574' },
  [BLOCK.GOLD]:      { name: 'Gold Ore', solid: true, mine: 2.1, drops: BLOCK.GOLD, color: '#9a8a50', spark: '#ffd700' },
  // Molten. Not solid: you fall in and sink. mine:99 keeps it unmineable —
  // the way down is to quench it with water and mine the stone that leaves.
  [BLOCK.LAVA]:      { name: 'Lava', solid: false, mine: 99, drops: null, color: '#ff4500', top: '#ff6a00', hazard: true },
  // The single hardened layer capping the lava. Cooled, so it does not burn;
  // mineable, so breaking through it is the deliberate act that opens the
  // molten layers below. Glows faintly, which is the only light down there.
  [BLOCK.MAGMA]:     { name: 'Magma', solid: true, mine: 1.8, drops: BLOCK.MAGMA, color: '#4a1f18', top: '#6d2a1d', spark: '#ff6a00', light: 6 },
  [BLOCK.BEDROCK]:   { name: 'Bedrock', solid: true, mine: 99, drops: null, color: '#1a1a22' },
  [BLOCK.WATER]:     { name: 'Water', solid: false, mine: 0, drops: null, color: '#3a8fd4', alpha: 0.55, fluid: true },
  [BLOCK.SNOW]:      { name: 'Snow', solid: true, mine: 0.25, drops: BLOCK.SNOW, color: '#eef6ff', top: '#ffffff', gravity: true },
  [BLOCK.CLAY]:      { name: 'Clay', solid: true, mine: 0.4, drops: BLOCK.CLAY, color: '#a07868', top: '#b08878' },
  [BLOCK.LADDER]:    { name: 'Ladder', solid: false, mine: 0.2, drops: BLOCK.LADDER, color: '#c4a060', climb: true },
  [BLOCK.TORCH]:     { name: 'Torch', solid: false, mine: 0.1, drops: BLOCK.TORCH, color: '#ffcc44', light: 13 },
  [BLOCK.WORKBENCH]: { name: 'Workbench', solid: true, walkThrough: true, mine: 0.5, drops: BLOCK.WORKBENCH, color: '#a07040', top: '#c09050', interact: 'craft' },
  [BLOCK.PLANKS]:    { name: 'Oak Planks', solid: true, mine: 0.4, drops: BLOCK.PLANKS, color: '#c49a5a', top: '#d4aa6a' },
  [BLOCK.GLASS]:     { name: 'Glass', solid: true, mine: 0.25, drops: BLOCK.GLASS, color: '#a8d8ff', alpha: 0.45 },
  [BLOCK.BRICK]:     { name: 'Brick', solid: true, mine: 0.8, drops: BLOCK.BRICK, color: '#b05040', top: '#c06050' },
  [BLOCK.COPPER]:    { name: 'Copper Ore', solid: true, mine: 0.96, drops: BLOCK.COPPER, color: '#8a6a50', spark: '#e07a40' },
  [BLOCK.DOOR]:      { name: 'Door', solid: true, mine: 0.45, drops: BLOCK.DOOR, color: '#a07840', top: '#c09858', interact: 'door' },
  // The top half carries no drop of its own — the pair yields one door, and the
  // bottom half is the one that owns the open/closed state.
  [BLOCK.DOOR_TOP]:  { name: 'Door', solid: true, mine: 0.45, drops: null, color: '#a07840', top: '#c09858', interact: 'door' },
  // Floor furniture is `walkThrough`: you can walk past it and stand on top of
  // it, but it never blocks a doorway. A bed one tile from a gap used to wall
  // the gap off completely, and a chest in a corridor was a locked door you
  // could open but not pass.
  [BLOCK.BED]:       { name: 'Bed', solid: true, walkThrough: true, mine: 0.4, drops: BLOCK.BED, color: '#c45a6a', top: '#e87890', interact: 'bed' },
  [BLOCK.SOFT_BED]:  { name: 'Soft Bed', solid: true, walkThrough: true, mine: 0.4, drops: BLOCK.SOFT_BED, color: '#5a86c8', top: '#8ab4e8', interact: 'bed' },
  [BLOCK.GOLD_BED]:  { name: 'Gold Bed', solid: true, walkThrough: true, mine: 0.4, drops: BLOCK.GOLD_BED, color: '#d8a520', top: '#ffd85a', interact: 'bed' },
  // The other half of a wide bed. Breaking either half gives back the one bed.
  [BLOCK.BED_FOOT]:  { name: 'Bed', solid: true, walkThrough: true, mine: 0.4, drops: null, color: '#c45a6a', top: '#e87890', interact: 'bed' },
  [BLOCK.SOFT_BED_FOOT]: { name: 'Soft Bed', solid: true, walkThrough: true, mine: 0.4, drops: null, color: '#5a86c8', top: '#8ab4e8', interact: 'bed' },
  [BLOCK.GOLD_BED_FOOT]: { name: 'Gold Bed', solid: true, walkThrough: true, mine: 0.4, drops: null, color: '#d8a520', top: '#ffd85a', interact: 'bed' },
  [BLOCK.CHEST]:     { name: 'Chest', solid: true, walkThrough: true, mine: 0.5, drops: BLOCK.CHEST, color: '#b8863a', top: '#d4a04a', interact: 'chest' },
  [BLOCK.HEART_CRYSTAL]: { name: 'Heart Crystal', solid: false, mine: 0.6, drops: 'heart_crystal', color: '#ff5c9a', light: 11 },
  [BLOCK.FURNACE]:   { name: 'Furnace', solid: true, walkThrough: true, mine: 0.7, drops: BLOCK.FURNACE, color: '#5a5a62', top: '#6e6e78', interact: 'furnace', light: 4 },
  [BLOCK.PLATFORM]:  { name: 'Platform', solid: true, mine: 0.25, drops: BLOCK.PLATFORM, color: '#c4a060', top: '#d4b070', platform: true },
  // Walk in front of it or stand on it; animals and enemies cannot get past.
  [BLOCK.FENCE]:     { name: 'Fence', solid: true, walkThrough: true, mine: 0.4, drops: BLOCK.FENCE, color: '#bd8748', top: '#d9a865' },
  // A door one tile high in a fence: shut it stops everyone, as the fence stops animals.
  [BLOCK.FENCE_GATE]: { name: 'Fence Gate', solid: true, mine: 0.4, drops: BLOCK.FENCE_GATE, color: '#bd8748', top: '#d9a865', interact: 'door' },
  [BLOCK.CAMPFIRE]:  { name: 'Campfire', solid: false, mine: 0.3, drops: BLOCK.CAMPFIRE, color: '#8b4513', light: 10, interact: 'campfire' },
  // Never solid: a sign is a label, not a wall. Hangs on a wall, stands on the
  // ground, or sits above a door, and you walk straight through it.
  [BLOCK.SIGN]:      { name: 'Sign', solid: false, mine: 0.2, drops: BLOCK.SIGN, color: '#c9a063', top: '#dcb478', interact: 'sign' },
  /** Hangs from ceilings / platforms, or sits on the floor — brighter/farther than torch. */
  [BLOCK.LANTERN]:   { name: 'Lantern', solid: false, mine: 0.2, drops: BLOCK.LANTERN, color: '#ffc866', light: 14, hang: true },
};

// `decor` pieces are painted once into the ground picture. `thin` ones are not
// full blocks: light, rain and the cave backdrop pass them.
const decor = (id, name, color, mine, more) => {
  BLOCK_META[id] = { name, color, mine, drops: id, decor: true, solid: false, thin: true, ...more };
};
// Only the table is furniture to stand on; the rest is walked straight past.
decor(BLOCK.TABLE, 'Table', '#bd8748', 0.4, { solid: true, walkThrough: true });
decor(BLOCK.CHAIR, 'Chair', '#a8743c', 0.3);
decor(BLOCK.SHELF, 'Shelf', '#d9a865', 0.3, { mount: true });
decor(BLOCK.PLANT_POT, 'Plant Pot', '#c0704a', 0.2);
decor(BLOCK.BANNER, 'Banner', '#b8434a', 0.2, { mount: true });
decor(BLOCK.PICTURE, 'Picture Frame', '#d8a83c', 0.2, { mount: true });
decor(BLOCK.RUG, 'Rug', '#9c4f6a', 0.15);
decor(BLOCK.VINE, 'Vine', '#4f9a3e', 0.15, { climb: true });
decor(BLOCK.WALL_LAMP, 'Wall Lamp', '#ffbe55', 0.2, { mount: true, light: 13 });
decor(BLOCK.CANDLE, 'Candle', '#f4e8c8', 0.1, { light: 10 });
// Tap it to see what the room still needs.
decor(BLOCK.HOUSE_SIGN, 'House Sign', '#c9a063', 0.2, { mount: true, interact: 'house' });
decor(BLOCK.PILLAR, 'Pillar', '#b9bfc9', 0.8, { solid: true, thin: false });
// Its rope can be climbed: that is what gets a child from the ladder up over the rim.
decor(BLOCK.WELL_BUCKET, 'Well Bucket', '#a8763f', 0.3, { climb: true });
decor(BLOCK.WELL_POST, 'Well Post', '#7a5230', 0.4);
COLORS.forEach((c, i) => {
  decor(BLOCK.RED_WOOL + i, c.name + ' Wool', c.hex, 0.3, { solid: true, thin: false, cube: true });
  decor(BLOCK.RED_TILE + i, c.name + ' Tile', c.hex, 0.7, { solid: true, thin: false, cube: true });
});

STAINED.forEach((c, i) => {
  BLOCK_META[BLOCK.RED_GLASS + i] = { name: c.name + ' Glass', solid: true, mine: 0.25, drops: BLOCK.RED_GLASS + i, color: c.hex, alpha: 0.6 };
});

/** Workbench levels 1 to 3; the picture changes, the old one's recipes stay. */
export const BENCHES = [BLOCK.WORKBENCH, BLOCK.BENCH2, BLOCK.BENCH3];
BENCHES.slice(1).forEach((id, i) => {
  BLOCK_META[id] = { ...BLOCK_META[BLOCK.WORKBENCH], name: 'Level ' + (i + 2) + ' Workbench', drops: id };
});
/** 1, 2 or 3 for a workbench, 0 for anything else. */
export const benchLevel = (id) => BENCHES.indexOf(id) + 1;
export const isBench = (id) => benchLevel(id) > 0;
/** Clear or stained: light, sky and neighbors treat them alike. */
export const isGlass = (id) => id === BLOCK.GLASS || (id >= BLOCK.RED_GLASS && id <= BLOCK.BLUE_GLASS)
  || id === BLOCK.PAPER_SCREEN;

for (const [id, name, color, top] of [
  [BLOCK.PINE_LEAVES, 'Pine Leaves', '#678c30', '#80a840'],
  [BLOCK.SPRUCE_LEAVES, 'Spruce Leaves', '#215a56', '#2e706a'],
  [BLOCK.SNOWY_SPRUCE_LEAVES, 'Snowy Spruce Leaves', '#8fb8bc', '#e8f4f8'],
  [BLOCK.PALM_LEAVES, 'Palm Leaves', '#5aa83c', '#7cc44e'],
  [BLOCK.BIRCH_LEAVES, 'Birch Leaves', '#8cbc3e', '#aad455'],
  [BLOCK.AUTUMN_LEAVES, 'Autumn Leaves', '#d0762c', '#e89a38'],
  [BLOCK.BLOSSOM_LEAVES, 'Blossom', '#eea4c0', '#fac4d6'],
  [BLOCK.MAPLE_LEAVES, 'Red Maple Leaves', '#c03c30', '#dc5640'],
]) BLOCK_META[id] = { ...BLOCK_META[BLOCK.LEAVES], name, color, top, drops: id };
/** Any tree's leaves (cacti are made of the plain ones). */
const LEAF_IDS = new Set([BLOCK.LEAVES, BLOCK.PINE_LEAVES, BLOCK.PALM_LEAVES, BLOCK.BIRCH_LEAVES,
  BLOCK.AUTUMN_LEAVES, BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES, BLOCK.SPRUCE_LEAVES, BLOCK.SNOWY_SPRUCE_LEAVES]);
export const isLeaves = (id) => LEAF_IDS.has(id);
for (const wood of WOODS.slice(1)) {
  const { name, log: [color, top] } = TIMBER[wood];
  BLOCK_META[LOG_OF[wood]] = { ...BLOCK_META[BLOCK.WOOD], name: name + ' Log', color, top, face: color, drops: LOG_OF[wood] };
}
/** A trunk or log of any tree. */
export const LOG_IDS = Object.values(LOG_OF);
const LOGS = new Set(LOG_IDS);
export const isLog = (id) => LOGS.has(id);
// Walked through, with a prick; digging its foot brings the whole thing down.
decor(BLOCK.CACTUS, 'Cactus', '#3f9a48', 0.4);
// Walked through; digging its foot brings the whole stalk down.
decor(BLOCK.BAMBOO, 'Bamboo', '#8cbc48', 0.4);
BLOCK_META[BLOCK.MOSS] = { name: 'Moss', solid: true, mine: 0.35, drops: BLOCK.MOSS, color: '#4f8c3c', top: '#63a64a' };
/** Turf things grow on. */
export const isGrassy = (id) => id === BLOCK.GRASS || id === BLOCK.MOSS;
decor(BLOCK.DAISY, 'Daisy', '#f4f2e4', 0.1);
decor(BLOCK.POPPY, 'Poppy', '#e0483c', 0.1);
decor(BLOCK.BLUEBELL, 'Bluebell', '#6a82e0', 0.1);
decor(BLOCK.MUSHROOM, 'Mushroom', '#c8503c', 0.1);
export const isFlora = (id) => id >= BLOCK.DAISY && id <= BLOCK.MUSHROOM;

decor(BLOCK.LAMP_POST, 'Lamp Post', '#5a6478', 0.4);
decor(BLOCK.LAMP_TOP, 'Lamp Post', '#ffd46a', 0.4, { light: 14, drops: null });
// Land on it from above and it throws him back up.
decor(BLOCK.TRAMPOLINE, 'Trampoline', '#4f86c4', 0.3, { solid: true, walkThrough: true });
export const isLampPost = (id) => id === BLOCK.LAMP_POST || id === BLOCK.LAMP_TOP;
SHAPE_MATS.forEach((m, i) => {
  const block = (id, name, shape, drops) => {
    BLOCK_META[id] = { name, solid: true, shape, mine: m.mine, drops, color: m.color, top: m.top, mat: i };
  };
  block(BLOCK.HALF_WOOD + i, m.name + ' Half Block', 'half', BLOCK.HALF_WOOD + i);
  block(BLOCK.SLOPE_WOOD + i, m.name + ' Slope', 'up', BLOCK.SLOPE_WOOD + i);
  block(BLOCK.SLOPE_WOOD_L + i, m.name + ' Slope', 'down', BLOCK.SLOPE_WOOD + i);
});
// Only a picture under a ceiling or bridge: never in anyone's way.
for (const [id, name, mat] of [[BLOCK.ARCH_STONE, 'Stone Arch', 1], [BLOCK.ARCH_BRICK, 'Brick Arch', 2]]) {
  BLOCK_META[id] = { name, solid: false, thin: true, shape: 'arch', mat, mine: 0.5, drops: id, color: SHAPE_MATS[mat].top };
}
BLOCK_META[BLOCK.SANDSTONE] = { name: 'Sandstone', solid: true, mine: 0.6, drops: BLOCK.SANDSTONE, color: '#d3b56c', top: '#e6cd8a' };

for (const m of POLISHED) {
  BLOCK_META[m.block] = { name: m.name, solid: true, mine: m.blockMine, drops: m.block, color: m.color, top: m.top };
  const piece = (id, label, shape, drops, more) => {
    BLOCK_META[id] = { name: m.name + ' ' + label, solid: true, shape, mine: m.mine, drops, color: m.color, top: m.top,
      material: { name: m.name, from: m.block, color: m.color, top: m.top, mine: m.mine }, ...more };
  };
  piece(m.half, 'Half Block', 'half', m.half);
  piece(m.slope, 'Slope', 'up', m.slope, { left: m.slopeL });
  piece(m.slopeL, 'Slope', 'down', m.slope);
}
// Steps turn and face like slopes (shape 'up' or 'down'); `steps` gives the floor two treads.
for (const m of [{ ...SHAPE_MATS[0], steps: BLOCK.STEPS, stepsL: BLOCK.STEPS_L }, ...STEP_MATS]) {
  const piece = (id, shape, more) => {
    BLOCK_META[id] = { name: m.name + ' Steps', solid: true, shape, steps: true, mine: m.mine, drops: m.steps, color: m.color,
      top: m.top, material: { name: m.name, from: m.from, color: m.color, top: m.top, mine: m.mine }, ...more };
  };
  piece(m.steps, 'up', { left: m.stepsL });
  piece(m.stepsL, 'down');
}
// A hatch in a floor. Open and shut are kept the way a door's are.
BLOCK_META[BLOCK.TRAPDOOR] = { name: 'Oak Trap Door', solid: true, mine: 0.45, drops: BLOCK.TRAPDOOR,
  color: '#bd8748', top: '#d9a865', interact: 'door', trap: true };
BLOCK_META[BLOCK.IRON_TRAPDOOR] = { name: 'Iron Trap Door', solid: true, mine: 1.2, drops: BLOCK.IRON_TRAPDOOR,
  color: '#7d8796', top: '#c3cbd6', interact: 'door', trap: true };

/** A slope placed facing left is the other block; the item stays the same. */
export const faced = (id, facing) => (facing < 0 && BLOCK_META[id] && BLOCK_META[id].shape === 'up'
  ? BLOCK_META[id].left || id + 4 : id);

// Tiled roofs. `roof` is the colour of the glaze; the pictures are in render/eastArt.js.
for (const [roof, name, color, up, down, eave, tiles] of [
  ['jade', 'Jade', '#2f8a70', BLOCK.JADE_ROOF, BLOCK.JADE_ROOF_L, BLOCK.JADE_EAVE, BLOCK.JADE_TILES],
  ['slate', 'Slate', '#46536a', BLOCK.SLATE_ROOF, BLOCK.SLATE_ROOF_L, BLOCK.SLATE_EAVE, BLOCK.SLATE_TILES],
]) {
  const piece = (id, label, shape, drops, more) => {
    BLOCK_META[id] = { name: name + ' ' + label, solid: true, shape, mine: 0.6, drops, color, roof, ...more };
  };
  piece(up, 'Roof', 'up', up, { left: down });
  piece(down, 'Roof', 'down', up);
  piece(eave, 'Eave', 'half', eave, { eave: true });
  decor(tiles, name + ' Roof Tiles', color, 0.6, { solid: true, thin: false, cube: true, roof });
}
BLOCK_META[BLOCK.ROOF_RIDGE] = { name: 'Roof Ridge', solid: true, shape: 'half', mine: 0.6, drops: BLOCK.ROOF_RIDGE, color: '#2c3644', roof: 'ridge' };
decor(BLOCK.PLASTER, 'Plaster Wall Block', '#ece0c6', 0.5, { solid: true, thin: false, cube: true });
decor(BLOCK.PAPER_SCREEN, 'Paper Screen', '#f4ead2', 0.3, { solid: true, thin: false, cube: true });
decor(BLOCK.PAPER_LANTERN, 'Paper Lantern', '#e0433a', 0.2, { mount: true, light: 12 });
decor(BLOCK.STONE_LANTERN, 'Stone Lantern', '#a9b0ba', 0.6, { light: 9 });
decor(BLOCK.RED_POST, 'Red Post', '#b23a2e', 0.4);
// A half-height deck with its rail: up and over without a jump.
decor(BLOCK.RED_BRIDGE, 'Garden Bridge', '#c2412f', 0.3, { solid: true, shape: 'half', bridge: true });
decor(BLOCK.GARDEN_TREE, 'Garden Tree Trunk', '#6e4c3c', 0.5);
// Last, so each is a copy of the finished oak one: only the name, colors and ids differ.
for (const wood of WOODS.slice(1)) {
  const t = TIMBER[wood];
  const mine = (id) => inWood(id, wood);
  for (const oak of WOODEN) {
    const from = BLOCK_META[oak];
    const meta = { ...from, wood, name: t.name + ' ' + from.name.replace(/^Oak /, ''), color: t.color };
    if (from.top) meta.top = t.top;
    if (from.drops != null) meta.drops = mine(from.drops);
    if (from.shape) meta.material = { name: t.name, from: mine(BLOCK.PLANKS), color: t.color, top: t.top, mine: from.mine };
    BLOCK_META[mine(oak)] = meta;
  }
  BLOCK_META[mine(BLOCK.SLOPE_WOOD)].left = mine(BLOCK.SLOPE_WOOD_L);
  BLOCK_META[mine(BLOCK.STEPS)].left = mine(BLOCK.STEPS_L);
  const foot = BLOCK_META[BLOCK.BED_FOOT];
  BLOCK_META[ownId(wood, 'BED_FOOT')] = { ...foot, wood, name: t.name + ' ' + foot.name, color: t.color, top: t.top };
}

for (const [id, name, color, more] of [
  [BLOCK.SHRINE_WALL, 'Shrine Wall', '#54604f', { solid: true }],
  [BLOCK.SHRINE_DOOR, 'Shrine Door', '#c9a04a', { solid: true }],
  // Climbed, and light passes it, like the vine; the root is a floor to walk on.
  [BLOCK.SHRINE_VINE, 'Shrine Vine', '#5fbf4a', { solid: false, thin: true, climb: true }],
  [BLOCK.ROOT, 'Root', '#9a6b3a', { solid: true }],
  [BLOCK.SHRINE_LEAVES, 'Shrine Leaves', '#2f7a38', { solid: true }],
  [BLOCK.SHRINE_LOG, 'Shrine Log', '#8d5d34', { solid: true }],
  [BLOCK.SHRINE_CRYSTAL, 'Shrine Crystal', '#9fe6f0', { solid: true }],
  [BLOCK.SHRINE_LIFT, 'Lifting Root', '#a9743f', { solid: true }],
]) BLOCK_META[id] = { name, color, mine: 99, drops: null, ...more };

/**
 * The Forest Stone is 3 wide and 3 tall and its cells are FOREST_STONE + 0..8,
 * left to right, top row first. Walked past, never dug.
 */
export const STONE_CELLS = 9;
for (let i = 0; i < STONE_CELLS; i++) {
  BLOCK_META[BLOCK.FOREST_STONE + i] = {
    name: 'Forest Stone', solid: false, thin: true, mine: 99, drops: null, color: '#7d9a64', interact: 'foreststone',
  };
}
export const isForestStone = (id) => id >= BLOCK.FOREST_STONE && id < BLOCK.FOREST_STONE + STONE_CELLS;

export const isDecor = (id) => !!(BLOCK_META[id] && BLOCK_META[id].decor);
/** Not a full block, so it never makes a roof or blocks light. */
export const isThin = (id) => !!(BLOCK_META[id] && BLOCK_META[id].thin);
/** A colored block: square like planks, but with its own picture. */
export const isCube = (id) => !!(BLOCK_META[id] && BLOCK_META[id].cube);

const CROP_NAMES = {
  [BLOCK.CARROT_CROP]: 'Carrots', [BLOCK.WHEAT_CROP]: 'Wheat', [BLOCK.BERRY_CROP]: 'Berry Bush',
  [BLOCK.PUMPKIN_CROP]: 'Pumpkin', [BLOCK.SAPLING]: 'Sapling',
  ...Object.fromEntries(WOODS.slice(1).map(w => [SAPLING_OF[w], TIMBER[w].name + ' Sapling'])),
};
for (const id in CROP_NAMES) {
  BLOCK_META[id] = { name: CROP_NAMES[id], solid: false, mine: 0.25, drops: null, color: '#5cae3c' };
}

const SAPLINGS = new Set(Object.values(SAPLING_OF));

export function isCrop(id) {
  return (id >= BLOCK.CARROT_CROP && id <= BLOCK.SAPLING) || SAPLINGS.has(id);
}

export function isSapling(id) {
  return SAPLINGS.has(id);
}

/**
 * A portal is 2 wide and 3 tall and its cells are PORTAL + 0..5, left to right,
 * bottom row first. Never solid; only one of the six is ever carried.
 */
export const PORTAL_CELLS = 6;
for (let i = 0; i < PORTAL_CELLS; i++) {
  BLOCK_META[BLOCK.PORTAL + i] = {
    name: 'Portal', solid: false, mine: 0.8, drops: null, color: '#8a6ae0',
    light: 9, interact: 'portal',
  };
}

export function isPortal(id) {
  return id >= BLOCK.PORTAL && id < BLOCK.PORTAL + PORTAL_CELLS;
}

export const BIOME_NAMES = ['Forest', 'Desert', 'Snow', 'Plains', 'Meadow', 'Autumn Forest', 'Bamboo Forest'];
/** The one country other code asks for by number; see isBambooForest in world/land.js. */
export const BAMBOO_BIOME = 6;

export function isPlatform(id) {
  return id === BLOCK.PLATFORM || !!(BLOCK_META[id] && BLOCK_META[id].platform);
}

/**
 * Blocks you can walk straight through but still land on from above.
 *
 * Kept separate from `platform` on purpose: platforms skip the "needs support"
 * rule when placing, and furniture should still have to sit on something.
 */
export function isWalkThrough(id) {
  return !!(BLOCK_META[id] && BLOCK_META[id].walkThrough);
}

const BEDS = [...WOODS.map(w => [ownId(w, 'BED'), ownId(w, 'BED_FOOT')]),
  [BLOCK.SOFT_BED, BLOCK.SOFT_BED_FOOT], [BLOCK.GOLD_BED, BLOCK.GOLD_BED_FOOT]];
const FOOT_OF = new Map(BEDS);
const HEAD_OF = new Map(BEDS.map(([head, foot]) => [foot, head]));
/** Every foot tile: not a thing of its own, so never in a menu. */
export const BED_FEET = [...HEAD_OF.keys()];

/** A bed, or the head of a wide one: each bed has exactly one of these. */
export function isBed(id) {
  return oakOf(id) === BLOCK.BED || id === BLOCK.SOFT_BED || id === BLOCK.GOLD_BED;
}

/** The foot tile that goes with a bed, or null. */
export const footOf = (id) => FOOT_OF.get(id) ?? null;
/** The bed a foot tile belongs to, or null for anything else. */
export const headOf = (id) => HEAD_OF.get(id) ?? null;
export const isBedFoot = (id) => HEAD_OF.has(id);

export function isFence(id) {
  return oakOf(id) === BLOCK.FENCE;
}

export function isGate(id) {
  return oakOf(id) === BLOCK.FENCE_GATE;
}

export function isTrapDoor(id) {
  return !!(BLOCK_META[id] && BLOCK_META[id].trap);
}

export function isGravityBlock(id) {
  return !!(BLOCK_META[id] && BLOCK_META[id].gravity);
}

export function isBlockItem(id) {
  return typeof id === 'number' && id > 0 && BLOCK_META[id];
}

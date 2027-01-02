/**
 * Which family of sound each block makes when dug, broken, placed or walked on.
 * Pure. Every block must be named by a rule here: tests/sound.test.mjs checks
 * that none comes out null, so a new block cannot go quiet unnoticed.
 */
import {
  BLOCK, BLOCK_META, LOG_OF, WOODS, isGlass, isLeaves, isCrop, isFlora, isPortal, isForestStone, woodOf, isBed, isBedFoot,
} from '../content/blocks.js';
import { WALL, WALL_TYPES } from '../content/walls.js';

export const FAMILIES = ['grass', 'dirt', 'sand', 'stone', 'wood', 'leaves', 'snow', 'glass', 'metal', 'cloth', 'water'];

const table = new Map();
const put = (family, ...ids) => { for (const id of ids) table.set(id, family); };

put('water', BLOCK.WATER, BLOCK.LAVA);
put('grass', BLOCK.GRASS, BLOCK.MOSS);
put('dirt', BLOCK.DIRT, BLOCK.CLAY);
put('sand', BLOCK.SAND);
put('snow', BLOCK.SNOW);
put('stone', BLOCK.STONE, BLOCK.COAL, BLOCK.IRON, BLOCK.GOLD, BLOCK.COPPER, BLOCK.BEDROCK, BLOCK.MAGMA, BLOCK.BRICK,
  BLOCK.SANDSTONE, BLOCK.FURNACE, BLOCK.PILLAR, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK, BLOCK.PLANT_POT,
  BLOCK.JADE_ROOF, BLOCK.JADE_ROOF_L, BLOCK.SLATE_ROOF, BLOCK.SLATE_ROOF_L, BLOCK.JADE_TILES, BLOCK.SLATE_TILES,
  BLOCK.JADE_EAVE, BLOCK.SLATE_EAVE, BLOCK.ROOF_RIDGE, BLOCK.PLASTER, BLOCK.STONE_LANTERN,
  BLOCK.SHRINE_WALL, BLOCK.SHRINE_DOOR);
put('metal', BLOCK.LANTERN, BLOCK.WALL_LAMP, BLOCK.LAMP_POST, BLOCK.LAMP_TOP, BLOCK.IRON_TRAPDOOR);
put('glass', BLOCK.HEART_CRYSTAL, BLOCK.SHRINE_CRYSTAL);
put('cloth', BLOCK.RUG, BLOCK.BANNER, BLOCK.TRAMPOLINE, BLOCK.PAPER_LANTERN);
put('leaves', BLOCK.VINE, BLOCK.CACTUS, BLOCK.SHRINE_VINE, BLOCK.SHRINE_LEAVES);
put('wood', BLOCK.WORKBENCH, BLOCK.BENCH2, BLOCK.BENCH3, BLOCK.TORCH, BLOCK.CAMPFIRE, BLOCK.CANDLE, BLOCK.PICTURE,
  BLOCK.BAMBOO, BLOCK.RED_POST, BLOCK.RED_BRIDGE, BLOCK.GARDEN_TREE, BLOCK.WELL_BUCKET, BLOCK.WELL_POST,
  BLOCK.ROOT, BLOCK.SHRINE_LOG, BLOCK.SHRINE_LIFT, ...WOODS.map(w => LOG_OF[w]));
for (const [key, id] of Object.entries(BLOCK)) {
  if (/_WOOL$/.test(key)) put('cloth', id);
  else if (/_TILE$/.test(key)) put('stone', id);
}

/** The family of a block, or null for air and unknown ids. */
export function blockFamily(id) {
  if (table.has(id)) return table.get(id);
  // Any bed, and the foot of a wide one.
  if (isBed(id) || isBedFoot(id)) return 'cloth';
  if (isGlass(id)) return 'glass';
  if (isPortal(id)) return 'glass';
  if (isForestStone(id)) return 'stone';
  if (isLeaves(id) || isFlora(id) || isCrop(id)) return 'leaves';
  // A wooden thing in any wood: door, fence, chest, ladder and the rest.
  if (woodOf(id)) return 'wood';
  const name = BLOCK_META[id]?.name || '';
  // The shaped pieces: half blocks, slopes and steps of the smooth and plain stones.
  if (/(Stone|Brick|Sandstone) (Half Block|Slope|Steps)$/.test(name) || /^Polished /.test(name)) return 'stone';
  return null;
}

const WALL_SOUNDS = { [WALL.STONE]: 'stone', [WALL.BRICK]: 'stone', [WALL.MOON]: 'stone', [WALL.PLASTER]: 'stone',
  [WALL.GLASS]: 'glass', [WALL.SAND]: 'sand', [WALL.DIRT]: 'dirt', [WALL.SCREEN]: 'cloth' };

/** The family of a back wall, by its kind number. The rest are wooden. */
export const wallFamily = (kind) => (WALL_TYPES[kind] ? WALL_SOUNDS[kind] || 'wood' : null);

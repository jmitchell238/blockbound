/**
 * Back walls: a second layer behind the blocks (world.walls). The numbers are
 * what the save holds, so never renumber them; 0 means no wall.
 */
import { BLOCK, WOODS, TIMBER as WOOD_ROWS, inWood } from './blocks.js';

export const WALL = { NONE: 0, WOOD: 1, STONE: 2, BRICK: 3, GLASS: 4, SAND: 5, DIRT: 6, PINE: 7, SPRUCE: 8, PLASTER: 9, SCREEN: 10, TIMBER: 11, MOON: 12,
  // The other woods' numbers are in their rows: see TIMBER in blocks.js.
  ...Object.fromEntries(WOODS.slice(1).map(w => [w.toUpperCase(), WOOD_ROWS[w].wall])),
  // Background fences (17 to 23): FENCE is oak's, then FENCE_PINE and so on.
  ...Object.fromEntries(WOODS.map(w => [w === 'oak' ? 'FENCE' : 'FENCE_' + w.toUpperCase(), WOOD_ROWS[w].fenceWall])) };

/** kind -> item id, display name and the front block it is made from. */
export const WALL_TYPES = {
  [WALL.WOOD]:  { item: 'wall_wood', name: 'Oak Wall', from: BLOCK.PLANKS, color: '#7a5830' },
  [WALL.STONE]: { item: 'wall_stone', name: 'Stone Wall', from: BLOCK.STONE, color: '#5b616d' },
  [WALL.BRICK]: { item: 'wall_brick', name: 'Brick Wall', from: BLOCK.BRICK, color: '#7a3a31' },
  [WALL.GLASS]: { item: 'wall_glass', name: 'Glass Wall', from: BLOCK.GLASS, color: '#a8d8ff' },
  [WALL.SAND]:  { item: 'wall_sand', name: 'Sandstone Wall', from: BLOCK.SAND, color: '#a88f55' },
  [WALL.DIRT]:  { item: 'wall_dirt', name: 'Dirt Wall', from: BLOCK.DIRT, color: '#5c3d26' },
  ...Object.fromEntries(WOODS.slice(1).map(w => [WOOD_ROWS[w].wall, {
    item: 'wall_' + w, name: WOOD_ROWS[w].name + ' Wall', from: inWood(BLOCK.PLANKS, w), color: WOOD_ROWS[w].back,
  }])),
  [WALL.PLASTER]: { item: 'wall_plaster', name: 'Plaster Wall', from: BLOCK.PLASTER, color: '#d6c9ab' },
  [WALL.SCREEN]: { item: 'wall_screen', name: 'Screen Wall', from: BLOCK.PAPER_SCREEN, color: '#ded3b4' },
  [WALL.TIMBER]: { item: 'wall_timber', name: 'Timber Post Wall', from: BLOCK.SPRUCE_WOOD, color: '#b8a07c' },
  [WALL.MOON]: { item: 'wall_moon', name: 'Moon Window', from: BLOCK.RED_POST, color: '#c9b48e' },
  // A fence that stands behind: anyone walks in front of it, and it shuts nothing in.
  ...Object.fromEntries(WOODS.map(w => [WOOD_ROWS[w].fenceWall, {
    item: w === 'oak' ? 'wall_fence' : 'wall_fence_' + w, name: WOOD_ROWS[w].name + ' Back Fence',
    from: inWood(BLOCK.FENCE, w), color: WOOD_ROWS[w].back || '#8a6234', fence: true,
  }])),
};

export const isFenceWall = (kind) => !!(WALL_TYPES[kind] && WALL_TYPES[kind].fence);
/** The wall if it closes a room in; a background fence is open air, so 0. */
export const roomWall = (kind) => (isFenceWall(kind) ? 0 : kind);

export const WALL_ITEMS = Object.values(WALL_TYPES).map(t => t.item);

const KIND_OF = Object.fromEntries(Object.entries(WALL_TYPES).map(([k, t]) => [t.item, Number(k)]));

/** Wall kind an item puts up, or 0 when it is not a wall item. */
export const wallKind = (id) => (typeof id === 'string' && KIND_OF[id]) || 0;
export const isWallItem = (id) => wallKind(id) !== 0;

/**
 * Back walls: a second layer behind the blocks (world.walls). The numbers are
 * what the save holds, so never renumber them; 0 means no wall.
 */
import { BLOCK, inWood } from './blocks.js';

export const WALL = { NONE: 0, WOOD: 1, STONE: 2, BRICK: 3, GLASS: 4, SAND: 5, DIRT: 6, PINE: 7, SPRUCE: 8 };

/** kind -> item id, display name and the front block it is made from. */
export const WALL_TYPES = {
  [WALL.WOOD]:  { item: 'wall_wood', name: 'Wood Wall', from: BLOCK.PLANKS, color: '#7a5830' },
  [WALL.STONE]: { item: 'wall_stone', name: 'Stone Wall', from: BLOCK.STONE, color: '#5b616d' },
  [WALL.BRICK]: { item: 'wall_brick', name: 'Brick Wall', from: BLOCK.BRICK, color: '#7a3a31' },
  [WALL.GLASS]: { item: 'wall_glass', name: 'Glass Wall', from: BLOCK.GLASS, color: '#a8d8ff' },
  [WALL.SAND]:  { item: 'wall_sand', name: 'Sandstone Wall', from: BLOCK.SAND, color: '#a88f55' },
  [WALL.DIRT]:  { item: 'wall_dirt', name: 'Dirt Wall', from: BLOCK.DIRT, color: '#5c3d26' },
  [WALL.PINE]:  { item: 'wall_pine', name: 'Pine Wall', from: inWood(BLOCK.PLANKS, 'pine'), color: '#8a4824' },
  [WALL.SPRUCE]: { item: 'wall_spruce', name: 'Spruce Wall', from: inWood(BLOCK.PLANKS, 'spruce'), color: '#46332c' },
};

export const WALL_ITEMS = Object.values(WALL_TYPES).map(t => t.item);

const KIND_OF = Object.fromEntries(Object.entries(WALL_TYPES).map(([k, t]) => [t.item, Number(k)]));

/** Wall kind an item puts up, or 0 when it is not a wall item. */
export const wallKind = (id) => (typeof id === 'string' && KIND_OF[id]) || 0;
export const isWallItem = (id) => wallKind(id) !== 0;

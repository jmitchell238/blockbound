/** A little village in the East Asian style: a gate, three homes and their gardens. */
import { BLOCK, WALL, entry } from './kit.js';

const G = 'Bamboo Village';
const JADE = { up: BLOCK.JADE_ROOF, down: BLOCK.JADE_ROOF_L, eave: BLOCK.JADE_EAVE, tiles: BLOCK.JADE_TILES };
const SLATE = { up: BLOCK.SLATE_ROOF, down: BLOCK.SLATE_ROOF_L, eave: BLOCK.SLATE_EAVE, tiles: BLOCK.SLATE_TILES };

/** A tiled roof with upturned eaves, its eave row over l..r at row y. */
function roof(b, l, r, y, c, rows = 3) {
  b.set(l, y, c.eave); b.set(r, y, c.eave);
  b.row(l + 1, r - 1, y, c.tiles);
  let i = 1;
  for (; i < rows; i++) {
    b.set(l + i, y - i, c.up); b.set(r - i, y - i, c.down);
    b.row(l + i + 1, r - i - 1, y - i, c.tiles);
  }
  b.row(l + i + 1, r - i - 1, y - i, BLOCK.ROOF_RIDGE);
}

/** Walls x0..x1 with a door each side, plaster and timber behind, and a round window. */
function home(b, x0, x1, side = BLOCK.PLASTER) {
  b.shell(x0, x1, 0, 3, { side, base: BLOCK.SPRUCE_PLANKS, top: BLOCK.PLASTER, back: WALL.PLASTER });
  b.walls(x0 + 1, x0 + 1, -3, -1, WALL.TIMBER); b.walls(x1 - 1, x1 - 1, -3, -1, WALL.TIMBER);
  b.door(x0, 0, 'spruce', WALL.TIMBER); b.door(x1, 0, 'spruce', WALL.TIMBER);
  b.set(x0 - 1, -3, BLOCK.PAPER_LANTERN); b.set(x1 + 1, -3, BLOCK.PAPER_LANTERN);
}

/** Bed, table and chair along the floor of a home eight or more wide inside. */
function furnish(b, x) {
  b.bed(x, -1, BLOCK.SPRUCE_BED);
  b.set(x + 3, -1, BLOCK.SPRUCE_CHAIR); b.set(x + 4, -1, BLOCK.SPRUCE_TABLE); b.pot(x + 4, -2, BLOCK.BLOSSOM_LEAVES);
  b.lamp(x + 1, -3);
}

function village(b) {
  // the gate
  for (const x of [1, 4]) b.col(x, -3, -1, BLOCK.RED_POST);
  b.set(2, -3, BLOCK.PAPER_LANTERN); b.set(3, -3, BLOCK.PAPER_LANTERN);
  roof(b, 0, 5, -4, JADE, 1);
  b.row(0, 5, 0, BLOCK.SANDSTONE);
  // the first home
  home(b, 8, 17);
  roof(b, 6, 19, -4, SLATE);
  furnish(b, 9); b.set(15, -1, BLOCK.SPRUCE_CHEST); b.window(15, 15, -2, -2, WALL.MOON);
  // the tall home in the middle, with a room of screens upstairs
  home(b, 24, 33, BLOCK.RED_POST);
  b.col(24, -4, -3, BLOCK.PLASTER); b.col(33, -4, -3, BLOCK.PLASTER);
  roof(b, 22, 35, -4, JADE, 2);
  b.shell(25, 32, -6, 3, { side: BLOCK.PLASTER, base: BLOCK.PLASTER, top: BLOCK.PLASTER, back: WALL.SCREEN });
  b.ladder(31, -7, -1, 'spruce');
  roof(b, 23, 34, -10, JADE, 4);
  furnish(b, 25); b.window(30, 30, -2, -2, WALL.MOON);
  b.set(26, -7, BLOCK.SPRUCE_CHAIR); b.set(27, -7, BLOCK.SPRUCE_TABLE); b.set(28, -7, BLOCK.SPRUCE_CHAIR);
  b.set(27, -8, BLOCK.CANDLE); b.lamp(29, -8);
  // the third home
  home(b, 42, 51);
  roof(b, 40, 53, -4, SLATE);
  furnish(b, 43); b.set(49, -1, BLOCK.SPRUCE_CHEST); b.window(49, 49, -2, -2, WALL.MOON);
  // gardens: bamboo, lanterns, flowers and a fish pond
  const cane = (x, high) => b.col(x, -high, -1, BLOCK.BAMBOO);
  cane(-3, 6); cane(-2, 9);
  cane(20, 8); cane(21, 6); b.set(19, -1, BLOCK.STONE_LANTERN);
  b.row(19, 22, 0, BLOCK.MOSS);
  b.row(35, 40, 0, BLOCK.MOSS);
  b.row(36, 39, 0, BLOCK.WATER); b.row(35, 40, 1, BLOCK.STONE);
  b.set(35, -1, BLOCK.STONE_LANTERN); b.set(40, -1, BLOCK.STONE_LANTERN);
  b.row(54, 56, 0, BLOCK.MOSS);
  cane(55, 9); cane(56, 6); b.flowers(53, 54, -1);
}

export const BAMBOO = [
  entry({ id: 'bamboo-village', name: 'Bamboo Village', group: G, icon: '🎋', line: 'A gate, three homes and a fish pond' }, village),
];

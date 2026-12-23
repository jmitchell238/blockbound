/** Ten homes, from a straw hut to a mansion. A house floor replaces the turf, so the door is level with the grass. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Houses';
const FLOWERS = [BLOCK.POPPY, BLOCK.DAISY, BLOCK.BLUEBELL];

/** A dividing wall inside a house, with a doorway through it. */
function divide(b, x, floor, h, side, back = WALL.WOOD, wood = 'oak') {
  b.col(x, floor - h, floor - 1, side);
  b.door(x, floor, wood, back);
}

/** A chimney through a roof, from row y1 up to y0. */
function chimney(b, x, y0, y1, id = BLOCK.BRICK, cap = BLOCK.HALF_BRICK) {
  b.col(x, y0, y1, id);
  b.set(x, y0 - 1, cap);
}

function hut(b) {
  b.shell(1, 9, 0, 3, { side: BLOCK.WOOD, base: BLOCK.PLANKS, top: BLOCK.PLANKS });
  b.walls(1, 1, -3, -1, WALL.WOOD);
  b.walls(9, 9, -3, -1, WALL.WOOD);
  b.door(1, 0, 'oak', WALL.WOOD);
  b.door(9, 0, 'oak', WALL.WOOD);
  b.gable(0, 10, -5, 'sand');
  b.window(3, 4, -3, -2);
  b.set(2, -1, BLOCK.BED);
  b.set(4, -1, BLOCK.RUG);
  b.set(6, -1, BLOCK.TABLE);
  b.set(7, -1, BLOCK.CHAIR);
  b.set(8, -1, BLOCK.CHEST);
  b.set(7, -3, BLOCK.PICTURE);
  b.lamp(5, -3);
  b.set(-3, -1, BLOCK.CAMPFIRE);
  b.set(-4, -1, BLOCK.HALF_WOOD);
  b.set(-2, -1, BLOCK.HALF_WOOD);
  b.set(12, -1, BLOCK.WORKBENCH);
  b.flowers(13, 14, -1, FLOWERS);
}

function cottage(b) {
  b.shell(1, 12, 0, 4, { side: BLOCK.PLASTER, base: BLOCK.PLANKS, top: BLOCK.SPRUCE_PLANKS, back: WALL.PLASTER });
  b.door(1, 0, 'oak', WALL.PLASTER);
  b.door(12, 0, 'oak', WALL.PLASTER);
  b.gable(0, 13, -6, 'brick');
  chimney(b, 10, -13, -8);
  b.set(6, -8, BLOCK.YELLOW_GLASS); b.set(7, -8, BLOCK.YELLOW_GLASS);
  b.window(4, 5, -3, -2);
  b.window(8, 9, -3, -2);
  b.set(2, -1, BLOCK.SOFT_BED);
  b.set(3, -1, BLOCK.RUG);
  b.pot(4, -1, BLOCK.POPPY);
  b.set(5, -1, BLOCK.CHAIR);
  b.set(6, -1, BLOCK.TABLE);
  b.set(7, -1, BLOCK.CHAIR);
  b.set(9, -1, BLOCK.CHEST);
  b.set(11, -1, BLOCK.CAMPFIRE);
  b.col(10, -4, -3, BLOCK.BRICK);
  b.set(11, -3, BLOCK.HALF_BRICK);
  b.set(2, -3, BLOCK.PICTURE);
  b.set(3, -3, BLOCK.SHELF);
  b.lamp(6, -4);
  // front garden: path, picket fence and flowers
  b.row(-4, 0, 0, BLOCK.SANDSTONE);
  b.row(13, 15, 0, BLOCK.SANDSTONE);
  b.post(-4, -1);
  b.fence(16, 19, -1);
  b.flowers(17, 19, -1);
  b.tree(-8, 4, BLOCK.BIRCH_LEAVES);
  b.flowers(-6, -5, -1, FLOWERS);
  b.pot(-1, -1, BLOCK.BLUEBELL);
  b.pot(14, -1, BLOCK.DAISY);
}

function cabin(b) {
  const P = BLOCK.SPRUCE_PLANKS;
  const log = BLOCK.SPRUCE_WOOD;
  b.row(1, 19, 0, P);
  b.row(1, 19, -6, P);
  for (const x of [1, 2, 18, 19]) { b.col(x, -5, -1, log); b.walls(x, x, -5, -1, WALL.SPRUCE); }
  b.room(3, 17, 0, 5, WALL.PINE);
  for (const x of [1, 19]) { b.air(x, -1); b.air(x, -2); }
  b.door(2, 0, 'spruce', WALL.SPRUCE);
  b.door(18, 0, 'spruce', WALL.SPRUCE);
  b.gable(-1, 21, -7, 'spruce', 5);
  // stone chimney and hearth
  b.col(13, -5, -3, BLOCK.STONE); b.col(14, -5, -3, BLOCK.STONE);
  b.set(12, -3, BLOCK.HALF_STONE); b.set(15, -3, BLOCK.HALF_STONE);
  chimney(b, 13, -13, -7, BLOCK.STONE, BLOCK.HALF_STONE);
  chimney(b, 14, -13, -7, BLOCK.STONE, BLOCK.HALF_STONE);
  b.set(13, -1, BLOCK.CAMPFIRE); b.set(14, -1, BLOCK.CAMPFIRE);
  b.window(5, 6, -4, -2);
  b.window(9, 10, -4, -2);
  b.set(3, -1, BLOCK.SPRUCE_BED);
  b.set(5, -1, BLOCK.RUG);
  b.set(7, -1, BLOCK.SPRUCE_CHAIR);
  b.set(8, -1, BLOCK.SPRUCE_TABLE);
  b.set(9, -1, BLOCK.SPRUCE_TABLE);
  b.set(10, -1, BLOCK.SPRUCE_CHAIR);
  b.set(16, -1, BLOCK.SPRUCE_CHEST);
  b.set(17, -1, BLOCK.WORKBENCH);
  b.set(3, -3, BLOCK.SPRUCE_SHELF);
  b.set(8, -3, BLOCK.BANNER);
  b.set(16, -3, BLOCK.PICTURE);
  b.lamp(4, -4); b.lamp(11, -4); b.lamp(16, -4);
  // pines and a woodpile
  b.tree(-5, 6, BLOCK.PINE_LEAVES, BLOCK.PINE_WOOD, true);
  b.tree(26, 6, BLOCK.SPRUCE_LEAVES, log, true);
  b.row(21, 23, -1, inWood(BLOCK.HALF_WOOD, 'pine'));
  b.set(-1, -1, BLOCK.MUSHROOM);
  b.post(0, -1);
}

function brick(b) {
  const o = { side: BLOCK.BRICK, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER };
  b.shell(1, 19, 0, 4, o);
  b.shell(1, 19, -5, 4, o);
  b.door(1, 0, 'oak', WALL.PLASTER);
  b.door(19, 0, 'oak', WALL.PLASTER);
  divide(b, 10, 0, 4, BLOCK.BRICK, WALL.PLASTER);
  divide(b, 10, -5, 4, BLOCK.BRICK, WALL.PLASTER);
  b.ladder(18, -6, -1);
  b.gable(0, 20, -11, 'slate', 6);
  chimney(b, 4, -17, -12);
  chimney(b, 16, -17, -12);
  b.set(9, -13, BLOCK.BLUE_GLASS); b.set(10, -13, BLOCK.BLUE_GLASS); b.set(11, -13, BLOCK.BLUE_GLASS);
  // porch roofs over the doors
  b.set(0, -4, BLOCK.SLOPE_BRICK); b.set(20, -4, BLOCK.SLOPE_BRICK_L);
  for (const y of [-3, -8]) for (const x of [4, 14]) b.window(x, x + 1, y, y + 1);
  // living room
  b.set(3, -1, BLOCK.CHAIR); b.set(4, -1, BLOCK.TABLE); b.set(5, -1, BLOCK.CHAIR);
  b.set(7, -1, BLOCK.RUG); b.pot(9, -1, BLOCK.LEAVES);
  b.set(7, -3, BLOCK.PICTURE); b.lamp(2, -3); b.lamp(8, -3);
  // kitchen
  b.set(11, -1, BLOCK.FURNACE); b.set(12, -1, BLOCK.WORKBENCH);
  b.set(14, -1, BLOCK.TABLE); b.set(15, -1, BLOCK.CHAIR);
  b.set(16, -1, BLOCK.CHEST);
  b.set(12, -3, BLOCK.SHELF); b.lamp(13, -4);
  // bedrooms
  b.set(2, -6, BLOCK.BED); b.set(4, -6, BLOCK.RUG); b.set(7, -6, BLOCK.CHEST); b.pot(9, -6, BLOCK.DAISY);
  b.set(3, -8, BLOCK.SHELF); b.set(7, -8, BLOCK.BANNER); b.lamp(8, -8);
  b.set(12, -6, BLOCK.SOFT_BED); b.set(14, -6, BLOCK.RUG); b.set(16, -6, BLOCK.PLANT_POT);
  b.set(12, -8, BLOCK.PICTURE); b.lamp(17, -8);
  // garden
  b.row(-3, 0, 0, BLOCK.STONE); b.row(20, 23, 0, BLOCK.STONE);
  b.post(-4, -1); b.post(24, -1);
  b.fence(-9, -5, -1); b.fence(25, 29, -1);
  b.flowers(-8, -6, -1); b.flowers(26, 28, -1, FLOWERS);
  b.soft(-2, -1, BLOCK.LEAVES); b.soft(21, -1, BLOCK.LEAVES);
}

function farmhouse(b) {
  const o = { side: BLOCK.PLASTER, base: BLOCK.PLANKS, top: BLOCK.SPRUCE_PLANKS, back: WALL.PLASTER };
  b.shell(1, 19, 0, 4, o);
  // the barn-shaped roof: steep at the eaves, gentle at the top
  const tops = [-6, -8, -10, -11, -11, -12, -12, -13, -13, -13];
  for (let i = 0; i < 21; i++) {
    const j = Math.min(i, 20 - i);
    const top = j >= tops.length ? -14 : tops[j];
    b.col(i, top, -6, BLOCK.RED_TILE);
    const before = j === 0 ? -5 : tops[Math.min(j - 1, tops.length - 1)];
    if (top < before) b.set(i, top, i < 10 ? BLOCK.SLOPE_BRICK : BLOCK.SLOPE_BRICK_L);
  }
  b.set(10, -14, BLOCK.HALF_BRICK);
  // the loft bedroom under it
  b.room(4, 16, -5, 4, WALL.WOOD);
  b.door(1, 0, 'oak', WALL.PLASTER);
  b.door(19, 0, 'oak', WALL.PLASTER);
  b.ladder(16, -6, -1);
  b.set(9, -11, BLOCK.YELLOW_GLASS); b.set(10, -11, BLOCK.YELLOW_GLASS); b.set(11, -11, BLOCK.YELLOW_GLASS);
  b.window(4, 5, -3, -2); b.window(9, 11, -3, -2); b.window(14, 15, -3, -2);
  // kitchen and table
  b.set(2, -1, BLOCK.FURNACE); b.set(3, -1, BLOCK.WORKBENCH);
  b.set(7, -1, BLOCK.CHAIR); b.set(8, -1, BLOCK.TABLE); b.set(9, -1, BLOCK.TABLE); b.set(10, -1, BLOCK.TABLE); b.set(11, -1, BLOCK.CHAIR);
  b.set(14, -1, BLOCK.CHEST);
  b.set(3, -3, BLOCK.SHELF); b.set(12, -3, BLOCK.PICTURE);
  b.lamp(7, -4); b.lamp(13, -4);
  b.set(5, -6, BLOCK.BED); b.set(7, -6, BLOCK.RUG); b.set(8, -6, BLOCK.BED); b.set(12, -6, BLOCK.CHEST); b.pot(14, -6, BLOCK.DAISY);
  b.set(6, -8, BLOCK.PICTURE); b.lamp(10, -8); b.lamp(14, -8);
  // veranda
  b.col(-2, -3, -1, BLOCK.FENCE);
  b.row(-2, 0, -4, BLOCK.PLATFORM);
  b.row(-3, 0, 0, BLOCK.PLANKS);
  b.set(-1, -1, BLOCK.CHAIR);
  // fields and a scarecrow
  b.garden(22, 25, [BLOCK.WHEAT_CROP]);
  b.garden(26, 28, [BLOCK.CARROT_CROP]);
  b.set(30, -1, BLOCK.FENCE); b.set(30, -2, BLOCK.RED_WOOL); b.set(29, -2, BLOCK.FENCE); b.set(31, -2, BLOCK.FENCE);
  b.set(30, -3, BLOCK.YELLOW_WOOL); b.set(30, -4, inWood(BLOCK.HALF_WOOD, 'pine'));
  b.garden(32, 34, [BLOCK.PUMPKIN_CROP]);
  b.fence(35, 36, -1);
  b.tree(-7, 4, BLOCK.LEAVES);
}

function beach(b) {
  const P = BLOCK.PLANKS;
  // stilts and the deck they carry
  for (const x of [3, 9, 15, 21]) b.col(x, -4, -1, BLOCK.FENCE);
  b.row(2, 24, -5, P);
  // a ladder up from the sand at each end
  b.ladder(1, -6, -1);
  b.ladder(25, -6, -1);
  b.shell(6, 18, -5, 4, { side: BLOCK.WHITE_TILE, base: P, top: BLOCK.BLUE_TILE, back: WALL.PLASTER });
  b.door(6, -5, 'oak', WALL.PLASTER);
  b.door(18, -5, 'oak', WALL.PLASTER);
  b.gable(5, 19, -11, 'slate', 5);
  b.set(11, -13, BLOCK.BLUE_GLASS); b.set(12, -13, BLOCK.BLUE_GLASS); b.set(13, -13, BLOCK.BLUE_GLASS);
  b.window(8, 10, -8, -7); b.window(14, 16, -8, -7);
  b.set(7, -6, BLOCK.SOFT_BED); b.set(9, -6, BLOCK.RUG);
  b.set(11, -6, BLOCK.CHAIR); b.set(12, -6, BLOCK.TABLE); b.set(13, -6, BLOCK.CHAIR);
  b.set(16, -6, BLOCK.CHEST); b.pot(17, -6, BLOCK.PALM_LEAVES);
  b.set(12, -8, BLOCK.PICTURE); b.lamp(7, -8); b.lamp(17, -8);
  for (const x of [3, 4, 5, 19]) { b.set(x, -6, BLOCK.FENCE); b.air(x, -7); }
  // a striped sun umbrella at the end of the deck, clear of the roof
  b.col(23, -8, -6, BLOCK.FENCE);
  b.set(21, -9, BLOCK.RED_WOOL); b.set(22, -9, BLOCK.WHITE_WOOL); b.set(23, -9, BLOCK.RED_WOOL);
  b.set(24, -9, BLOCK.WHITE_WOOL); b.set(25, -9, BLOCK.RED_WOOL);
  b.set(22, -10, BLOCK.RED_WOOL); b.set(23, -10, BLOCK.WHITE_WOOL); b.set(24, -10, BLOCK.RED_WOOL);
  b.set(20, -6, BLOCK.CHAIR);
  b.lantern(11, -4); b.lantern(13, -4);
  // palms
  for (const [x, high] of [[-5, 6], [31, 5]]) {
    b.col(x, -high, -1, BLOCK.WOOD);
    const L = BLOCK.PALM_LEAVES;
    const top = -high - 1;
    for (let dx = -3; dx <= 3; dx++) b.soft(x + dx, top, L);
    for (let dx = -2; dx <= 2; dx++) if (dx) b.soft(x + dx, top - 1, L);
    for (const dx of [-4, -3, 3, 4]) b.soft(x + dx, top + 1, L);
    b.soft(x - 4, top + 2, L); b.soft(x + 4, top + 2, L);
  }
  b.set(-4, -1, BLOCK.DAISY);
  b.set(29, -1, BLOCK.MUSHROOM);
}

function modern(b) {
  const W = BLOCK.WHITE_TILE;
  const K = BLOCK.BLACK_TILE;
  b.shell(1, 19, 0, 4, { side: W, base: BLOCK.STONE, top: W, back: WALL.PLASTER });
  b.shell(9, 25, -5, 4, { side: W, base: W, top: K, back: WALL.PLASTER });
  b.col(1, -4, -3, BLOCK.GLASS);
  b.door(1, 0, 'spruce', WALL.PLASTER);
  b.col(19, -4, -3, BLOCK.GLASS);
  b.door(19, 0, 'spruce', WALL.PLASTER);
  b.door(9, -5, 'spruce', WALL.PLASTER);
  b.col(25, -9, -6, BLOCK.GLASS);
  b.row(9, 25, -10, K);
  b.ladder(17, -6, -1);
  // tall windows
  b.window(4, 7, -4, -1);
  b.window(11, 14, -4, -2);
  b.window(12, 16, -9, -7);
  b.window(19, 23, -9, -7);
  // living room
  b.set(3, -1, BLOCK.CHAIR); b.set(4, -1, BLOCK.TABLE);
  b.set(8, -1, BLOCK.RUG); b.set(9, -1, BLOCK.RUG); b.pot(10, -1, BLOCK.PALM_LEAVES);
  b.set(13, -1, BLOCK.TABLE); b.set(14, -1, BLOCK.CHAIR); b.set(15, -1, BLOCK.FURNACE);
  b.set(8, -3, BLOCK.PICTURE); b.lamp(2, -4); b.lamp(10, -3); b.lamp(16, -4);
  // bedroom upstairs
  b.set(11, -6, BLOCK.CHEST); b.set(19, -6, BLOCK.SOFT_BED); b.set(20, -6, BLOCK.RUG);
  b.set(22, -6, BLOCK.TABLE); b.set(23, -6, BLOCK.CHAIR); b.pot(24, -6, BLOCK.BIRCH_LEAVES);
  b.set(18, -8, BLOCK.PICTURE); b.lamp(10, -8); b.lamp(24, -8);
  // roof terrace over the living room
  for (let x = 1; x <= 8; x++) { b.set(x, -6, BLOCK.FENCE); b.air(x, -7); }
  b.set(3, -6, BLOCK.CHAIR); b.set(4, -6, BLOCK.TABLE); b.pot(2, -6, BLOCK.LEAVES); b.pot(7, -6, BLOCK.PINE_LEAVES);
  // rooftop plants
  for (const x of [11, 14, 20, 23]) b.set(x, -11, BLOCK.LEAVES);
  // the pool
  b.row(27, 34, 0, BLOCK.WATER); b.row(27, 34, 1, BLOCK.WATER);
  b.row(26, 35, 2, BLOCK.BLUE_TILE);
  b.col(26, 0, 1, BLOCK.BLUE_TILE); b.col(35, 0, 1, BLOCK.BLUE_TILE);
  b.row(20, 25, 0, BLOCK.WHITE_TILE);
  b.set(36, 0, BLOCK.WHITE_TILE); b.set(37, 0, BLOCK.WHITE_TILE);
  b.set(36, -1, BLOCK.CHAIR);
  b.post(-2, -1); b.row(-2, 0, 0, BLOCK.STONE);
  b.soft(21, -1, BLOCK.PINE_LEAVES); b.soft(22, -1, BLOCK.PINE_LEAVES);
}

/** Tiled roof with flying eaves over columns x0..x1, lowest at row y. */
function jadeRoof(b, x0, x1, y, rows) {
  b.set(x0, y, BLOCK.JADE_EAVE);
  b.set(x1, y, BLOCK.JADE_EAVE);
  b.row(x0 + 1, x1 - 1, y, BLOCK.JADE_TILES);
  b.gable(x0 + 1, x1 - 1, y - 1, 'jade', rows);
}

function gardenHouse(b) {
  const o = { side: BLOCK.RED_POST, base: BLOCK.SPRUCE_PLANKS, top: BLOCK.PLASTER, back: WALL.PLASTER };
  b.shell(3, 19, 0, 4, o);
  b.col(3, -4, -3, BLOCK.PLASTER); b.col(19, -4, -3, BLOCK.PLASTER);
  b.door(3, 0, 'spruce', WALL.TIMBER);
  b.door(19, 0, 'spruce', WALL.TIMBER);
  jadeRoof(b, 1, 21, -6, 2);
  // the little upper room under its own roof
  b.shell(6, 16, -8, 3, { side: BLOCK.PLASTER, base: BLOCK.PLASTER, top: BLOCK.PLASTER, back: WALL.SCREEN });
  b.ladder(8, -9, -1, 'spruce');
  jadeRoof(b, 4, 18, -12, 4);
  b.row(9, 13, -16, BLOCK.ROOF_RIDGE);
  b.walls(5, 5, -4, -1, WALL.TIMBER); b.walls(17, 17, -4, -1, WALL.TIMBER);
  b.window(6, 7, -3, -2, WALL.MOON); b.window(14, 15, -3, -2, WALL.MOON);
  b.set(4, -1, BLOCK.SPRUCE_BED); b.set(6, -1, BLOCK.RUG);
  b.set(10, -1, BLOCK.SPRUCE_CHAIR); b.set(11, -1, BLOCK.SPRUCE_TABLE); b.set(12, -1, BLOCK.SPRUCE_CHAIR);
  b.pot(15, -1, BLOCK.BLOSSOM_LEAVES); b.set(18, -1, BLOCK.SPRUCE_CHEST);
  b.set(11, -3, BLOCK.PICTURE); b.lamp(5, -4); b.lamp(14, -4);
  b.set(11, -9, BLOCK.SPRUCE_TABLE); b.set(12, -9, BLOCK.SPRUCE_CHAIR); b.set(14, -9, BLOCK.CANDLE); b.lamp(13, -10);
  b.set(1, -5, BLOCK.PAPER_LANTERN); b.set(21, -5, BLOCK.PAPER_LANTERN);
  // pond with a red bridge
  b.row(25, 32, 0, BLOCK.WATER); b.row(25, 32, 1, BLOCK.WATER);
  b.row(24, 33, 2, BLOCK.STONE); b.col(24, 0, 1, BLOCK.STONE); b.col(33, 0, 1, BLOCK.STONE);
  b.row(24, 33, -1, BLOCK.RED_BRIDGE);
  b.set(22, -1, BLOCK.STONE_LANTERN); b.set(34, -1, BLOCK.STONE_LANTERN);
  b.row(20, 23, 0, BLOCK.SANDSTONE);
  for (const [x, high] of [[35, 6], [36, 8], [38, 5]]) b.col(x, -high, -1, BLOCK.BAMBOO);
  b.tree(-4, 5, BLOCK.BLOSSOM_LEAVES);
  b.col(-8, -4, -1, BLOCK.BAMBOO); b.col(-7, -6, -1, BLOCK.BAMBOO);
  b.flowers(0, 1, -1, FLOWERS);
}

function manor(b) {
  const low = { side: BLOCK.STONE, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER };
  const high = { side: BLOCK.SPRUCE_PLANKS, base: BLOCK.PLANKS, top: BLOCK.SPRUCE_PLANKS, back: WALL.PLASTER };
  b.shell(1, 31, 0, 4, low);
  b.shell(1, 31, -5, 4, high);
  b.door(1, 0, 'spruce', WALL.PLASTER);
  b.door(31, 0, 'spruce', WALL.PLASTER);
  divide(b, 10, 0, 4, BLOCK.STONE, WALL.PLASTER, 'spruce');
  divide(b, 22, 0, 4, BLOCK.STONE, WALL.PLASTER, 'spruce');
  divide(b, 10, -5, 4, BLOCK.SPRUCE_PLANKS, WALL.PLASTER, 'spruce');
  divide(b, 22, -5, 4, BLOCK.SPRUCE_PLANKS, WALL.PLASTER, 'spruce');
  // the tower room in the middle
  b.shell(11, 21, -10, 4, high);
  b.fill(10, 10, -15, -13, BLOCK.SPRUCE_PLANKS);
  b.fill(22, 22, -15, -13, BLOCK.SPRUCE_PLANKS);
  b.ladder(20, -11, -1);
  b.gable(0, 11, -11, 'slate', 5);
  b.gable(21, 32, -11, 'slate', 5);
  b.gable(9, 23, -16, 'brick', 7);
  chimney(b, 4, -18, -12, BLOCK.STONE, BLOCK.HALF_STONE);
  chimney(b, 28, -18, -12, BLOCK.STONE, BLOCK.HALF_STONE);
  b.set(15, -18, BLOCK.YELLOW_GLASS); b.set(16, -18, BLOCK.YELLOW_GLASS); b.set(17, -18, BLOCK.YELLOW_GLASS);
  b.set(0, -5, BLOCK.HALF_STONE); b.set(32, -5, BLOCK.HALF_STONE);
  for (const y of [-3, -8]) for (const x of [4, 7, 13, 17, 25, 28]) b.window(x, x, y, y + 1);
  b.window(13, 14, -13, -12); b.window(17, 18, -13, -12);
  // dining room, hall, kitchen
  b.set(3, -1, BLOCK.CHAIR); b.set(4, -1, BLOCK.TABLE); b.set(5, -1, BLOCK.TABLE); b.set(6, -1, BLOCK.TABLE); b.set(7, -1, BLOCK.CHAIR);
  b.set(5, -3, BLOCK.CANDLE); b.set(5, -2, BLOCK.SHELF); b.lamp(2, -3); b.lamp(9, -3);
  b.set(13, -1, BLOCK.RUG); b.set(14, -1, BLOCK.RUG); b.set(15, -1, BLOCK.RUG); b.set(16, -1, BLOCK.RUG);
  b.pot(12, -1, BLOCK.PINE_LEAVES); b.pot(18, -1, BLOCK.PINE_LEAVES);
  b.set(15, -3, BLOCK.PICTURE); b.lantern(12, -4); b.lantern(19, -4);
  b.set(24, -1, BLOCK.FURNACE); b.set(25, -1, BLOCK.FURNACE); b.set(26, -1, BLOCK.WORKBENCH);
  b.set(28, -1, BLOCK.TABLE); b.set(29, -1, BLOCK.CHAIR); b.set(30, -1, BLOCK.CHEST);
  b.set(26, -3, BLOCK.SHELF); b.set(27, -3, BLOCK.SHELF); b.lamp(23, -3); b.lamp(30, -3);
  // bedrooms and library
  b.set(2, -6, BLOCK.SOFT_BED); b.set(4, -6, BLOCK.RUG); b.set(8, -6, BLOCK.CHEST);
  b.set(5, -8, BLOCK.PICTURE); b.lamp(2, -8); b.lamp(9, -8);
  for (const x of [11, 12, 13, 15, 16]) { b.set(x, -7, BLOCK.SHELF); b.set(x, -9, BLOCK.SHELF); }
  b.set(14, -6, BLOCK.CHAIR); b.set(15, -6, BLOCK.TABLE); b.set(16, -6, BLOCK.CHAIR); b.lamp(19, -8);
  b.set(24, -6, BLOCK.BED); b.set(27, -6, BLOCK.BED); b.set(29, -6, BLOCK.RUG); b.set(30, -6, BLOCK.CHEST);
  b.set(26, -8, BLOCK.BANNER); b.lamp(23, -8); b.lamp(30, -8);
  // the top room: a study under the big roof
  b.set(12, -11, BLOCK.CHEST); b.set(15, -11, BLOCK.TABLE); b.set(16, -11, BLOCK.CHAIR);
  b.pot(18, -11, BLOCK.POPPY); b.set(16, -13, BLOCK.BANNER); b.lamp(12, -13); b.lamp(19, -13);
  b.row(-3, 0, 0, BLOCK.STONE); b.row(32, 35, 0, BLOCK.STONE);
  b.post(-3, -1); b.post(35, -1);
  b.tree(-7, 4, BLOCK.PINE_LEAVES, BLOCK.PINE_WOOD, true);
  b.tree(39, 4, BLOCK.PINE_LEAVES, BLOCK.PINE_WOOD, true);
}

function mansion(b) {
  const o = { side: BLOCK.WHITE_TILE, base: BLOCK.SANDSTONE, top: BLOCK.SANDSTONE, back: WALL.PLASTER };
  // ground floor, five bays across
  b.shell(1, 43, 0, 4, o);
  // first floor
  b.shell(1, 43, -5, 4, o);
  // second floor, the middle only
  b.shell(11, 33, -10, 4, o);
  b.door(1, 0, 'oak', WALL.PLASTER);
  b.door(43, 0, 'oak', WALL.PLASTER);
  for (const x of [11, 33]) {
    divide(b, x, 0, 4, BLOCK.WHITE_TILE, WALL.PLASTER);
    divide(b, x, -5, 4, BLOCK.WHITE_TILE, WALL.PLASTER);
  }
  b.door(1, -5, 'oak', WALL.PLASTER);
  b.door(43, -5, 'oak', WALL.PLASTER);
  b.ladder(32, -11, -1);
  // roofs: the wings in blue, the middle in blue with a gold crown
  b.gable(0, 10, -11, 'slate', 5);
  b.gable(34, 44, -11, 'slate', 5);
  b.row(11, 33, -16, BLOCK.YELLOW_TILE);
  b.gable(13, 31, -17, 'slate', 6);
  b.row(19, 25, -22, BLOCK.YELLOW_TILE);
  b.flag(22, -23, BLOCK.RED_WOOL);
  b.set(21, -19, BLOCK.YELLOW_GLASS); b.set(22, -19, BLOCK.YELLOW_GLASS); b.set(23, -19, BLOCK.YELLOW_GLASS);
  chimney(b, 4, -17, -12); chimney(b, 40, -17, -12);
  b.row(1, 10, -10, BLOCK.YELLOW_TILE); b.row(34, 43, -10, BLOCK.YELLOW_TILE);
  // balconies with rails at each end, and the columns under them
  for (const [a, z] of [[-3, 0], [44, 47]]) {
    b.row(a, z, -5, BLOCK.SANDSTONE);
    for (let x = a; x <= z; x++) { b.set(x, -6, BLOCK.FENCE); b.air(x, -7); }
  }
  b.row(-3, 0, 0, BLOCK.SANDSTONE); b.row(44, 47, 0, BLOCK.SANDSTONE);
  for (const y of [-3, -8]) for (const x of [4, 8, 16, 21, 22, 27, 36, 40]) b.window(x, x, y, y + 1);
  for (const x of [15, 19, 25, 29]) b.window(x, x, -13, -12);
  // dining room (left), ballroom (middle), kitchen (right)
  for (let x = 4; x <= 8; x++) b.set(x, -1, BLOCK.TABLE);
  b.set(3, -1, BLOCK.CHAIR); b.set(9, -1, BLOCK.CHAIR); b.set(6, -3, BLOCK.PICTURE); b.lantern(4, -4); b.lantern(8, -4);
  for (let x = 17; x <= 27; x++) b.set(x, -1, BLOCK.RUG);
  b.pot(12, -1, BLOCK.PALM_LEAVES); b.pot(15, -1, BLOCK.PALM_LEAVES); b.pot(29, -1, BLOCK.PALM_LEAVES);
  for (const x of [14, 19, 25, 30]) b.lantern(x, -4);
  b.set(18, -3, BLOCK.BANNER); b.set(26, -3, BLOCK.BANNER);
  b.set(35, -1, BLOCK.FURNACE); b.set(36, -1, BLOCK.FURNACE); b.set(37, -1, BLOCK.WORKBENCH);
  b.set(39, -1, BLOCK.TABLE); b.set(40, -1, BLOCK.TABLE); b.set(41, -1, BLOCK.CHAIR); b.set(42, -1, BLOCK.CHEST);
  b.set(37, -3, BLOCK.SHELF); b.set(39, -3, BLOCK.SHELF); b.lamp(35, -4); b.lamp(42, -4);
  // bedrooms and the library
  b.set(3, -6, BLOCK.GOLD_BED); b.set(5, -6, BLOCK.RUG); b.set(9, -6, BLOCK.CHEST); b.set(6, -8, BLOCK.PICTURE); b.lamp(2, -8); b.lamp(10, -8);
  for (const x of [13, 14, 15, 17, 18, 19, 24, 25, 26]) { b.set(x, -7, BLOCK.SHELF); b.set(x, -9, BLOCK.SHELF); }
  b.set(21, -6, BLOCK.CHAIR); b.set(22, -6, BLOCK.TABLE); b.set(23, -6, BLOCK.CHAIR); b.set(29, -6, BLOCK.CHEST);
  b.lantern(16, -9); b.lantern(28, -9);
  b.set(36, -6, BLOCK.SOFT_BED); b.set(38, -6, BLOCK.RUG); b.pot(40, -6, BLOCK.BLUEBELL); b.set(41, -6, BLOCK.SOFT_BED);
  b.set(38, -8, BLOCK.PICTURE); b.lamp(34, -8); b.lamp(42, -8);
  // the playroom at the top
  b.set(14, -11, BLOCK.TRAMPOLINE); b.set(18, -11, BLOCK.CHAIR); b.set(19, -11, BLOCK.TABLE);
  b.set(23, -11, BLOCK.RUG); b.set(24, -11, BLOCK.RUG); b.set(27, -11, BLOCK.CHEST); b.pot(30, -11, BLOCK.POPPY);
  b.set(16, -13, BLOCK.BANNER); b.set(22, -13, BLOCK.PICTURE); b.lamp(12, -13); b.lamp(31, -13);
  // topiary by the doors
  for (const x of [-5, 49]) { b.col(x, -2, -1, BLOCK.WOOD); b.clump(x, -3.5, 1, 1, BLOCK.LEAVES); }
  b.post(-7, -1); b.post(51, -1);
}

export const HOUSES = [
  entry({ id: 'starter-hut', name: 'Starter Hut', group: G, icon: '🏚️', line: 'A straw roof, a bed and a campfire' }, hut),
  entry({ id: 'cosy-cottage', name: 'Cozy Cottage', group: G, icon: '🏠', line: 'White walls, red roof and a garden path' }, cottage),
  entry({ id: 'log-cabin', name: 'Log Cabin', group: G, icon: '🪵', line: 'Thick logs, a stone fireplace and pines' }, cabin),
  entry({ id: 'brick-house', name: 'Family Brick House', group: G, icon: '🏠', line: 'Two floors: living room, kitchen, bedrooms' }, brick),
  entry({ id: 'farmhouse', name: 'Farmhouse', group: G, icon: '🌾', line: 'A barn roof, a loft and a vegetable field' }, farmhouse),
  entry({ id: 'beach-house', name: 'Beach House', group: G, icon: '🏖️', line: 'On stilts, with steps, an umbrella and palms' }, beach),
  entry({ id: 'modern-house', name: 'Modern House', group: G, icon: '🏢', line: 'White and glass, a roof deck and a pool' }, modern),
  entry({ id: 'garden-house', name: 'Garden House', group: G, icon: '🏯', line: 'Jade roofs, a pond, a red bridge and bamboo' }, gardenHouse),
  entry({ id: 'manor', name: 'Manor House', group: G, icon: '🏡', line: 'Three wings, a library and a tower room' }, manor),
  entry({ id: 'mansion', name: 'Mansion', group: G, icon: '🏛️', line: 'A ballroom, balconies and a playroom' }, mansion),
];

/**
 * A town: every house the same height downstairs with a sandstone pavement and
 * a lamp, so they stand well side by side, and each its own color and emblem.
 */
import { BLOCK, WALL, entry } from './kit.js';

const G = 'Town';
const PAVE = BLOCK.SANDSTONE;

/** The pavement either side of a building over x0..x1, with a lamp at each end. */
function pavement(b, x0, x1) {
  b.row(x0 - 3, x0 - 1, 0, PAVE);
  b.row(x1 + 1, x1 + 3, 0, PAVE);
  b.post(x0 - 3, -1);
  b.post(x1 + 3, -1);
}

/** The front and back doors of a building. */
function doors(b, x0, x1, back, wood = 'oak') {
  b.door(x0, 0, wood, back);
  b.door(x1, 0, wood, back);
}

/** A name on the front, hung from the floor above. */
const nameboard = (b, x, y, text, wood = 'oak') => b.sign(x, y, text, wood);

function bakery(b) {
  const S = BLOCK.SANDSTONE;
  const o = { side: S, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER };
  b.shell(1, 17, 0, 4, o);
  b.shell(1, 17, -5, 3, o);
  doors(b, 1, 17, WALL.PLASTER);
  // striped awnings over the doors, and an orange roof
  b.awning(-1, 0, -4, BLOCK.ORANGE_WOOL); b.awning(18, 19, -4, BLOCK.ORANGE_WOOL);
  b.awning(1, 17, -5, BLOCK.ORANGE_WOOL);
  b.ladder(15, -6, -1);
  b.steps(0, 18, -9, BLOCK.ORANGE_TILE, 3);
  // a giant cupcake on top
  b.stamp(6, -18, [
    '...r...',
    '..ppp..',
    '.ppppp.',
    'ppppppp',
    'pwpwpwp',
    '.ysysy.',
    '.ysysy.',
  ], { r: BLOCK.RED_WOOL, p: BLOCK.BLOSSOM_LEAVES, w: BLOCK.WHITE_WOOL, y: BLOCK.YELLOW_WOOL, s: BLOCK.ORANGE_TILE });
  // the brick oven and its chimney
  b.fill(2, 4, -4, -3, BLOCK.BRICK);
  b.set(3, -3, BLOCK.HALF_BRICK);
  b.set(2, -1, BLOCK.FURNACE); b.set(3, -1, BLOCK.FURNACE); b.set(4, -1, BLOCK.FURNACE);
  b.col(2, -13, -6, BLOCK.BRICK); b.set(2, -14, BLOCK.HALF_BRICK);
  // flour, the counter, bread shelves and a table for customers
  b.set(6, -1, BLOCK.WHITE_WOOL);
  b.set(8, -1, BLOCK.TABLE); b.set(9, -1, BLOCK.TABLE); b.set(10, -1, BLOCK.TABLE);
  b.pot(8, -2, 'wheat'); b.set(10, -2, BLOCK.CANDLE);
  for (const x of [7, 8, 9, 10, 11]) b.set(x, -3, BLOCK.SHELF);
  b.set(12, -1, BLOCK.CHAIR); b.set(13, -1, BLOCK.TABLE); b.set(14, -1, BLOCK.CHAIR);
  nameboard(b, 13, -3, 'Bakery');
  b.window(13, 14, -3, -2);
  b.lantern(6, -4); b.lantern(12, -4);
  // the baker's room
  b.bed(3, -6); b.set(5, -6, BLOCK.RUG); b.set(7, -6, BLOCK.CHEST);
  b.set(9, -6, BLOCK.TABLE); b.set(10, -6, BLOCK.CHAIR); b.pot(12, -6, BLOCK.POPPY);
  b.window(5, 6, -7, -7); b.window(11, 12, -7, -7);
  b.lamp(8, -8); b.lamp(14, -8);
  pavement(b, 1, 17);
}

function shop(b) {
  const T = BLOCK.BLUE_TILE;
  const W = BLOCK.WHITE_TILE;
  const o = { side: T, base: BLOCK.PLANKS, top: W, back: WALL.PLASTER };
  b.shell(1, 17, 0, 4, o);
  b.shell(1, 17, -5, 3, o);
  doors(b, 1, 17, WALL.PLASTER);
  b.awning(-1, 19, -5, BLOCK.RED_WOOL);
  b.ladder(15, -6, -1);
  b.teeth(1, 17, -10, T);
  b.row(5, 13, -10, T);
  // a giant apple for the greengrocer
  b.stamp(5, -17, [
    '.....gg..',
    '....bg...',
    '.rrrbrrr.',
    'rwrrrrrrr',
    'rwrrrrrrr',
    '.rrrrrrr.',
    '..rrrrr..',
  ], { g: BLOCK.GREEN_WOOL, b: BLOCK.SPRUCE_PLANKS, r: BLOCK.RED_WOOL, w: BLOCK.WHITE_WOOL });
  // display window, shelves of goods and the counter
  b.window(3, 6, -3, -2);
  ['apple', 'carrot', 'pumpkin', 'berries'].forEach((item, i) => b.pot(3 + i, -1, item));
  for (const x of [8, 9, 10]) { b.set(x, -2, BLOCK.SHELF); b.set(x, -3, BLOCK.SHELF); }
  b.set(8, -1, BLOCK.RED_WOOL); b.set(9, -1, BLOCK.YELLOW_WOOL); b.set(10, -1, BLOCK.GREEN_WOOL);
  b.set(12, -1, BLOCK.TABLE); b.set(13, -1, BLOCK.TABLE); b.set(14, -1, BLOCK.CHAIR);
  b.pot(12, -2, 'wheat'); b.set(13, -2, BLOCK.CANDLE);
  nameboard(b, 13, -3, 'Shop');
  b.lantern(7, -4); b.lantern(11, -4); b.lamp(2, -3);
  // the stock room and the keeper's corner
  for (const x of [3, 4, 5]) b.set(x, -6, BLOCK.CHEST);
  b.set(3, -7, BLOCK.SHELF); b.set(4, -7, BLOCK.SHELF); b.set(5, -7, BLOCK.SHELF);
  b.bed(8, -6); b.set(10, -6, BLOCK.TABLE); b.set(11, -6, BLOCK.CHAIR); b.set(13, -6, BLOCK.RUG);
  b.window(8, 9, -8, -7); b.lamp(6, -8); b.lamp(12, -8);
  pavement(b, 1, 17);
}

function school(b) {
  const R = BLOCK.BRICK;
  const W = BLOCK.WHITE_TILE;
  b.shell(1, 25, 0, 5, { side: R, base: BLOCK.PLANKS, top: W, back: WALL.PLASTER });
  doors(b, 1, 25, WALL.PLASTER);
  b.divide(19, 0, 5, R, WALL.PLASTER);
  b.row(0, 26, -6, W);
  b.gable(0, 26, -7, 'slate', 5);
  // the bell tower with its flag
  b.fill(10, 16, -16, -11, R);
  b.row(9, 17, -12, W);
  b.stamp(12, -16, ['.y.', 'yyy', 'yyy', '.k.'], { y: BLOCK.YELLOW_TILE, k: BLOCK.BLACK_TILE });
  b.row(10, 16, -17, W);
  b.gable(9, 17, -18, 'slate');
  b.flag(13, -23, BLOCK.RED_WOOL);
  b.set(5, -8, BLOCK.YELLOW_GLASS); b.set(6, -8, BLOCK.YELLOW_GLASS);
  b.set(20, -8, BLOCK.YELLOW_GLASS); b.set(21, -8, BLOCK.YELLOW_GLASS);
  // the classroom: a green board, the teacher's desk and rows of little desks
  b.fill(3, 7, -4, -3, BLOCK.GREEN_WOOL);
  b.set(4, -1, BLOCK.TABLE); b.pot(4, -2, 'apple'); b.set(3, -1, BLOCK.CHAIR);
  // Each desk is on the board side of its chair, so the class faces the front.
  for (const x of [7, 10, 13, 16]) { b.set(x, -1, BLOCK.TABLE); b.set(x + 1, -1, BLOCK.CHAIR); }
  b.sign(9, -3, 'ABC 123');
  b.window(11, 12, -4, -2); b.window(15, 16, -4, -2);
  b.set(18, -3, BLOCK.PICTURE);
  b.lantern(9, -5); b.lantern(14, -5); b.lamp(2, -4);
  // the little library corner
  for (const y of [-1, -2, -3]) b.set(23, y, BLOCK.SHELF);
  b.set(20, -1, BLOCK.RUG); b.set(21, -1, BLOCK.CHAIR); b.set(22, -1, BLOCK.TABLE);
  b.set(21, -3, BLOCK.BANNER); b.lamp(22, -4);
  nameboard(b, 24, -3, 'School');
  pavement(b, 1, 25);
}

function library(b) {
  const S = BLOCK.SANDSTONE;
  const P = BLOCK.PILLAR;
  const o = { side: P, base: BLOCK.SPRUCE_PLANKS, top: S, back: WALL.WOOD };
  b.shell(2, 20, 0, 5, o);
  b.shell(2, 20, -6, 4, o);
  // a row of columns holds up a wide porch each end
  b.col(0, -10, -1, P); b.col(22, -10, -1, P);
  b.row(0, 22, -11, S);
  b.air(0, -1); b.air(0, -2); b.air(22, -1); b.air(22, -2);
  b.door(0, 0, 'spruce'); b.door(22, 0, 'spruce');
  b.set(1, -6, S); b.set(21, -6, S);
  doors(b, 2, 20, WALL.WOOD, 'spruce');
  b.ladder(18, -7, -1);
  // the green pediment, with a row of giant books on it
  b.steps(0, 22, -12, BLOCK.GREEN_TILE, 6, 2);
  b.stamp(6, -18, [
    '..bb..yy..',
    'rrwwggwwpp',
    'wwbbwwyyww',
    'rrbbggyypp',
    'rrbbggyypp',
    'rrwwggwwpp',
    'rrbbggyypp',
  ], { r: BLOCK.RED_WOOL, b: BLOCK.BLUE_WOOL, g: BLOCK.GREEN_WOOL, y: BLOCK.YELLOW_WOOL, p: BLOCK.PURPLE_WOOL, w: BLOCK.WHITE_WOOL });
  // tall shelves downstairs and up
  for (const x of [4, 5, 7, 8, 14, 15]) for (const y of [-1, -2, -3, -4]) b.set(x, y, BLOCK.SHELF);
  for (const x of [4, 5, 7, 8, 10, 11]) for (const y of [-7, -8, -9]) b.set(x, y, BLOCK.SHELF);
  b.set(11, -1, BLOCK.TABLE); b.set(10, -1, BLOCK.CHAIR); b.set(12, -1, BLOCK.CHAIR);
  b.set(11, -2, BLOCK.CANDLE);
  nameboard(b, 17, -3, 'Library', 'spruce');
  b.window(10, 12, -4, -3, WALL.MOON);
  for (const x of [3, 9, 13, 19]) b.lamp(x, -4);
  // the reading corner
  b.set(13, -7, BLOCK.RUG); b.set(14, -7, BLOCK.RUG); b.set(15, -7, BLOCK.RUG); b.set(16, -7, BLOCK.RUG);
  b.set(13, -7, BLOCK.CHAIR); b.set(14, -7, BLOCK.TABLE); b.set(14, -8, BLOCK.CANDLE); b.set(15, -7, BLOCK.CHAIR);
  b.pot(17, -7, BLOCK.LEAVES); b.set(16, -9, BLOCK.PICTURE);
  b.window(14, 15, -9, -8);
  // shade behind the porch columns
  for (const x of [1, 21]) b.walls(x, x, -10, -1, WALL.SAND);
  b.lamp(3, -9); b.lamp(13, -9); b.lamp(19, -9);
  pavement(b, 0, 22);
}

/** A tall arched window of colored glass set in a wall of a room. */
function stained(b, x, y, a, c) {
  b.stamp(x, y, ['.t.', 'aaa', 'ccc'], { t: c, a, c });
}

function chapel(b) {
  const W = BLOCK.WHITE_TILE;
  b.shell(1, 19, 0, 7, { side: W, base: PAVE, top: W, back: WALL.PLASTER });
  b.gable(0, 20, -9, 'slate', 7);
  // the bell tower
  const t = { side: W, base: PAVE, top: W, back: WALL.PLASTER };
  b.shell(19, 27, 0, 4, t);
  b.shell(19, 27, -5, 4, t);
  b.shell(19, 27, -10, 3, t);
  b.door(19, 0, 'spruce', WALL.PLASTER);
  b.door(1, 0, 'spruce', WALL.PLASTER);
  b.door(27, 0, 'spruce', WALL.PLASTER);
  b.ladder(25, -11, -1);
  // open belfry with a golden bell, spire and cross
  for (const x of [19, 27]) b.col(x, -17, -15, BLOCK.PILLAR);
  b.row(19, 27, -18, W);
  b.window(20, 26, -17, -15);
  b.stamp(22, -17, ['.y.', 'yyy', 'y.y'], { y: BLOCK.YELLOW_TILE });
  const top = b.spire(20, 26, -19, 'slate');
  b.set(23, top - 1, BLOCK.YELLOW_TILE); b.set(23, top - 2, BLOCK.YELLOW_TILE);
  b.set(22, top - 2, BLOCK.YELLOW_TILE); b.set(24, top - 2, BLOCK.YELLOW_TILE);
  b.set(23, top - 3, BLOCK.YELLOW_TILE);
  // colored glass: three tall windows, a round one in the gable, two in the tower
  stained(b, 4, -6, BLOCK.RED_GLASS, BLOCK.YELLOW_GLASS);
  stained(b, 9, -6, BLOCK.BLUE_GLASS, BLOCK.GREEN_GLASS);
  stained(b, 14, -6, BLOCK.RED_GLASS, BLOCK.YELLOW_GLASS);
  b.stamp(8, -14, ['.rrr.', 'bryrg', 'byyyg', 'brygg', '.bbg.'],
    { r: BLOCK.RED_GLASS, y: BLOCK.YELLOW_GLASS, b: BLOCK.BLUE_GLASS, g: BLOCK.GREEN_GLASS });
  // high enough in the tower to walk under
  b.stamp(22, -9, ['.r.', 'bbb'], { r: BLOCK.RED_GLASS, b: BLOCK.BLUE_GLASS });
  b.row(22, 24, -13, BLOCK.GREEN_GLASS);
  // benches facing the front, the lectern and candles
  for (const x of [4, 5, 7, 8, 10, 11, 13, 14]) b.set(x, -1, BLOCK.CHAIR);
  b.set(17, -1, BLOCK.TABLE); b.set(17, -2, BLOCK.CANDLE);
  b.pot(16, -1, BLOCK.DAISY); b.pot(3, -1, BLOCK.DAISY);
  b.set(12, -3, BLOCK.BANNER); b.set(7, -3, BLOCK.BANNER);
  for (const x of [3, 8, 13, 18]) b.lamp(x, -5);
  // the vestry and the ringing room
  b.set(21, -1, BLOCK.CHEST); b.set(23, -1, BLOCK.TABLE); b.set(24, -1, BLOCK.CHAIR); b.lamp(20, -3);
  b.set(21, -6, BLOCK.SHELF); b.set(21, -7, BLOCK.SHELF); b.lamp(26, -7);
  b.set(21, -11, BLOCK.CHEST); b.lamp(20, -12); b.lamp(26, -12);
  nameboard(b, 17, -4, 'Chapel', 'spruce');
  pavement(b, 1, 27);
  b.flowers(-1, -1, -1); b.flowers(29, 29, -1);
}

function fireStation(b) {
  const R = BLOCK.RED_TILE;
  const W = BLOCK.WHITE_TILE;
  const o = { side: BLOCK.BRICK, base: BLOCK.STONE, top: W, back: WALL.BRICK };
  // the hose tower
  b.shell(1, 7, 0, 4, o);
  b.shell(1, 7, -5, 4, o);
  b.shell(1, 7, -10, 4, o);
  // the crew's house
  b.shell(7, 15, 0, 4, o);
  b.shell(7, 15, -5, 4, o);
  doors(b, 1, 7, WALL.BRICK, 'spruce');
  b.door(15, 0, 'spruce', WALL.BRICK);
  b.door(7, -5, 'spruce', WALL.BRICK);
  b.ladder(3, -11, -1);
  b.crown(0, 8, -15, W);
  b.flag(4, -17, BLOCK.RED_WOOL);
  b.set(5, -16, W);
  b.row(8, 16, -10, R);
  b.teeth(9, 15, -11, R);
  b.set(8, -11, R);
  // the open garage with a hose reel and the red truck
  b.row(15, 28, -6, W);
  b.row(16, 28, -7, R);
  b.row(16, 28, -8, R);
  b.teeth(16, 28, -9, W);
  b.walls(16, 28, -5, -1, WALL.PLASTER);
  b.row(16, 28, 0, BLOCK.STONE);
  b.set(28, -5, W);
  // the truck: cab, windows, wheels, and a ladder up at either end
  b.stamp(18, -3, ['......rrr', 'rrrrrrggr', 'rkkyyrkkr'],
    { r: R, g: BLOCK.BLUE_GLASS, k: BLOCK.BLACK_WOOL, y: BLOCK.YELLOW_TILE });
  for (const x of [18, 19, 20, 21, 22, 23]) b.set(x, -3, BLOCK.LADDER);
  b.ladder(17, -3, -1);
  b.ladder(27, -3, -1);
  b.set(25, -4, BLOCK.PAPER_LANTERN);
  b.lantern(18, -5); b.lantern(25, -5);
  nameboard(b, 20, -5, 'Fire Station', 'spruce');
  // office downstairs, bunks upstairs
  b.set(9, -1, BLOCK.TABLE); b.set(10, -1, BLOCK.CHAIR); b.set(12, -1, BLOCK.CHEST); b.set(14, -1, BLOCK.WORKBENCH);
  b.set(10, -3, BLOCK.PICTURE); b.lamp(8, -3); b.lamp(13, -4);
  b.bed(9, -6); b.bed(11, -6); b.bed(13, -6);
  b.set(10, -8, BLOCK.BANNER); b.lamp(8, -8); b.lamp(14, -8);
  b.window(12, 13, -8, -7);
  b.set(5, -1, BLOCK.CHEST); b.lamp(5, -3); b.lamp(5, -8); b.lamp(5, -13);
  b.window(5, 5, -13, -12); b.window(5, 5, -8, -7);
  b.pot(5, -6, BLOCK.LEAVES); b.set(5, -11, BLOCK.TABLE);
  pavement(b, 1, 28);
}

function inn(b) {
  const P = BLOCK.PLASTER;
  const post = BLOCK.SPRUCE_WOOD;
  const beam = BLOCK.SPRUCE_PLANKS;
  const o = { side: post, base: beam, top: beam, back: WALL.PLASTER };
  b.shell(1, 25, 0, 4, o);
  b.shell(1, 25, -5, 3, o);
  b.shell(5, 21, -9, 3, o);
  doors(b, 1, 25, WALL.TIMBER, 'spruce');
  b.divide(17, 0, 4, P, WALL.PLASTER, 'spruce');
  for (const x of [9, 17]) b.divide(x, -5, 3, P, WALL.PLASTER, 'spruce');
  b.divide(13, -9, 3, P, WALL.PLASTER, 'spruce');
  b.ladder(23, -6, -1, 'spruce');
  b.ladder(19, -10, -6, 'spruce');
  // a deep spruce roof with a golden moon: beds for the night
  b.gable(0, 4, -9, 'spruce');
  b.gable(22, 26, -9, 'spruce');
  b.gable(4, 22, -13, 'spruce', 6);
  // the nooks under the eaves
  b.set(4, -10, BLOCK.SPRUCE_PLANKS); b.set(22, -10, BLOCK.SPRUCE_PLANKS);
  b.stamp(11, -18, ['.yy.', 'yy..', 'yy..', 'yy..', '.yy.'], { y: BLOCK.YELLOW_TILE });
  b.chimney(7, -21, -16, BLOCK.STONE, BLOCK.HALF_STONE);
  for (const x of [5, 9, 13, 21]) b.walls(x, x, -4, -1, WALL.TIMBER);
  // the dining room and the kitchen
  for (const x of [5, 12]) { b.set(x, -1, BLOCK.CHAIR); b.row(x + 1, x + 3, -1, BLOCK.TABLE); b.set(x + 4, -1, BLOCK.CHAIR); }
  b.set(7, -2, BLOCK.CANDLE); b.set(14, -2, BLOCK.CANDLE);
  b.window(3, 4, -3, -2, WALL.GLASS); b.window(10, 11, -3, -2, WALL.GLASS);
  b.set(19, -1, BLOCK.FURNACE); b.set(20, -1, BLOCK.FURNACE); b.set(21, -1, BLOCK.TABLE); b.set(22, -1, BLOCK.CHAIR);
  b.set(19, -3, BLOCK.SHELF); b.set(20, -3, BLOCK.SHELF); b.set(21, -3, BLOCK.SHELF);
  b.lamp(2, -3); b.lantern(8, -4); b.lantern(15, -4); b.lamp(24, -3);
  nameboard(b, 3, -4, 'The Sleepy Moon', 'spruce');
  // five bedrooms
  const bedroom = (x, floor, bed) => {
    b.bed(x, floor - 1, bed); b.set(x + 2, floor - 1, BLOCK.RUG); b.set(x + 4, floor - 1, BLOCK.CHEST);
    b.set(x + 1, floor - 3, BLOCK.PICTURE); b.lamp(x + 3, floor - 3);
  };
  bedroom(3, -5, BLOCK.BED);
  bedroom(11, -5, BLOCK.SOFT_BED);
  bedroom(20, -5, BLOCK.BED);
  bedroom(6, -9, BLOCK.SOFT_BED);
  bedroom(14, -9, BLOCK.BED);
  pavement(b, 1, 25);
  b.set(0, -4, BLOCK.PAPER_LANTERN); b.set(26, -4, BLOCK.PAPER_LANTERN);
}

/** One open stall: two posts, a striped canopy, a counter and its goods. */
function stall(b, x, color, name, goods) {
  for (const c of [x, x + 8]) b.col(c, -4, -1, BLOCK.WELL_POST);
  b.awning(x - 1, x + 9, -5, color);
  b.awning(x, x + 8, -6, color);
  b.awning(x + 2, x + 6, -7, color);
  b.walls(x + 1, x + 7, -4, -1, WALL.WOOD);
  b.row(x + 2, x + 5, -1, BLOCK.TABLE);
  goods.forEach((item, i) => b.pot(x + 2 + i, -2, item));
  b.set(x + 1, -1, BLOCK.CHEST);
  b.set(x + 7, -1, BLOCK.CHAIR);
  b.turn(x + 7, -1);
  b.set(x + 2, -3, BLOCK.SHELF); b.set(x + 6, -3, BLOCK.SHELF);
  b.sign(x + 4, -4, name);
  b.lantern(x + 1, -4); b.lantern(x + 7, -4);
  b.row(x, x + 8, 0, PAVE);
}

function market(b) {
  stall(b, 0, BLOCK.RED_WOOL, 'Fruit', ['apple', 'berries', 'apple', 'pumpkin']);
  stall(b, 13, BLOCK.BLUE_WOOL, 'Cloth', [BLOCK.LEAVES, 'sapling_pine', 'sapling', BLOCK.LEAVES]);
  stall(b, 26, BLOCK.GREEN_WOOL, 'Vegetables', ['carrot', 'wheat', 'pumpkin', 'carrot']);
  // bolts of cloth and crates of produce beside their stalls
  b.stamp(21, -2, ['p', 'y'], { p: BLOCK.PURPLE_WOOL, y: BLOCK.YELLOW_WOOL });
  b.set(9, -1, BLOCK.ORANGE_WOOL); b.set(35, -1, BLOCK.ORANGE_WOOL);
  b.row(9, 12, 0, PAVE); b.row(22, 25, 0, PAVE);
  pavement(b, 0, 34);
}

function townGate(b) {
  const S = BLOCK.STONE;
  const o = { side: S, base: S, top: S, back: WALL.STONE };
  for (const x of [0, 20]) {
    b.shell(x, x + 8, 0, 4, o);
    b.shell(x, x + 8, -5, 4, o);
    b.shell(x, x + 8, -10, 4, o);
  }
  // the room over the road
  b.shell(8, 20, -5, 4, o);
  for (const x of [0, 8, 20, 28]) b.openDoor(x, 0, 'spruce', WALL.STONE);
  for (const x of [8, 20]) { b.door(x, -5, 'spruce', WALL.STONE); b.door(x, -10, 'spruce', WALL.STONE); }
  b.ladder(2, -11, -1);
  b.ladder(26, -11, -1);
  // the way through: stone underfoot, an arch and the raised gate
  b.row(9, 19, 0, BLOCK.SANDSTONE);
  b.set(9, -4, BLOCK.ARCH_STONE); b.set(19, -4, BLOCK.ARCH_STONE);
  for (let x = 10; x <= 18; x++) b.set(x, -4, BLOCK.FENCE);
  b.crown(9, 19, -11, S);
  // under the shield, and a stone back to the way through
  b.set(12, -12, S); b.set(16, -12, S);
  b.walls(9, 19, -4, -1, WALL.STONE);
  // pointed roofs and flags on the towers
  for (const x of [0, 20]) {
    b.row(x - 1, x + 9, -15, S);
    b.gable(x - 1, x + 9, -16, 'brick');
    b.set(x + 4, -21, BLOCK.BRICK); b.flag(x + 4, -22, BLOCK.BLUE_WOOL);
  }
  // a golden shield over the gate
  b.stamp(12, -16, ['rrrrr', 'ryyyr', 'ryryr', '.ryr.', '..r..'], { r: BLOCK.RED_TILE, y: BLOCK.YELLOW_TILE });
  b.row(12, 16, -11, S);
  for (const x of [4, 24]) for (const y of [-3, -8, -13]) b.window(x, x, y, y + 1);
  for (const x of [11, 12, 16, 17]) b.window(x, x, -8, -7);
  // guard rooms
  b.set(5, -1, BLOCK.TABLE); b.set(6, -1, BLOCK.CHAIR); b.set(22, -1, BLOCK.CHAIR); b.set(23, -1, BLOCK.TABLE);
  for (const x of [3, 25]) { b.lamp(x, -3); b.lamp(x, -8); b.lamp(x, -13); }
  b.bed(4, -6); b.set(6, -6, BLOCK.CHEST); b.bed(24, -6); b.set(22, -6, BLOCK.CHEST);
  b.set(12, -6, BLOCK.TABLE); b.set(13, -6, BLOCK.CHAIR); b.set(16, -6, BLOCK.WORKBENCH);
  b.set(14, -8, BLOCK.BANNER); b.lamp(10, -8); b.lamp(18, -8);
  b.set(5, -11, BLOCK.CHEST); b.set(23, -11, BLOCK.CHEST);
  b.sign(14, -3, 'Welcome');
  b.lantern(11, -3); b.lantern(17, -3);
  pavement(b, 0, 28);
}

export const TOWN = [
  entry({ id: 'bakery', name: 'Bakery', group: G, icon: '🧁', line: 'A giant cupcake, ovens and bread shelves' }, bakery),
  entry({ id: 'shop', name: 'Shop', group: G, icon: '🍏', line: 'A giant apple, awnings and full shelves' }, shop),
  entry({ id: 'school', name: 'School', group: G, icon: '🏫', line: 'Desks, a green board and the school bell' }, school),
  entry({ id: 'library', name: 'Library', group: G, icon: '📚', line: 'Columns, tall bookshelves, a cozy corner' }, library),
  entry({ id: 'chapel', name: 'Chapel', group: G, icon: '⛪', line: 'Colored glass, benches and a bell tower' }, chapel),
  entry({ id: 'fire-station', name: 'Fire Station', group: G, icon: '🚒', line: 'A red truck, bunk beds and a hose tower' }, fireStation),
  entry({ id: 'inn', name: 'Inn', group: G, icon: '🌙', line: 'A dining room and five cozy bedrooms' }, inn),
  entry({ id: 'market-stalls', name: 'Market Stalls', group: G, icon: '🧺', line: 'Fruit, cloth and vegetable stalls', outdoor: true }, market),
  entry({ id: 'town-gate', name: 'Town Gate', group: G, icon: '🚪', line: 'Walk through and climb both towers' }, townGate),
];

/** Things to play on and splash in. Water is always level with its edge, so he can get out. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Fun & Play';
const WOOL = (c) => BLOCK[c + '_WOOL'];
const RAINBOW = ['RED', 'ORANGE', 'YELLOW', 'GREEN', 'BLUE', 'PURPLE'].map(WOOL);

/** A dug pool: water down to each column's depth in a tiled box, level with the turf. */
function basin(b, x0, depths, tile) {
  const deep = Math.max(...depths);
  b.fill(x0 - 1, x0 + depths.length, 1, deep, tile);
  b.set(x0 - 1, 0, BLOCK.WHITE_TILE);
  b.set(x0 + depths.length, 0, BLOCK.WHITE_TILE);
  depths.forEach((d, i) => b.fill(x0 + i, x0 + i, 0, d - 1, BLOCK.WATER));
  depths.forEach((d, i) => b.set(x0 + i, d, tile));
}

/** A lounger: a sloped back and a low seat. */
function lounger(b, x) {
  b.set(x, -1, inWood(BLOCK.SLOPE_WOOD_L, 'birch'));
  b.set(x + 1, -1, inWood(BLOCK.HALF_WOOD, 'birch'));
}

function playground(b) {
  const T = BLOCK.BLUE_TILE;
  b.walls(0, 48, -1, -1, WALL.FENCE_BIRCH);
  // the slide tower, with a den under its deck
  b.row(3, 7, -6, T);
  for (const x of [3, 7]) b.col(x, -5, -3, T);
  b.walls(3, 7, -5, -1, WALL.PINE);
  b.set(5, -1, BLOCK.TABLE); b.set(4, -1, BLOCK.CHAIR); b.set(6, -1, BLOCK.CHAIR);
  b.lantern(5, -5);
  b.ladder(2, -7, -1);
  // a little pointed hat over the top, held on a back wall
  b.walls(3, 7, -9, -7, WALL.PLASTER);
  b.set(5, -8, BLOCK.BANNER);
  b.gable(2, 8, -10, 'brick');
  // the slide: red, over a yellow side
  for (let i = 0; i < 6; i++) {
    b.set(8 + i, -6 + i, inWood(BLOCK.SLOPE_WOOD_L, 'maple'));
    b.col(8 + i, -5 + i, -1, BLOCK.YELLOW_TILE);
  }
  // the climbing frame: stout posts, two whole decks, a ladder up to each
  for (const x of [17, 22, 27]) b.col(x, -8, -1, BLOCK.WELL_POST);
  b.row(17, 27, -5, BLOCK.RED_TILE);
  b.row(17, 27, -9, BLOCK.BLUE_TILE);
  for (const x of [17, 27]) { b.set(x, -5, BLOCK.YELLOW_TILE); b.set(x, -9, BLOCK.YELLOW_TILE); }
  b.ladder(19, -6, -1, 'birch');
  b.ladder(24, -10, -6, 'birch');
  // the sandbox, with a sand castle
  b.row(30, 37, 1, BLOCK.SANDSTONE);
  b.row(30, 37, 0, BLOCK.SAND);
  b.set(29, -1, BLOCK.HALF_WOOD); b.set(38, -1, BLOCK.HALF_WOOD);
  b.set(32, -1, BLOCK.SLOPE_SANDSTONE); b.set(33, -1, BLOCK.SANDSTONE); b.set(34, -1, BLOCK.SANDSTONE); b.set(35, -1, BLOCK.SLOPE_SANDSTONE_L);
  b.set(33, -2, BLOCK.SLOPE_SANDSTONE); b.set(34, -2, BLOCK.SLOPE_SANDSTONE_L);
  b.pot(31, -1, BLOCK.POPPY);
  // trampolines and a bench for grown ups
  b.set(41, -1, BLOCK.TRAMPOLINE); b.set(42, -1, BLOCK.TRAMPOLINE);
  b.set(45, -1, BLOCK.CHAIR); b.set(46, -1, BLOCK.TABLE); b.set(47, -1, BLOCK.CHAIR); b.turn(47, -1);
  b.pot(46, -2, 'apple');
  b.tree(-2, 5, BLOCK.BIRCH_LEAVES);
  b.tree(51, 5, BLOCK.BLOSSOM_LEAVES);
  b.post(15, -1);
  b.flowers(0, 1, -1); b.flowers(15, 16, -1); b.flowers(49, 49, -1);
}

function pool(b) {
  const T = BLOCK.BLUE_TILE;
  // shallow, middle and deep
  basin(b, 12, [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2], T);
  b.row(0, 10, 0, BLOCK.WHITE_TILE);
  b.row(27, 34, 0, BLOCK.WHITE_TILE);
  // the diving board: a swimmer can come up through it
  b.set(27, -1, BLOCK.RED_TILE);
  b.row(23, 26, -1, inWood(BLOCK.PLATFORM, 'birch'));
  // the changing hut, with a giant rubber duck on its roof
  b.shell(-1, 7, 0, 3, { side: BLOCK.WHITE_TILE, base: BLOCK.WHITE_TILE, top: T, back: WALL.PLASTER });
  b.door(-1, 0, 'birch', WALL.PLASTER);
  b.door(7, 0, 'birch', WALL.PLASTER);
  b.awning(-2, 8, -4, BLOCK.RED_WOOL);
  b.stamp(-1, -12, [
    '..yyy....',
    '.yyyyy...',
    'ooykyy...',
    '..yyy...y',
    '..yyyyyyy',
    '.yyyooyyy',
    '.yyyyyyy.',
    '..yyyyy..',
  ], { y: BLOCK.YELLOW_WOOL, o: BLOCK.ORANGE_WOOL, k: BLOCK.BLACK_WOOL });
  b.set(1, -1, BLOCK.CHEST); b.set(3, -1, BLOCK.CHAIR); b.set(4, -1, BLOCK.TABLE); b.set(5, -2, BLOCK.BANNER); b.lamp(3, -3);
  // loungers and umbrellas
  lounger(b, 10);
  lounger(b, 31);
  for (const x of [33, 35]) b.col(x, -3, -1, BLOCK.WELL_POST);
  b.awning(31, 37, -4, BLOCK.RED_WOOL);
  b.awning(32, 36, -5, BLOCK.RED_WOOL);
  b.set(34, -6, BLOCK.RED_WOOL);
  b.tree(40, 5, BLOCK.PALM_LEAVES);
  b.pot(-3, -1, BLOCK.DAISY);
}

function waterPark(b) {
  const T = BLOCK.BLUE_TILE;
  // the tower: a changing room on each floor, a ladder to the top
  const o = { side: T, base: BLOCK.WHITE_TILE, top: BLOCK.WHITE_TILE, back: WALL.PLASTER };
  b.storeys(0, 8, [0, -4, -8, -12], o);
  b.door(0, 0, 'birch', WALL.PLASTER);
  b.door(8, -12, 'birch', WALL.PLASTER);
  b.ladder(2, -13, -1, 'birch');
  b.window(5, 6, -3, -2); b.window(5, 6, -7, -6); b.window(5, 6, -11, -10); b.window(4, 5, -15, -14);
  for (const f of [0, -4, -8, -12]) b.lamp(4, f - 3);
  b.set(6, -1, BLOCK.CHEST); b.set(6, -5, BLOCK.CHAIR); b.set(5, -5, BLOCK.TABLE); b.pot(6, -9, BLOCK.DAISY);
  // a great blue whale on the roof
  b.stamp(-1, -24, [
    '....www......',
    '.....w.......',
    '...bbbbb..b.b',
    '.bbbbbbbbbbbb',
    'bbkbbbbbbbbb.',
    'bbbbbbbbbbbb.',
    'wwwwbbbbbbb..',
    '.wwwwwbbb....',
  ], { b: BLOCK.BLUE_WOOL, w: BLOCK.WHITE_WOOL, k: BLOCK.BLACK_WOOL });
  // the slide: green, twelve long, over a rainbow
  for (let i = 0; i < 12; i++) {
    b.set(9 + i, -12 + i, BLOCK.JADE_ROOF_L);
    for (let y = -11 + i; y <= -1; y++) b.set(9 + i, y, RAINBOW[Math.floor((y + 11) / 2) % 6]);
  }
  // the big pool it drops into, and the way out at the far side
  basin(b, 21, [2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 1, 1], T);
  // the lazy river winds past a palm island under a bridge
  b.row(34, 36, 0, BLOCK.SANDSTONE);
  basin(b, 37, [1, 1, 1, 1, 1, 1], T);
  basin(b, 46, [1, 1, 1, 1, 1, 1], T);
  b.row(43, 45, 0, BLOCK.SAND);
  b.tree(44, 5, BLOCK.PALM_LEAVES);
  b.row(52, 54, 0, BLOCK.SANDSTONE);
  b.set(36, -1, BLOCK.HALF_STONE);
  b.row(37, 42, -1, inWood(BLOCK.PLATFORM, 'maple'));
  b.set(43, -1, BLOCK.HALF_STONE);
  b.awning(50, 56, -5, BLOCK.ORANGE_WOOL); b.awning(51, 55, -6, BLOCK.ORANGE_WOOL);
  b.col(53, -4, -1, BLOCK.WELL_POST);
}

/** A tower for the trampolines: striped, with a white star. */
function tower(b, x0, x1, high, color) {
  for (let y = -high; y <= -1; y++) b.row(x0, x1, y, (-y % 2) ? color : BLOCK.WHITE_WOOL);
  const c = (x0 + x1) >> 1;
  b.stamp(c - 1, -high + 1, ['.y.', 'yyy', '.y.'], { y: BLOCK.YELLOW_TILE });
}

function trampolinePark(b) {
  b.walls(-2, 28, -1, -1, WALL.FENCE);
  b.set(1, -1, BLOCK.TRAMPOLINE); b.set(2, -1, BLOCK.TRAMPOLINE);
  tower(b, 4, 9, 5, BLOCK.RED_WOOL);
  tower(b, 10, 15, 10, BLOCK.ORANGE_WOOL);
  tower(b, 16, 26, 15, BLOCK.BLUE_WOOL);
  b.set(8, -6, BLOCK.TRAMPOLINE);
  b.set(14, -11, BLOCK.TRAMPOLINE);
  // ladders, for climbing and for coming down
  b.ladder(3, -6, -1);
  b.ladder(9, -11, -6);
  b.ladder(15, -16, -11);
  // prizes to look at, and a giant star at the very top
  b.pot(4, -6, BLOCK.POPPY); b.set(5, -6, BLOCK.CHEST);
  b.pot(10, -11, BLOCK.DAISY); b.set(11, -11, BLOCK.CHEST); b.set(12, -11, BLOCK.TABLE); b.pot(12, -12, 'apple');
  // a great gold star, with the sky showing between its legs
  b.stamp(18, -24, [
    '....y....',
    '...yyy...',
    '...yyy...',
    'yyyyyyyyy',
    '.yyyyyyy.',
    '..yyyyy..',
    '..yyyyy..',
    '.yyy.yyy.',
    '.yy...yy.',
  ], { y: BLOCK.YELLOW_WOOL });
  b.walls(22, 22, -17, -17, WALL.GLASS);
  b.walls(21, 23, -16, -16, WALL.GLASS);
  b.pot(16, -16, BLOCK.POPPY);
  b.set(-2, -1, BLOCK.CHAIR); b.post(29, -1);
  b.flowers(27, 28, -1);
}

/**
 * The maze is twenty little rooms, five across and four high, joined so that
 * only one way leads from any room to another.
 */
/** Doorways: between room (x, y) and the one to its right. */
const DOORS = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [2, 3], [3, 3]];
/** Ladders: from room (x, y) up to the one over it. */
const LADDERS = [[1, 0], [4, 0], [0, 1], [2, 1], [3, 1], [0, 2], [1, 2]];

function maze(b) {
  const TILES = [BLOCK.PURPLE_TILE, BLOCK.BLUE_TILE, BLOCK.GREEN_TILE, BLOCK.ORANGE_TILE];
  const floor = (r) => -4 * r;
  b.row(0, 25, 0, TILES[0]);
  for (let r = 0; r < 4; r++) {
    const f = floor(r);
    b.row(0, 25, f - 4, TILES[(r + 1) % 4]);
    for (let c = 0; c <= 5; c++) b.col(c * 5, f - 3, f - 1, TILES[r]);
    for (let c = 0; c < 5; c++) {
      b.room(c * 5 + 1, c * 5 + 4, f, 3, WALL.PLASTER);
      b.lamp(c * 5 + 4, f - 3);
    }
  }
  b.door(0, 0, 'oak', WALL.PLASTER);
  for (const [c, r] of DOORS) b.door(c * 5 + 5, floor(r), 'oak', WALL.PLASTER);
  for (const [c, r] of LADDERS) b.ladder(c * 5 + (r % 2 ? 3 : 2), floor(r) - 5, floor(r) - 1);
  // a small find at the end of each wrong way
  b.pot(3, -13, BLOCK.DAISY); b.set(4, -13, BLOCK.CHAIR);
  b.set(23, -5, BLOCK.CHEST); b.pot(17, -9, BLOCK.MUSHROOM); b.set(24, -9, BLOCK.CHEST);
  b.set(13, -1, BLOCK.RUG); b.set(13, -3, BLOCK.PICTURE);
  // the flag room
  b.set(22, -14, BLOCK.BANNER); b.set(23, -14, BLOCK.BANNER); b.set(24, -13, BLOCK.CHEST);
  b.set(21, -13, BLOCK.TABLE); b.pot(21, -14, 'apple'); b.lamp(24, -15);
  // a great flag on the roof, over the flag room
  b.col(19, -26, -17, BLOCK.SPRUCE_WOOD);
  for (let y = -26; y <= -21; y++) {
    for (let x = 20; x <= 24; x++) b.set(x, y, (x + y) % 2 ? BLOCK.RED_WOOL : BLOCK.WHITE_WOOL);
  }
  // and a great question mark on a board beside it
  b.stamp(4, -25, [
    'wwwwwwww',
    'wwyyyyww',
    'wyywwyyw',
    'wwwwwyyw',
    'wwwwyyww',
    'wwwyywww',
    'wwwwwwww',
    'wwwyywww',
    'wwwwwwww',
  ], { y: BLOCK.PURPLE_WOOL, w: BLOCK.YELLOW_WOOL });
  b.post(-3, -1);
  b.sign(-2, -1, 'Find the flag');
}

/** Water with a tiled floor, one deep, so a miss is only a splash. */
const splash = (b, x0, wide) => basin(b, x0, Array(wide).fill(1), BLOCK.BLUE_TILE);

/** A stepping stone or a stretch of path, level with the water. */
function stone(b, x0, x1, color) {
  b.row(x0, x1, 0, color);
  b.row(x0, x1, 1, BLOCK.STONE);
}

function jumpCourse(b) {
  // the start
  stone(b, 0, 4, BLOCK.GREEN_TILE);
  b.sign(2, -1, 'Start');
  b.walls(0, 4, -1, -1, WALL.FENCE_BIRCH);
  // a frog sits on the starting gate
  for (const x of [0, 1, 3, 4]) b.col(x, -5, -1, BLOCK.WELL_POST);
  b.row(0, 4, -6, BLOCK.RED_TILE);
  b.stamp(-1, -13, [
    '.ww...ww.',
    '.wk...kw.',
    'ggggggggg',
    'ggggggggg',
    'grrrrrrrg',
    '.ggyyygg.',
    'gggyyyggg',
  ], { g: BLOCK.GREEN_WOOL, w: BLOCK.WHITE_WOOL, k: BLOCK.BLACK_WOOL, r: BLOCK.RED_WOOL, y: BLOCK.YELLOW_WOOL });
  // stepping stones
  splash(b, 5, 2); stone(b, 7, 8, BLOCK.RED_TILE);
  splash(b, 9, 2); stone(b, 11, 12, BLOCK.ORANGE_TILE);
  splash(b, 13, 2); stone(b, 15, 16, BLOCK.YELLOW_TILE);
  // hurdles to hop
  stone(b, 17, 25, BLOCK.GREEN_TILE);
  b.set(19, -1, BLOCK.HALF_BRICK); b.set(22, -1, BLOCK.PURPLE_TILE);
  // a trampoline flings him over the wide water
  b.row(23, 25, -1, BLOCK.TRAMPOLINE);
  splash(b, 26, 1); stone(b, 27, 34, BLOCK.PURPLE_TILE);
  splash(b, 35, 2); stone(b, 37, 38, BLOCK.RED_TILE);
  splash(b, 39, 2);
  // the last bounce, up onto the winner's stand
  stone(b, 41, 44, BLOCK.ORANGE_TILE);
  b.row(42, 44, -1, BLOCK.TRAMPOLINE);
  for (let y = -4; y <= 0; y++) b.row(45, 51, y, y % 2 ? BLOCK.YELLOW_TILE : BLOCK.WHITE_TILE);
  b.row(45, 51, 1, BLOCK.STONE);
  b.ladder(52, -5, -1);
  // a finish board between the banners
  b.walls(47, 50, -9, -8, WALL.MAPLE);
  // a finish arch with banners and a golden cup
  for (const x of [46, 51]) b.col(x, -9, -8, BLOCK.RED_TILE);
  b.walls(46, 46, -7, -5, WALL.MAPLE); b.walls(51, 51, -7, -5, WALL.MAPLE);
  for (let x = 46; x <= 51; x++) b.set(x, -10, x % 2 ? BLOCK.WHITE_TILE : BLOCK.BLACK_TILE);
  b.set(46, -7, BLOCK.BANNER); b.set(51, -7, BLOCK.BANNER);
  b.lantern(47, -9); b.lantern(50, -9);
  b.stamp(46, -16, [
    'yyyyyy',
    'yyyyyy',
    'yyyyyy',
    '.yyyy.',
    '..yy..',
    '.yyyy.',
  ], { y: BLOCK.YELLOW_WOOL });
  b.set(49, -5, BLOCK.CHEST);
}

/** A wool tent with a bed: doors at both ends, a pointed top. */
function tent(b, x0, color, trim) {
  const x1 = x0 + 8;
  b.row(x0, x1, 0, BLOCK.PLANKS);
  b.room(x0 + 1, x1 - 1, 0, 3, WALL.PLASTER);
  b.openDoor(x0, 0, 'birch', WALL.PLASTER);
  b.openDoor(x1, 0, 'birch', WALL.PLASTER);
  b.set(x0, -3, color); b.set(x1, -3, color);
  for (let i = 0; i <= 4; i++) {
    b.row(x0 + i, x1 - i, -4 - i, color);
    b.set(x0 + i, -4 - i, trim); b.set(x1 - i, -4 - i, trim);
  }
  b.set(x0 + 4, -9, trim);
  b.bed(x0 + 2, -1, BLOCK.SOFT_BED);
  b.set(x0 + 5, -1, BLOCK.TABLE); b.set(x0 + 6, -1, BLOCK.CHAIR);
  b.pot(x0 + 5, -2, BLOCK.DAISY);
  b.lantern(x0 + 4, -3);
}

function campfire(b) {
  b.tree(-2, 6, BLOCK.PINE_LEAVES, undefined, true);
  tent(b, 1, BLOCK.ORANGE_WOOL, BLOCK.YELLOW_WOOL);
  tent(b, 23, BLOCK.GREEN_WOOL, BLOCK.WHITE_WOOL);
  b.tree(34, 6, BLOCK.PINE_LEAVES, undefined, true);
  // the ring of stones, the fire and the logs to sit on
  b.row(10, 22, 0, BLOCK.SANDSTONE);
  b.set(15, -1, BLOCK.HALF_STONE); b.set(16, -1, BLOCK.CAMPFIRE); b.set(17, -1, BLOCK.HALF_STONE);
  b.set(12, -1, BLOCK.HALF_WOOD); b.set(13, -1, BLOCK.HALF_WOOD);
  b.set(19, -1, BLOCK.HALF_WOOD); b.set(20, -1, BLOCK.HALF_WOOD);
  b.post(11, -1); b.post(21, -1);
  b.walls(10, 22, -1, -1, WALL.FENCE_SPRUCE);
  b.flowers(32, 32, -1);
}

function fountain(b) {
  const S = BLOCK.SANDSTONE;
  const W = BLOCK.WHITE_TILE;
  const jet = BLOCK.BLUE_GLASS;
  b.row(0, 20, 0, S);
  // the wide bottom pool
  b.set(3, -1, S); b.set(17, -1, S);
  b.row(4, 16, -1, BLOCK.WATER);
  b.fill(9, 11, -4, -1, W);
  // the middle bowl
  b.row(6, 14, -5, W); b.set(5, -6, W); b.set(15, -6, W); b.set(5, -5, S); b.set(15, -5, S);
  b.row(6, 14, -6, BLOCK.WATER);
  b.col(10, -8, -6, W);
  // the top bowl
  b.row(8, 12, -9, W); b.set(7, -10, W); b.set(13, -10, W); b.set(7, -9, S); b.set(13, -9, S);
  b.row(8, 12, -10, BLOCK.WATER);
  b.col(10, -11, -10, W);
  // a golden fish on top, blowing water
  b.stamp(7, -18, [
    '..yyy....',
    '.yyyyy..o',
    'oykyyyyoo',
    'oyyyyyyyo',
    '.yyyyyyoo',
    '..yoy....',
    '...o.....',
  ], { y: BLOCK.ORANGE_WOOL, o: BLOCK.YELLOW_WOOL, k: BLOCK.BLACK_WOOL });
  for (const [x, y] of [[7, -17], [6, -17], [5, -17], [5, -16], [4, -16], [4, -15], [3, -15]]) b.set(x, y, jet);
  b.lantern(3, -2); b.lantern(17, -2);
  // benches, lamps and flowers round it
  for (const x of [-4, 23]) { b.set(x, -1, BLOCK.CHAIR); b.set(x + 1, -1, BLOCK.CHAIR); }
  b.turn(23, -1); b.turn(24, -1);
  b.post(-1, -1); b.post(21, -1);
  b.row(-5, -1, 0, S); b.row(21, 25, 0, S);
  b.flowers(0, 2, -1); b.flowers(18, 20, -1);
  b.pot(-5, -1, BLOCK.BLUEBELL); b.pot(25, -1, BLOCK.POPPY);
}

function stage(b) {
  const RED = BLOCK.RED_TILE;
  const curtain = BLOCK.RED_WOOL;
  // the audience's seats
  b.row(-2, 10, 0, BLOCK.SANDSTONE);
  for (const x of [1, 3, 5, 7]) b.set(x, -1, BLOCK.CHAIR);
  b.post(-2, -1);
  // the raised stage, with a step up
  b.set(10, -1, BLOCK.HALF_WOOD);
  b.row(11, 25, -1, BLOCK.PLANKS);
  b.row(11, 25, 0, BLOCK.PLANKS);
  b.room(12, 24, -1, 8, WALL.MAPLE);
  b.window(14, 22, -7, -3, WALL.GLASS);
  b.wall(18, -6, WALL.MOON);
  for (const x of [11, 25]) b.col(x, -9, -4, RED);
  b.openDoor(11, -1, 'maple', WALL.MAPLE);
  b.openDoor(25, -1, 'maple', WALL.MAPLE);
  b.row(11, 25, -10, RED);
  // curtains drawn back
  b.col(12, -9, -4, curtain); b.col(24, -9, -4, curtain);
  b.col(13, -9, -6, curtain); b.col(23, -9, -6, curtain);
  for (let x = 14; x <= 22; x++) b.set(x, -9, curtain);
  for (const x of [15, 18, 21]) b.lantern(x, -8);
  b.set(14, -2, BLOCK.CANDLE); b.set(22, -2, BLOCK.CANDLE);
  b.pot(18, -2, BLOCK.POPPY);
  // the backstage room
  b.shell(25, 33, -1, 4, { side: RED, base: BLOCK.PLANKS, top: RED, back: WALL.PLASTER });
  b.openDoor(25, -1, 'maple', WALL.PLASTER);
  b.door(33, -1, 'maple', WALL.PLASTER);
  b.row(26, 33, 0, BLOCK.PLANKS);
  b.set(34, -1, BLOCK.HALF_WOOD);
  b.window(28, 29, -4, -3);
  b.set(27, -2, BLOCK.CHAIR); b.set(28, -2, BLOCK.TABLE); b.set(31, -2, BLOCK.CHEST);
  b.set(31, -4, BLOCK.BANNER); b.lamp(27, -4); b.lamp(32, -4);
  b.awning(25, 33, -7, BLOCK.YELLOW_WOOL);
  // a music note on a board beside it
  b.row(11, 25, -11, BLOCK.PURPLE_TILE);
  // a great gold star, with the sky showing between its legs
  b.stamp(13, -21, [
    '.....y.....',
    '....yyy....',
    '....yyy....',
    'yyyyyyyyyyy',
    '.yyyyyyyyy.',
    '...yyyyy...',
    '...yyyyy...',
    '..yyyyyyy..',
    '..yyy.yyy..',
    '.yy.....yy.',
  ], { y: BLOCK.YELLOW_WOOL });
  b.walls(18, 18, -13, -13, WALL.GLASS);
  b.walls(16, 20, -12, -12, WALL.GLASS);
  b.stamp(26, -15, [
    'wwwwwww',
    'wwkkkkw',
    'wwkwwkw',
    'wwkwwkw',
    'wkkwkkw',
    'wkkwkkw',
    'wwwwwww',
  ], { k: BLOCK.PURPLE_WOOL, w: BLOCK.WHITE_WOOL });
  b.row(26, 32, -8, BLOCK.PURPLE_TILE);
}

/** One cabin of the big wheel: a colored tub with a window. */
function car(b, x, y, color) {
  b.stamp(x - 1, y, ['ccc', 'cwc', 'ccc'], { c: color, w: BLOCK.GLASS });
}

function funFair(b) {
  const cx = 14;
  const cy = -13;
  const R = 10;
  // spokes and the two legs, painted behind
  for (let i = 1; i < R; i++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) b.wall(cx + dx * i, cy + dy * i, WALL.PINE);
    if (i < 8) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.wall(cx + dx * i, cy + dy * i, WALL.PINE);
  }
  for (let y = cy; y <= -1; y++) {
    const d = Math.round((y - cy) * 0.5);
    for (const x of [cx - d, cx + d]) { b.wall(x, y, WALL.STONE); b.wall(x + 1, y, WALL.STONE); }
  }
  // the rim: one red ring, its foot open to walk through
  const inside = (x, y) => Math.hypot(x - cx, y - cy) <= R + 0.4;
  for (let y = cy - R; y <= -4; y++) {
    for (let x = cx - R; x <= cx + R; x++) {
      const edge = [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => !inside(x + dx, y + dy)));
      if (inside(x, y) && edge) b.set(x, y, BLOCK.RED_TILE);
    }
  }
  // a lamp of yellow glass at the very top, which lets the daylight in
  b.set(cx, cy - R, BLOCK.YELLOW_GLASS);
  car(b, cx - R - 1, cy - 1, BLOCK.BLUE_TILE); car(b, cx + R + 1, cy - 1, BLOCK.BLUE_TILE);
  car(b, cx - 8, cy - 9, BLOCK.GREEN_TILE); car(b, cx + 8, cy - 9, BLOCK.ORANGE_TILE);
  car(b, cx - 8, cy + 5, BLOCK.PURPLE_TILE); car(b, cx + 8, cy + 5, BLOCK.YELLOW_TILE);
  // a ladder up the middle to seats at three heights
  for (const [y, wood] of [[-7, 'maple'], [-13, 'birch'], [-19, 'cherry']]) {
    b.row(cx - 3, cx + 3, y, inWood(BLOCK.PLATFORM, wood));
    b.set(cx - 2, y - 1, BLOCK.CHAIR); b.set(cx + 2, y - 1, BLOCK.CHAIR); b.turn(cx + 2, y - 1);
    b.lantern(cx - 1, y + 1);
  }
  b.ladder(cx, -20, -1);
  // the ticket booth
  b.shell(-11, -5, 0, 3, { side: BLOCK.YELLOW_TILE, base: BLOCK.PLANKS, top: BLOCK.RED_TILE, back: WALL.PLASTER });
  b.door(-11, 0, 'cherry', WALL.PLASTER); b.door(-5, 0, 'cherry', WALL.PLASTER);
  b.awning(-12, -4, -5, BLOCK.RED_WOOL); b.awning(-10, -6, -6, BLOCK.RED_WOOL); b.awning(-9, -7, -7, BLOCK.RED_WOOL);
  b.set(-9, -1, BLOCK.CHAIR); b.set(-8, -1, BLOCK.TABLE); b.set(-7, -1, BLOCK.CHEST); b.lamp(-10, -3);
  b.sign(-8, -3, 'Tickets');
  // the food stall, under a giant ice cream
  b.row(28, 38, 0, BLOCK.SANDSTONE);
  for (const x of [29, 37]) b.col(x, -4, -1, BLOCK.WELL_POST);
  b.awning(28, 38, -5, BLOCK.BLUE_WOOL);
  b.walls(30, 36, -4, -1, WALL.BRICK);
  b.row(31, 34, -1, BLOCK.TABLE); b.pot(31, -2, 'apple'); b.pot(32, -2, 'berries'); b.set(33, -2, BLOCK.CANDLE); b.pot(34, -2, 'pumpkin');
  b.set(36, -1, BLOCK.CHAIR); b.turn(36, -1);
  b.lantern(30, -4); b.lantern(36, -4);
  b.stamp(30, -16, [
    '...r...',
    '..ppp..',
    '.ppppp.',
    'ppppppp',
    '.wwwww.',
    'wwwwwww',
    'ooooooo',
    '.oyoyo.',
    '.yoyoy.',
    '..ooo..',
    '..yoy..',
  ], { r: BLOCK.RED_WOOL, p: BLOCK.BLOSSOM_LEAVES, w: BLOCK.WHITE_WOOL, o: BLOCK.ORANGE_TILE, y: BLOCK.YELLOW_TILE });
  b.post(-14, -1); b.post(40, -1);
}

export const FUN = [
  entry({ id: 'playground', name: 'Playground', group: G, icon: '🛝', line: 'A big slide, a climbing frame and sand', outdoor: true }, playground),
  entry({ id: 'swimming-pool', name: 'Swimming Pool', group: G, icon: '🏊', line: 'A diving board and a giant duck' }, pool),
  entry({ id: 'water-park', name: 'Water Park', group: G, icon: '🐳', line: 'A rainbow slide and a lazy river' }, waterPark),
  entry({ id: 'trampoline-park', name: 'Trampoline Park', group: G, icon: '⭐', line: 'Bounce higher and higher to the star', outdoor: true }, trampolinePark),
  entry({ id: 'maze', name: 'Maze', group: G, icon: '❓', line: 'Doors and ladders. Find the flag!' }, maze),
  entry({ id: 'jump-course', name: 'Jump Course', group: G, icon: '🏁', line: 'Hop, splash and bounce to the finish', outdoor: true }, jumpCourse),
  entry({ id: 'campfire-circle', name: 'Campfire Circle', group: G, icon: '🔥', line: 'Two tents and logs round the fire' }, campfire),
  entry({ id: 'fountain', name: 'Fountain', group: G, icon: '⛲', line: 'Splashing bowls and a golden fish', outdoor: true }, fountain),
  entry({ id: 'stage', name: 'Stage', group: G, icon: '🎭', line: 'Curtains, seats and a room backstage' }, stage),
  entry({ id: 'fun-fair', name: 'Fun Fair', group: G, icon: '🎡', line: 'A big wheel, tickets and ice cream' }, funFair),
];

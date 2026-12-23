/** Make-believe places, each with rooms to go into. y = 0 is the floor, level with the turf. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Fantasy';

/** Blue and white tiles in the ground, so a boat looks to be at sea. */
function waves(b, x0, x1) {
  for (let x = x0; x <= x1; x++) b.set(x, 0, x % 4 === 0 ? BLOCK.WHITE_TILE : BLOCK.BLUE_TILE);
}

function pirateShip(b) {
  const wood = inWood(BLOCK.PLANKS, 'spruce');
  const log = BLOCK.SPRUCE_WOOD;
  waves(b, -1, 5); waves(b, 33, 41);
  // the hull, wider at the deck than at the keel, and pointed at the front
  b.row(4, 34, -4, wood); b.row(4, 34, -3, wood);
  b.row(33, 36, -4, wood);
  // the hold, with round port holes
  b.shell(6, 32, 0, 4, { side: wood, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.SPRUCE });
  b.door(6, 0, 'maple', WALL.SPRUCE); b.door(32, 0, 'maple', WALL.SPRUCE);
  b.row(4, 5, -4, BLOCK.YELLOW_TILE); b.row(33, 36, -4, BLOCK.YELLOW_TILE);
  b.row(3, 38, -5, BLOCK.PLANKS);
  b.set(39, -5, BLOCK.HALF_WOOD);
  for (const x of [13, 18, 23, 28]) b.window(x, x, -3, -3, WALL.MOON);
  for (const x of [8, 15, 21, 27]) b.lantern(x, -4);
  b.set(8, -1, BLOCK.CHEST); b.set(9, -1, BLOCK.CHEST);
  b.set(14, -1, BLOCK.CHAIR); b.set(15, -1, BLOCK.TABLE); b.set(16, -1, BLOCK.CHAIR);
  b.set(20, -1, BLOCK.PLANKS); b.set(24, -1, BLOCK.PLANKS); b.set(26, -1, BLOCK.WORKBENCH);
  b.set(30, -1, BLOCK.CHEST);
  // the captain's cabin, with bunks
  b.shell(3, 13, -5, 4, { side: BLOCK.RED_TILE, base: BLOCK.PLANKS, top: BLOCK.YELLOW_TILE, back: WALL.MAPLE });
  b.door(13, -5, 'maple', WALL.MAPLE);
  b.bed(4, -6); b.row(4, 5, -7, BLOCK.PLATFORM); b.bed(4, -8, BLOCK.SOFT_BED);
  b.ladder(6, -8, -6);
  b.set(8, -6, BLOCK.CHAIR); b.set(9, -6, BLOCK.TABLE); b.pot(9, -7, 'apple');
  b.window(9, 9, -8, -8, WALL.MOON); b.lantern(8, -9); b.lantern(12, -9);
  b.row(2, 14, -10, BLOCK.YELLOW_TILE);
  b.lantern(2, -11);
  // up from the hold into the cabin
  b.ladder(11, -6, -1);
  // the great mast and its smiling sail
  b.col(22, -19, -6, log); b.col(23, -19, -6, log);
  for (let y = -18; y <= -9; y++) {
    const inset = y === -18 || y === -9 ? 1 : 0;
    b.row(16 + inset, 30 - inset, y, BLOCK.WHITE_WOOL);
  }
  b.stamp(19, -17, [
    '..yyyy..',
    '.yyyyyy.',
    'yykyykyy',
    'yykyykyy',
    'yyyyyyyy',
    'ykyyyyky',
    '.ykkkky.',
    '..yyyy..',
  ], { y: BLOCK.YELLOW_WOOL, k: BLOCK.BLACK_WOOL });
  b.row(15, 31, -19, log);
  // the crow's nest, and the flag over it
  b.row(17, 28, -20, BLOCK.PLANKS);
  b.set(16, -20, BLOCK.PLANKS);
  b.set(16, -21, BLOCK.RED_TILE); b.set(27, -21, BLOCK.RED_TILE);
  b.ladder(18, -21, -6);
  b.lantern(20, -21);
  b.col(25, -28, -21, log); b.col(26, -28, -21, log);
  b.stamp(27, -28, [
    'rrrrr',
    'ryryr',
    'rrrrr',
    'ryyyr',
    'rrrrr',
  ], { r: BLOCK.RED_WOOL, y: BLOCK.YELLOW_WOOL });
  // the raised prow, with a gold star for a figurehead
  b.row(34, 38, -6, wood); b.row(36, 39, -7, wood); b.row(38, 40, -8, wood);
  b.set(41, -9, BLOCK.YELLOW_WOOL); b.row(39, 41, -8, BLOCK.YELLOW_WOOL); b.set(40, -7, BLOCK.YELLOW_WOOL); b.set(40, -9, BLOCK.YELLOW_WOOL);
}

function rocket(b) {
  const W = BLOCK.WHITE_TILE;
  const B = BLOCK.BLUE_TILE;
  const R = BLOCK.RED_TILE;
  // the launch pad
  for (let x = 1; x <= 25; x++) b.set(x, 0, (x >> 1) % 2 ? BLOCK.YELLOW_TILE : BLOCK.BLACK_TILE);
  const floors = [0, -4, -8, -12, -16];
  b.storeys(8, 18, floors, { side: W, base: B, top: B, back: WALL.PLASTER });
  // red fins, each a little porch with the way in
  [-4, -6, -8, -9, -10].forEach((top, i) => {
    b.col(3 + i, top, -1, R);
    b.col(23 - i, top, -1, R);
  });
  for (const x of [4, 5, 6, 7, 8, 18, 19, 20, 21, 22]) for (const y of [-2, -1]) { b.air(x, y); b.wall(x, y, WALL.BRICK); }
  b.door(3, 0, 'birch', WALL.BRICK); b.door(23, 0, 'birch', WALL.BRICK);
  b.lamp(6, -2); b.lamp(20, -2);
  // the nose
  [[8, 18], [8, 18], [9, 17], [9, 17], [10, 16], [10, 16], [11, 15], [12, 14], [13, 13]]
    .forEach(([a, z], i) => b.row(a, z, -21 - i, R));
  b.set(13, -22, BLOCK.YELLOW_TILE); b.set(13, -23, BLOCK.YELLOW_TILE); b.set(12, -22, BLOCK.YELLOW_TILE); b.set(14, -22, BLOCK.YELLOW_TILE);
  b.ladder(10, -17, -1);
  for (const f of floors) { b.lamp(12, f - 3); b.lamp(17, f - 3); b.window(14, 15, f - 2, f - 2, WALL.MOON); }
  // engines
  b.set(14, -1, BLOCK.FURNACE); b.set(15, -1, BLOCK.FURNACE); b.set(17, -1, BLOCK.CHEST);
  // galley
  b.set(13, -5, BLOCK.CHAIR); b.set(14, -5, BLOCK.TABLE); b.set(15, -5, BLOCK.CHAIR); b.pot(14, -6, 'apple'); b.set(17, -5, BLOCK.CHEST);
  // bunks
  b.bed(12, -9, BLOCK.SOFT_BED); b.bed(16, -9, BLOCK.BED); b.set(14, -9, BLOCK.RUG);
  // lab
  b.set(13, -13, BLOCK.WORKBENCH); b.set(15, -13, BLOCK.TABLE); b.pot(15, -14, BLOCK.MUSHROOM); b.set(17, -13, BLOCK.CHEST); b.set(17, -15, BLOCK.SHELF);
  // two seats in the nose, and the buttons
  b.set(12, -17, BLOCK.CHAIR); b.set(14, -17, BLOCK.CHAIR); b.set(16, -17, BLOCK.TABLE); b.set(16, -18, BLOCK.CANDLE);
  b.window(13, 16, -19, -19, WALL.GLASS);
}

function mushroomHouse(b) {
  const P = BLOCK.PLASTER;
  const C = BLOCK.PURPLE_WOOL;
  const W = BLOCK.WHITE_WOOL;
  b.storeys(12, 24, [0, -4], { side: P, base: BLOCK.PLANKS, top: P, back: WALL.PLASTER });
  b.door(12, 0, 'birch', WALL.PLASTER); b.door(24, 0, 'birch', WALL.PLASTER);
  b.ladder(21, -5, -1);
  b.window(15, 15, -2, -2, WALL.MOON); b.window(19, 19, -2, -2, WALL.MOON);
  b.window(17, 18, -6, -6, WALL.MOON);
  b.set(15, -1, BLOCK.CHAIR); b.set(16, -1, BLOCK.TABLE); b.set(17, -1, BLOCK.CHAIR); b.pot(16, -2, BLOCK.MUSHROOM);
  b.set(23, -1, BLOCK.CHEST); b.lamp(14, -3); b.lamp(20, -3);
  b.bed(13, -5, BLOCK.SOFT_BED); b.set(15, -5, BLOCK.RUG); b.set(23, -5, BLOCK.SHELF); b.lamp(14, -7); b.lamp(22, -7);
  // the great cap
  b.row(6, 30, -8, BLOCK.WHITE_TILE);
  [[4, 32], [4, 32], [5, 31], [6, 30], [8, 28], [10, 26], [12, 24], [15, 21]]
    .forEach(([a, z], i) => b.row(a, z, -9 - i, C));
  for (const [x, y, w, h] of [[6, -11, 3, 2], [12, -14, 3, 2], [17, -12, 4, 3], [25, -13, 2, 2], [28, -10, 3, 2], [11, -9, 2, 1], [20, -16, 2, 1], [23, -9, 2, 1]]) {
    b.fill(x, x + w - 1, y, y + h - 1, W);
  }
  b.fill(26, 27, -17, -12, BLOCK.BRICK); b.row(26, 27, -18, BLOCK.HALF_BRICK);
  // little mushrooms round about, on pale stems he walks past
  for (const [x, color] of [[-1, BLOCK.ORANGE_WOOL], [37, BLOCK.RED_WOOL]]) {
    b.walls(x - 1, x + 1, -2, -1, WALL.PLASTER);
    b.row(x - 3, x + 3, -3, color); b.row(x - 2, x + 2, -4, color); b.row(x - 1, x + 1, -5, color);
    b.set(x - 1, -4, W); b.set(x + 1, -3, W);
  }
  b.flowers(8, 10, -1, [BLOCK.MUSHROOM]); b.flowers(27, 28, -1, [BLOCK.MUSHROOM]);
}

function dragon(b) {
  const GREEN = BLOCK.GREEN_WOOL;
  const DARK = BLOCK.GREEN_TILE;
  const BELLY = BLOCK.YELLOW_WOOL;
  const SPIKE = BLOCK.ORANGE_WOOL;
  // How high the back is over each column from the tail, one step a column so it can be climbed.
  const back = [1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 12, 12, 12, 12, 11, 11, 10, 10, 10, 11, 12, 13, 14, 15, 16];
  const chin = (x) => (x < 32 ? -1 : -(x - 28));
  back.forEach((h, i) => {
    const x = i + 2;
    b.col(x, -h, chin(x), GREEN);
    if (x > 31) b.col(x, chin(x) - 1, chin(x), BELLY);
    if (x % 3 === 0) b.set(x, -h, SPIKE);
  });
  for (const x of [20, 22]) b.set(x, -13, SPIKE);
  // a warm porch under his chin, where the door is
  for (let x = 32; x <= 35; x++) for (let y = -1; y > chin(x); y--) b.wall(x, y, WALL.SAND);
  b.lamp(33, -3);
  // the tail ends in an arrow tip
  b.set(0, -1, SPIKE); b.set(1, -1, SPIKE); b.set(2, -1, SPIKE); b.set(3, -1, SPIKE);
  // the head
  b.fill(36, 43, -17, -10, GREEN);
  b.fill(44, 47, -15, -10, GREEN);
  b.set(37, -18, BELLY); b.set(40, -18, BELLY);
  b.fill(39, 41, -16, -14, BLOCK.WHITE_WOOL); b.fill(40, 41, -15, -14, BLOCK.BLACK_WOOL);
  b.set(46, -14, BLOCK.BLACK_WOOL);
  b.row(41, 47, -11, BLOCK.BLACK_WOOL); b.set(40, -12, BLOCK.BLACK_WOOL);
  b.set(43, -10, BLOCK.WHITE_WOOL); b.set(46, -10, BLOCK.WHITE_WOOL);
  b.set(37, -12, BLOCK.RED_WOOL); b.set(38, -12, BLOCK.RED_WOOL);
  // folded wing
  b.stamp(17, -11, [
    '....ppppp',
    '..ppppppp',
    'pppopppp.',
    'ppoppopp.',
    'poppopp..',
  ], { p: BLOCK.PURPLE_WOOL, o: BLOCK.PURPLE_TILE });
  // haunch, foot and little arm
  b.stamp(9, -6, [
    '..ddd..',
    '.ddddd.',
    'ddddddd',
    'ddddddd',
    '.ddddd.',
    'wdwdwdd',
  ], { d: DARK, w: BLOCK.WHITE_TILE });
  b.fill(31, 34, -7, -6, DARK); b.set(34, -5, BLOCK.WHITE_TILE); b.set(32, -5, BLOCK.WHITE_TILE);
  // the room in his belly
  b.shell(15, 31, 0, 4, { side: BELLY, base: BLOCK.PLANKS, top: BELLY, back: WALL.SAND });
  b.door(31, 0, 'maple', WALL.SAND);
  b.bed(16, -1, BLOCK.SOFT_BED); b.set(19, -1, BLOCK.CHAIR); b.set(20, -1, BLOCK.TABLE); b.set(21, -1, BLOCK.CHAIR);
  b.pot(20, -2, 'berries'); b.set(24, -1, BLOCK.RUG); b.set(27, -1, BLOCK.CHEST); b.set(29, -1, BLOCK.CAMPFIRE);
  b.set(18, -3, BLOCK.PICTURE); b.lamp(23, -3); b.lamp(27, -3);
  b.flowers(41, 44, -1);
}

function teapot(b) {
  const T = BLOCK.BLUE_TILE;
  const W = BLOCK.WHITE_TILE;
  [[13, 31], [13, 31], [13, 31], [13, 31], [12, 32], [12, 32], [12, 32], [12, 32], [12, 32], [12, 32], [13, 31], [13, 31], [14, 30]]
    .forEach(([a, z], i) => b.row(a, z, -1 - i, T));
  b.row(15, 29, -14, W);
  b.row(17, 27, -15, T); b.row(19, 25, -16, T);
  b.row(20, 24, -17, W);
  b.stamp(20, -20, ['.rrr.', 'rrwrr', '.rrr.'], { r: BLOCK.RED_WOOL, w: BLOCK.WHITE_WOOL });
  // the spout, up and out to the left
  [[9, 11], [8, 11], [7, 11], [6, 11], [5, 9], [4, 8], [3, 7], [3, 6], [2, 5]]
    .forEach(([a, z], i) => b.row(a, z, -5 - i, T));
  b.row(1, 6, -14, W);
  // the handle, of blue glass so the sky shows through the middle of it
  const G2 = BLOCK.BLUE_GLASS;
  b.fill(33, 38, -12, -11, G2); b.fill(37, 38, -10, -5, G2); b.fill(33, 38, -4, -3, G2);
  b.set(32, -4, G2); b.set(32, -3, G2);
  // two floors inside
  const o = { side: T, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER };
  b.shell(13, 31, 0, 4, o);
  b.shell(15, 29, -5, 4, o);
  b.door(13, 0, 'birch', WALL.PLASTER); b.door(31, 0, 'birch', WALL.PLASTER);
  b.ladder(18, -6, -1);
  b.window(21, 23, -3, -2, WALL.MOON); b.window(22, 23, -8, -7, WALL.MOON);
  b.set(20, -1, BLOCK.CHAIR); b.set(21, -1, BLOCK.TABLE); b.set(22, -1, BLOCK.CHAIR); b.pot(21, -2, 'berries');
  b.set(25, -1, BLOCK.FURNACE); b.set(27, -1, BLOCK.CHEST); b.lamp(17, -3); b.lamp(27, -3);
  b.bed(26, -6, BLOCK.SOFT_BED); b.set(24, -6, BLOCK.RUG); b.set(20, -6, BLOCK.TABLE); b.set(21, -6, BLOCK.CHAIR);
  b.pot(20, -7, BLOCK.DAISY); b.set(27, -8, BLOCK.PICTURE); b.lamp(17, -8); b.lamp(25, -8);
  // white flowers painted round the pot
  for (const x of [16, 21, 26]) b.stamp(x, -13, ['.w.', 'wyw', '.w.'], { w: W, y: BLOCK.YELLOW_TILE });
  b.flowers(7, 10, -1); b.flowers(34, 37, -1);
}

function submarine(b) {
  const O = BLOCK.ORANGE_TILE;
  const R = BLOCK.RED_TILE;
  waves(b, -1, 7); waves(b, 35, 42);
  [[6, 36], [6, 36], [6, 36], [6, 36], [6, 37], [6, 37], [6, 37], [6, 36], [6, 36], [7, 35], [9, 33], [12, 30]]
    .forEach(([a, z], i) => b.row(a, z, -1 - i, O));
  // the tail, and a propeller on the end of it
  b.fill(4, 5, -8, -3, O);
  b.fill(2, 3, -11, -8, BLOCK.YELLOW_TILE); b.fill(2, 3, -5, -3, BLOCK.YELLOW_TILE);
  b.fill(2, 4, -7, -6, BLOCK.BLACK_TILE);
  const o = { side: O, base: BLOCK.BLACK_TILE, top: R, back: WALL.STONE };
  b.shell(6, 36, 0, 4, o);
  b.shell(6, 36, -5, 4, { ...o, base: R, back: WALL.PLASTER });
  b.door(6, 0, 'birch', WALL.STONE); b.door(36, 0, 'birch', WALL.STONE);
  // the tower, and the periscope
  b.shell(17, 25, -12, 3, { side: O, base: O, top: O, back: WALL.PLASTER });
  b.row(16, 26, -17, R);
  b.fill(22, 23, -22, -18, BLOCK.STONE);
  b.fill(22, 24, -24, -23, BLOCK.STONE); b.fill(25, 25, -24, -23, BLOCK.BLUE_GLASS);
  // a round nose
  b.col(37, -7, -4, O); b.col(38, -6, -5, O);
  b.ladder(21, -13, -1);
  for (const x of [11, 15, 27, 31]) { b.window(x, x + 1, -3, -2, WALL.MOON); b.window(x, x + 1, -8, -7, WALL.MOON); }
  b.window(18, 19, -15, -14, WALL.MOON);
  b.set(10, -1, BLOCK.FURNACE); b.set(13, -1, BLOCK.WORKBENCH); b.set(18, -1, BLOCK.CHEST);
  b.set(24, -1, BLOCK.CHAIR); b.set(25, -1, BLOCK.TABLE); b.set(26, -1, BLOCK.CHAIR); b.pot(25, -2, 'apple');
  b.set(30, -1, BLOCK.CHEST);
  for (const x of [9, 19, 23, 33]) b.lamp(x, -3);
  b.bed(9, -6, BLOCK.SOFT_BED); b.bed(13, -6, BLOCK.BED); b.set(17, -6, BLOCK.RUG);
  b.bed(31, -6, BLOCK.BED); b.set(26, -6, BLOCK.TABLE); b.set(27, -6, BLOCK.CHAIR); b.set(26, -7, BLOCK.CANDLE);
  for (const x of [14, 24, 29]) b.lamp(x, -8);
  b.set(23, -13, BLOCK.CHAIR); b.set(24, -13, BLOCK.TABLE); b.lamp(23, -15);
}

export const FANTASY = [
  entry({ id: 'pirate-ship', name: 'Pirate Ship', group: G, icon: '⛵', line: 'A smiling sail, bunks and a crow’s nest' }, pirateShip),
  entry({ id: 'rocket', name: 'Rocket', group: G, icon: '🚀', line: 'Five floors and seats in the nose' }, rocket),
  entry({ id: 'mushroom-house', name: 'Giant Mushroom', group: G, icon: '🍄', line: 'A purple cap with two cozy floors' }, mushroomHouse),
  entry({ id: 'dragon', name: 'Friendly Dragon', group: G, icon: '🐉', line: 'Climb his back. There’s a room inside!' }, dragon),
  entry({ id: 'teapot-house', name: 'Teapot House', group: G, icon: '🫖', line: 'A giant teapot you can live in' }, teapot),
  entry({ id: 'submarine', name: 'Submarine', group: G, icon: '⚓', line: 'Round windows, bunks and a periscope' }, submarine),
];

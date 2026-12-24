/** Secret places dug into the ground, with one way in from the top. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Secret & Underground';

/** A ladder shaft lined with stone, from a floor up top down into a room. */
function shaft(b, x, from, to, lining = BLOCK.STONE, back = WALL.STONE) {
  for (let y = 1; y < to; y++) { b.set(x - 1, y, lining); b.set(x + 1, y, lining); }
  b.walls(x, x, from, to, back);
}

function secretBase(b) {
  const o = { side: BLOCK.STONE, base: BLOCK.STONE, top: BLOCK.STONE, back: WALL.STONE };
  // an ordinary little garden shed, under an ordinary big bush
  b.shell(8, 16, 0, 3, { side: inWood(BLOCK.PLANKS, 'birch'), base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.WOOD });
  b.door(8, 0, 'birch', WALL.WOOD); b.door(16, 0, 'birch', WALL.WOOD);
  b.pot(9, -1, BLOCK.DAISY); b.set(14, -1, BLOCK.WORKBENCH); b.set(15, -2, BLOCK.SHELF); b.lamp(13, -3);
  b.clump(12, -8, 7, 3.6, BLOCK.LEAVES, -5);
  b.clump(8, -6, 3, 1.8, BLOCK.LEAVES, -5);
  b.clump(17, -6, 3, 1.8, BLOCK.LEAVES, -5);
  b.flowers(5, 7, -1); b.flowers(17, 19, -1); b.walls(2, 7, -1, -1, WALL.FENCE_BIRCH); b.walls(17, 22, -1, -1, WALL.FENCE_BIRCH);
  // bunk room, workshop and lookout
  b.shell(0, 8, 10, 3, { ...o, top: BLOCK.STONE, back: WALL.PINE });
  b.shell(8, 16, 10, 3, { ...o, back: WALL.BRICK });
  b.shell(16, 27, 10, 5, { ...o, back: WALL.SPRUCE });
  b.row(0, 16, 6, BLOCK.STONE);
  b.door(8, 10, 'spruce', WALL.STONE); b.door(16, 10, 'spruce', WALL.STONE);
  shaft(b, 12, -1, 6);
  b.ladder(12, -1, 9);
  b.bed(1, 9, BLOCK.SOFT_BED); b.bed(4, 9, BLOCK.BED); b.set(6, 9, BLOCK.CHEST);
  b.set(3, 7, BLOCK.PICTURE); b.lamp(5, 7); b.set(7, 9, BLOCK.CANDLE);
  b.set(9, 9, BLOCK.WORKBENCH); b.set(10, 9, BLOCK.FURNACE); b.set(14, 9, BLOCK.TABLE); b.set(15, 9, BLOCK.CHEST);
  b.set(14, 7, BLOCK.SHELF); b.set(15, 7, BLOCK.SHELF); b.lamp(10, 7); b.lamp(13, 7);
  // the big lookout screen: a map of the land above
  b.stamp(18, 5, [
    'kkkkkkkk',
    'kbbgbbbk',
    'kggggrgk',
  ], { k: BLOCK.BLACK_TILE, b: BLOCK.BLUE_GLASS, g: BLOCK.GREEN_GLASS, r: BLOCK.RED_GLASS });
  b.set(19, 9, BLOCK.CHAIR); b.set(20, 9, BLOCK.TABLE); b.set(23, 9, BLOCK.TABLE); b.set(24, 9, BLOCK.CHAIR);
  b.set(20, 8, BLOCK.CANDLE); b.lantern(17, 5); b.lantern(26, 5); b.set(26, 9, BLOCK.CHEST);
}

function vault(b) {
  const S = BLOCK.SANDSTONE;
  const P = BLOCK.PILLAR;
  const Y = BLOCK.YELLOW_TILE;
  // the grand door room, with columns and a great crown
  b.shell(3, 21, 0, 6, { side: S, base: S, top: S, back: WALL.SAND });
  b.door(3, 0, 'cherry', WALL.SAND); b.door(21, 0, 'cherry', WALL.SAND);
  for (const x of [1, 23]) b.col(x, -7, -1, P);
  b.walls(2, 2, -7, -1, WALL.SAND); b.walls(22, 22, -7, -1, WALL.SAND);
  for (const x of [1, 23]) { b.air(x, -1); b.air(x, -2); b.door(x, 0, 'cherry'); }
  b.row(0, 24, -8, S);
  b.steps(0, 24, -9, BLOCK.WHITE_TILE, 3, 2);
  b.stamp(7, -18, [
    'r....r....r',
    'y....y....y',
    'yy..yyy..yy',
    'yyyyyyyyyyy',
    'yygyyryybyy',
    'yyyyyyyyyyy',
    'wwwwwwwwwww',
  ], { y: BLOCK.YELLOW_WOOL, r: BLOCK.RED_WOOL, g: BLOCK.GREEN_WOOL, b: BLOCK.BLUE_WOOL, w: BLOCK.WHITE_WOOL });
  for (const x of [6, 18]) { b.set(x, -4, BLOCK.BANNER); b.lantern(x, -6); }
  b.set(8, -1, BLOCK.TABLE); b.set(9, -1, BLOCK.CHAIR); b.lamp(12, -5);
  // the vault below
  b.shell(0, 24, 11, 7, { side: S, base: BLOCK.RED_TILE, top: S, back: WALL.BRICK });
  shaft(b, 12, -1, 3, S, WALL.SAND);
  b.ladder(12, -1, 10);
  // golden heaps
  b.stamp(1, 8, ['y....', 'yy...', 'yyyy.'], { y: Y });
  b.stamp(19, 8, ['....y', '...yy', '.yyyy'], { y: Y });
  b.set(6, 10, BLOCK.HALF_SANDSTONE); b.set(18, 10, BLOCK.HALF_SANDSTONE);
  // colored glass gems on stands
  [[8, BLOCK.RED_GLASS], [10, BLOCK.GREEN_GLASS], [15, BLOCK.BLUE_GLASS]].forEach(([x, gem]) => {
    b.set(x, 10, BLOCK.WHITE_TILE); b.set(x, 9, gem);
  });
  b.set(14, 10, BLOCK.CHEST); b.set(16, 10, BLOCK.CHEST);
  // a great jewel on the wall
  b.stamp(5, 4, ['.ppp.', 'ppwpp', '.ppp.', '..p..'], { p: BLOCK.PURPLE_WOOL, w: BLOCK.WHITE_WOOL });
  b.stamp(15, 4, ['.ggg.', 'ggwgg', '.ggg.', '..g..'], { g: BLOCK.GREEN_WOOL, w: BLOCK.WHITE_WOOL });
  for (const x of [3, 11, 13, 21]) b.lantern(x, 4);
  b.lamp(3, 6); b.lamp(21, 6);
}

function mushroomCave(b) {
  const P = BLOCK.PLASTER;
  const M = BLOCK.MOSS;
  // the stem is the front door
  b.shell(8, 16, 0, 4, { side: P, base: BLOCK.PLANKS, top: P, back: WALL.PLASTER });
  b.door(8, 0, 'oak', WALL.PLASTER); b.door(16, 0, 'oak', WALL.PLASTER);
  b.window(14, 14, -3, -2); b.lamp(10, -3); b.pot(15, -1, BLOCK.MUSHROOM);
  // and the cap is huge, red with white spots
  const cap = [[3, 21], [3, 21], [4, 20], [5, 19], [7, 17], [9, 15]];
  cap.forEach(([a, z], i) => b.row(a, z, -6 - i, BLOCK.RED_WOOL));
  b.row(5, 19, -5, BLOCK.PLASTER);
  for (const [x, y] of [[5, -7], [6, -7], [11, -8], [12, -8], [11, -9], [12, -9], [17, -7], [18, -7], [8, -10], [15, -10], [20, -6], [3, -6]]) b.set(x, y, BLOCK.WHITE_WOOL);
  b.flowers(4, 6, -1, [BLOCK.MUSHROOM]); b.flowers(18, 19, -1, [BLOCK.MUSHROOM]);
  b.post(2, -1); b.post(22, -1);
  // the glowing cave
  b.shell(0, 24, 10, 6, { side: M, base: M, top: BLOCK.STONE, back: WALL.DIRT });
  shaft(b, 12, -1, 3, M, WALL.DIRT);
  b.ladder(12, -1, 9);
  // a rounded roof
  for (const [x, y] of [[1, 4], [2, 4], [3, 4], [1, 5], [23, 4], [22, 4], [21, 4], [23, 5]]) b.set(x, y, M);
  // the pond, one deep, with a little bridge
  b.row(16, 21, 10, BLOCK.WATER);
  b.row(15, 22, 11, BLOCK.STONE);
  // bed, table and lots of little lights
  b.bed(2, 9, BLOCK.SOFT_BED); b.set(4, 9, BLOCK.RUG);
  b.set(6, 9, BLOCK.CHAIR); b.set(7, 9, BLOCK.TABLE); b.set(8, 9, BLOCK.CHAIR); b.set(7, 8, BLOCK.CANDLE);
  b.set(1, 9, BLOCK.CHEST);
  for (const x of [5, 9, 11, 14, 23]) b.set(x, 9, BLOCK.MUSHROOM);
  for (const x of [4, 8, 15, 20]) b.set(x, 6, BLOCK.PAPER_LANTERN);
  for (const x of [7, 17, 22]) { b.set(x, 4, BLOCK.VINE); b.set(x, 5, BLOCK.VINE); }
  // and one mushroom taller than he is
  b.col(10, 8, 9, BLOCK.WELL_POST);
  b.row(9, 11, 7, BLOCK.RED_WOOL); b.set(10, 6, BLOCK.RED_WOOL); b.set(9, 7, BLOCK.WHITE_WOOL);
}

function mine(b) {
  const L = inWood(BLOCK.PLANKS, 'spruce');
  const log = BLOCK.SPRUCE_WOOD;
  // the station house, with a giant pickaxe on the roof
  b.shell(3, 15, 0, 4, { side: log, base: L, top: L, back: WALL.SPRUCE });
  b.door(3, 0, 'spruce', WALL.SPRUCE); b.door(15, 0, 'spruce', WALL.SPRUCE);
  b.gable(2, 16, -6, 'slate', 3);
  b.stamp(4, -18, [
    'wwwwwwwwwww',
    'wwwkkkkkwww',
    'wwkkkkkkkww',
    'wkkwwowwkkw',
    'wkwwwowwwkw',
    'wwwwwowwwww',
    'wwwwwowwwww',
    'wwwwwowwwww',
    'wwwwwowwwww',
    'wwwwwwwwwww',
  ], { k: BLOCK.BLACK_WOOL, o: BLOCK.ORANGE_WOOL, w: BLOCK.YELLOW_WOOL });
  b.set(5, -1, BLOCK.TABLE); b.set(6, -1, BLOCK.CHAIR); b.set(13, -1, BLOCK.CHEST); b.lamp(5, -3); b.lamp(13, -3); b.set(12, -3, BLOCK.PICTURE);
  b.post(0, -1); b.sign(-1, -1, 'Mine');
  b.walls(16, 22, -1, -1, WALL.FENCE_SPRUCE);
  // the tunnel, on a floor of sleepers, and the tool room past it
  b.shell(0, 26, 9, 4, { side: BLOCK.STONE, base: L, top: L, back: WALL.STONE });
  b.shell(26, 36, 9, 4, { side: BLOCK.STONE, base: BLOCK.PLANKS, top: L, back: WALL.WOOD });
  b.door(26, 9, 'spruce', WALL.STONE);
  for (let x = 1; x <= 25; x += 2) b.set(x, 9, BLOCK.BLACK_TILE);
  shaft(b, 9, -1, 4);
  b.ladder(9, -1, 8, 'spruce');
  // timber props
  for (const x of [3, 13, 19, 24]) {
    b.col(x, 5, 8, BLOCK.WELL_POST);
    b.set(x - 1, 5, inWood(BLOCK.HALF_WOOD, 'spruce')); b.set(x + 1, 5, inWood(BLOCK.HALF_WOOD, 'spruce'));
  }
  for (const x of [5, 11, 16, 22]) b.lantern(x, 5);
  // a red cart full of stone
  b.row(15, 17, 8, BLOCK.RED_TILE);
  b.set(16, 7, BLOCK.HALF_STONE);
  b.set(27, 8, BLOCK.FURNACE); b.set(28, 8, BLOCK.FURNACE); b.set(30, 8, BLOCK.WORKBENCH); b.set(33, 8, BLOCK.CHEST); b.set(34, 8, BLOCK.CHEST);
  b.set(30, 6, BLOCK.SHELF); b.set(31, 6, BLOCK.SHELF); b.lamp(28, 6); b.lamp(34, 6);
}

export const SECRET = [
  entry({ id: 'secret-base', name: 'Secret Base', group: G, icon: '🕵️', line: 'Just a bush... or is it? Climb down!' }, secretBase),
  entry({ id: 'treasure-vault', name: 'Treasure Vault', group: G, icon: '👑', line: 'A grand door and gold heaps below' }, vault),
  entry({ id: 'mushroom-cave', name: 'Mushroom Cave House', group: G, icon: '🍄', line: 'A glowing cave with a little pond' }, mushroomCave),
  entry({ id: 'mine-station', name: 'Mine Station', group: G, icon: '⛏️', line: 'Timber tunnel, a cart and a tool room' }, mine),
];

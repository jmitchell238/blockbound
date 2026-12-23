/** Castles and towers. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Castles & Towers';

/** Battlements jutting out round the top of a tower or wall: a lip with teeth on it. */
function crown(b, x0, x1, y, id = BLOCK.STONE) {
  b.row(x0, x1, y, id);
  b.teeth(x0, x1, y - 1, id);
}

/** A stack of equal rooms with one ladder through them. Returns the top ceiling row. */
function storeys(b, x0, x1, floors, o) {
  for (const f of floors) b.shell(x0, x1, f, 3, o);
  return floors[floors.length - 1] - 4;
}

/** A tall pointed cone of coloured blocks, two rows to each step in. */
function cone(b, x0, x1, y, id, band = id) {
  let l = x0;
  let r = x1;
  let row = y;
  for (let step = 0; l < r; step++) {
    const c = step % 2 ? band : id;
    b.row(l, r, row, c);
    b.row(l, r, row - 1, c);
    row -= 2; l++; r--;
  }
  if (l === r) { b.set(l, row, id); row--; }
  return row;
}

function watchtower(b) {
  const o = { side: BLOCK.STONE, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.STONE };
  b.row(1, 7, 0, BLOCK.STONE);
  storeys(b, 1, 7, [0, -4, -8], o);
  b.row(1, 7, 0, BLOCK.STONE);
  b.door(1, 0, 'oak', WALL.STONE);
  b.door(7, 0, 'oak', WALL.STONE);
  b.ladder(2, -13, -1);
  // the lookout: a wider deck with rails and a pointed roof on posts
  b.row(-1, 9, -12, BLOCK.PLANKS);
  b.set(2, -12, BLOCK.LADDER);
  for (const x of [-1, 9]) b.col(x, -15, -13, BLOCK.PILLAR);
  for (let x = 0; x <= 8; x++) if (x !== 2) b.set(x, -13, BLOCK.FENCE);
  for (let x = 0; x <= 8; x++) { if (x !== 2) b.air(x, -14); b.air(x, -15); }
  b.gable(-2, 10, -16, 'brick');
  b.flag(4, -23, BLOCK.BLUE_WOOL);
  b.set(0, -11, BLOCK.HALF_STONE); b.set(8, -11, BLOCK.HALF_STONE);
  b.set(0, -15, BLOCK.PAPER_LANTERN); b.set(8, -15, BLOCK.PAPER_LANTERN);
  b.window(4, 5, -3, -2); b.window(4, 5, -7, -6); b.window(4, 5, -11, -10);
  b.set(5, -1, BLOCK.CHEST); b.set(6, -1, BLOCK.WORKBENCH);
  b.set(4, -5, BLOCK.BED); b.set(6, -5, BLOCK.RUG);
  b.set(4, -9, BLOCK.CHAIR); b.set(5, -9, BLOCK.TABLE);
  b.set(6, -11, BLOCK.BANNER);
  for (const y of [-3, -7, -11]) b.lamp(3, y);
}

function fort(b) {
  const log = BLOCK.WOOD;
  const P = BLOCK.PLANKS;
  b.row(0, 32, 0, P);
  // a timber wall behind the yard
  b.walls(2, 30, -4, -1, WALL.WOOD);
  for (let x = 3; x <= 29; x += 2) b.set(x, -5, BLOCK.SLOPE_WOOD);
  for (let x = 4; x <= 30; x += 2) b.set(x, -5, BLOCK.SLOPE_WOOD_L);
  // palisade ends, two logs thick, with the gates through them
  for (const [a, z] of [[0, 1], [31, 32]]) {
    for (const x of [a, z]) { b.col(x, -6, -1, log); b.walls(x, x, -6, -1, WALL.WOOD); }
  }
  for (const x of [1, 31]) b.door(x, 0, 'spruce', WALL.WOOD);
  for (const x of [0, 32]) { b.air(x, -1); b.air(x, -2); }
  // watch decks at both ends
  for (const [a, z, lad] of [[0, 6, 5], [26, 32, 27]]) {
    b.row(a, z, -7, P);
    b.ladder(lad, -8, -1);
    for (let x = a; x <= z; x++) { if (x !== lad) { b.set(x, -8, BLOCK.FENCE); b.air(x, -9); } }
    for (const x of [a, z]) b.col(x, -10, -8, log);
    b.gable(a - 1, z + 1, -11, 'pine');
    b.flag((a + z) >> 1, -16, BLOCK.RED_WOOL);
  }
  // the captain's house
  b.shell(10, 22, 0, 4, { side: BLOCK.SPRUCE_PLANKS, base: P, top: BLOCK.SPRUCE_PLANKS, back: WALL.PINE });
  b.door(10, 0, 'spruce', WALL.PINE);
  b.door(22, 0, 'spruce', WALL.PINE);
  b.gable(9, 23, -6, 'spruce');
  b.set(15, -8, BLOCK.YELLOW_GLASS); b.set(16, -8, BLOCK.YELLOW_GLASS); b.set(17, -8, BLOCK.YELLOW_GLASS);
  b.window(13, 14, -3, -2); b.window(18, 19, -3, -2);
  b.set(11, -1, BLOCK.BED); b.set(13, -1, BLOCK.BED); b.set(15, -1, BLOCK.CHAIR);
  b.set(16, -1, BLOCK.TABLE); b.set(17, -1, BLOCK.CHAIR); b.set(20, -1, BLOCK.CHEST); b.set(21, -1, BLOCK.WORKBENCH);
  b.set(16, -3, BLOCK.BANNER); b.lamp(12, -3); b.lamp(20, -3);
  b.set(3, -3, BLOCK.PAPER_LANTERN); b.set(29, -3, BLOCK.PAPER_LANTERN);
  b.set(7, -1, BLOCK.CAMPFIRE); b.set(6, -1, BLOCK.HALF_WOOD); b.set(8, -1, BLOCK.HALF_WOOD);
  b.set(25, -1, BLOCK.FURNACE); b.set(24, -1, BLOCK.HALF_WOOD);
}

function castle(b) {
  const S = BLOCK.STONE;
  const o = { side: S, base: S, top: S, back: WALL.STONE };
  // the towers
  for (const x of [0, 30]) storeys(b, x, x + 8, [0, -4, -8, -12], o);
  // the keep: a tall great hall with the bedrooms over it
  b.shell(8, 30, 0, 7, o);
  b.shell(8, 30, -8, 3, o);
  b.row(8, 30, -8, BLOCK.PLANKS);
  b.door(0, 0, 'oak', WALL.STONE);
  b.door(38, 0, 'oak', WALL.STONE);
  for (const x of [8, 30]) { b.door(x, 0, 'oak', WALL.STONE); b.door(x, -8, 'oak', WALL.STONE); }
  // the dungeon
  b.row(0, 38, 4, S);
  b.col(0, 1, 3, S); b.col(38, 1, 3, S);
  b.room(1, 37, 4, 3, WALL.STONE);
  b.ladder(6, -13, 3);
  // roofs, battlements and flags
  for (const x of [0, 30]) {
    b.gable(x - 1, x + 9, -17, 'brick');
    b.flag(x + 4, -23, BLOCK.RED_WOOL);
  }
  crown(b, 9, 29, -12);
  // gate arches and arrow slits
  b.set(0, -3, BLOCK.RED_TILE); b.set(38, -3, BLOCK.RED_TILE);
  for (const x of [3, 4, 33, 34]) for (const y of [-3, -7, -11, -15]) b.window(x, x, y, y + 1);
  for (const x of [12, 13, 25, 26]) b.window(x, x, -5, -3);
  b.window(18, 20, -6, -3, WALL.BRICK);
  for (const x of [13, 18, 20, 25]) b.window(x, x, -11, -10);
  // great hall: throne, long table, banners
  b.set(19, -1, BLOCK.CHAIR); b.set(18, -1, BLOCK.YELLOW_WOOL); b.set(20, -1, BLOCK.YELLOW_WOOL);
  b.set(19, -4, BLOCK.PICTURE);
  for (let x = 11; x <= 15; x++) b.set(x, -1, BLOCK.TABLE);
  b.set(10, -1, BLOCK.CHAIR); b.set(16, -1, BLOCK.CHAIR);
  for (let x = 23; x <= 27; x++) b.set(x, -1, BLOCK.RUG);
  for (const x of [11, 16, 22, 27]) b.set(x, -5, BLOCK.BANNER);
  for (const x of [13, 19, 25]) b.lantern(x, -7);
  for (const x of [9, 29]) b.lamp(x, -3);
  // royal bedrooms upstairs
  b.set(10, -9, BLOCK.SOFT_BED); b.set(12, -9, BLOCK.RUG); b.set(15, -9, BLOCK.CHEST);
  b.set(18, -9, BLOCK.GOLD_BED); b.set(20, -9, BLOCK.RUG); b.set(22, -9, BLOCK.CHEST);
  b.set(25, -9, BLOCK.TABLE); b.set(26, -9, BLOCK.CHAIR); b.set(28, -9, BLOCK.PLANT_POT);
  b.set(16, -11, BLOCK.PICTURE); b.set(23, -11, BLOCK.BANNER); b.lamp(10, -11); b.lamp(28, -11);
  // tower rooms: armory, kitchen, library, lookout
  b.set(2, -1, BLOCK.WORKBENCH); b.set(3, -1, BLOCK.CHEST); b.lamp(4, -3);
  b.set(33, -1, BLOCK.FURNACE); b.set(34, -1, BLOCK.FURNACE); b.set(36, -1, BLOCK.TABLE); b.lamp(35, -3);
  b.set(2, -5, BLOCK.BED); b.set(4, -5, BLOCK.RUG); b.lamp(3, -7);
  b.set(33, -5, BLOCK.BED); b.set(35, -5, BLOCK.CHEST); b.lamp(32, -7);
  for (const x of [1, 2, 3]) { b.set(x, -10, BLOCK.SHELF); b.set(x, -11, BLOCK.SHELF); }
  b.set(4, -9, BLOCK.CHAIR); b.set(5, -9, BLOCK.TABLE); b.lamp(7, -11);
  for (const x of [33, 34, 35]) { b.set(x, -10, BLOCK.SHELF); b.set(x, -11, BLOCK.SHELF); }
  b.set(36, -9, BLOCK.CHAIR); b.lamp(31, -11);
  b.set(2, -13, BLOCK.CHEST); b.lamp(4, -15); b.set(33, -13, BLOCK.TABLE); b.set(34, -13, BLOCK.CHAIR); b.lamp(34, -15);
  b.ladder(36, -13, -1);
  b.ladder(6, -13, 3);
  // dungeon
  for (const x of [14, 22, 30]) b.col(x, 1, 3, BLOCK.FENCE);
  for (const x of [3, 11, 18, 26, 34]) b.set(x, 2, BLOCK.TORCH);
  b.set(12, 3, BLOCK.CHEST); b.set(20, 3, BLOCK.CHEST); b.set(28, 3, BLOCK.TABLE); b.set(36, 3, BLOCK.CHEST);
  b.row(-3, -1, 0, S); b.row(39, 41, 0, S);
  b.post(-3, -1); b.post(41, -1);
}

function grand(b) {
  const S = BLOCK.STONE;
  const o = { side: S, base: S, top: S, back: WALL.STONE };
  // curtain halls between the towers
  b.shell(6, 14, 0, 3, o); b.shell(44, 52, 0, 3, o);
  // outer towers, then the tall inner ones
  for (const x of [0, 52]) storeys(b, x, x + 6, [0, -4, -8], o);
  for (const x of [14, 38]) storeys(b, x, x + 6, [0, -4, -8, -12], o);
  // the keep: throne room, ballroom and the royal floor
  b.shell(20, 38, 0, 7, o);
  b.shell(20, 38, -8, 3, o);
  b.shell(20, 38, -12, 3, o);
  b.door(0, 0, 'oak', WALL.STONE); b.door(58, 0, 'oak', WALL.STONE);
  for (const x of [6, 14, 20, 38, 44, 52]) b.door(x, 0, 'oak', WALL.STONE);
  for (const x of [20, 38]) { b.door(x, -8, 'oak', WALL.STONE); b.door(x, -12, 'oak', WALL.STONE); }
  // the dungeon
  b.row(5, 53, 4, S);
  b.col(5, 1, 3, S); b.col(53, 1, 3, S);
  b.room(6, 52, 4, 3, WALL.STONE);
  for (const x of [4, 17, 41, 54]) b.ladder(x, x === 4 || x === 54 ? -9 : -13, -1);
  b.ladder(19, -13, 3);
  b.ladder(36, -13, -1);
  // roofs, battlements, flags
  for (const x of [0, 52]) { b.gable(x, x + 6, -13, 'slate'); b.flag(x + 3, -17, BLOCK.YELLOW_WOOL); }
  for (const x of [14, 38]) { b.gable(x - 1, x + 7, -17, 'slate'); b.flag(x + 3, -22, BLOCK.RED_WOOL); }
  b.gable(21, 37, -17, 'brick', 6);
  b.flag(29, -23, BLOCK.YELLOW_WOOL);
  crown(b, 7, 13, -4); crown(b, 45, 51, -4);
  b.set(28, -19, BLOCK.YELLOW_GLASS); b.set(29, -19, BLOCK.YELLOW_GLASS); b.set(30, -19, BLOCK.YELLOW_GLASS);
  for (const x of [2, 3, 55, 56]) for (const y of [-3, -7, -11]) b.window(x, x, y, y + 1);
  for (const x of [15, 39]) for (const y of [-3, -7, -11, -15]) b.window(x, x, y, y + 1);
  for (const x of [23, 24, 34, 35]) b.window(x, x, -6, -3);
  b.window(28, 30, -6, -4, WALL.BRICK);
  for (const x of [24, 29, 34]) { b.window(x, x, -11, -10); b.window(x, x, -15, -14); }
  // throne room
  b.set(29, -1, BLOCK.CHAIR); b.set(28, -1, BLOCK.YELLOW_WOOL); b.set(30, -1, BLOCK.YELLOW_WOOL);
  b.set(29, -3, BLOCK.PICTURE);
  for (let x = 23; x <= 27; x++) b.set(x, -1, BLOCK.RUG);
  for (let x = 31; x <= 35; x++) b.set(x, -1, BLOCK.RUG);
  for (const x of [22, 26, 32, 35]) b.set(x, -5, BLOCK.BANNER);
  for (const x of [25, 29, 33]) b.lantern(x, -7);
  b.lamp(21, -3); b.lamp(37, -3);
  // ballroom floor, then the royal bedroom
  b.set(22, -9, BLOCK.TABLE); b.set(23, -9, BLOCK.TABLE); b.set(24, -9, BLOCK.CHAIR); b.set(33, -9, BLOCK.CHAIR); b.set(34, -9, BLOCK.TABLE); b.set(35, -9, BLOCK.TABLE);
  b.pot(27, -9, BLOCK.BLOSSOM_LEAVES); b.pot(31, -9, BLOCK.BLOSSOM_LEAVES); b.lantern(29, -11); b.lamp(21, -11); b.lamp(37, -11);
  b.set(23, -13, BLOCK.GOLD_BED); b.set(25, -13, BLOCK.RUG); b.set(27, -13, BLOCK.CHEST);
  b.set(32, -13, BLOCK.GOLD_BED); b.set(34, -13, BLOCK.RUG); b.set(35, -13, BLOCK.CHEST);
  b.set(29, -15, BLOCK.PICTURE); b.lamp(21, -15); b.lamp(37, -15);
  // curtain halls: armory and kitchen
  b.set(8, -1, BLOCK.WORKBENCH); b.set(9, -1, BLOCK.CHEST); b.set(11, -1, BLOCK.CHEST); b.set(10, -2, BLOCK.BANNER); b.lamp(12, -3);
  b.set(46, -1, BLOCK.FURNACE); b.set(47, -1, BLOCK.FURNACE); b.set(49, -1, BLOCK.TABLE); b.set(50, -1, BLOCK.CHAIR); b.set(48, -2, BLOCK.SHELF); b.lamp(50, -3);
  // towers
  b.set(2, -1, BLOCK.CHEST); b.set(56, -1, BLOCK.CHEST);
  b.set(2, -5, BLOCK.BED); b.set(55, -5, BLOCK.BED);
  b.set(2, -9, BLOCK.TABLE); b.set(56, -9, BLOCK.TABLE);
  for (const x of [1, 57]) for (const y of [-3, -7, -11]) b.lamp(x, y);
  for (const x of [15, 16]) { b.set(x, -6, BLOCK.SHELF); b.set(x, -7, BLOCK.SHELF); }
  for (const x of [42, 43]) { b.set(x, -6, BLOCK.SHELF); b.set(x, -7, BLOCK.SHELF); }
  b.set(16, -9, BLOCK.BED); b.set(42, -9, BLOCK.SOFT_BED);
  b.set(16, -13, BLOCK.CHEST); b.set(42, -13, BLOCK.CHEST);
  for (const y of [-3, -7, -11, -15]) { b.lamp(18, y); b.lamp(40, y); }
  // dungeon
  for (const x of [13, 24, 34, 45]) b.col(x, 1, 3, BLOCK.FENCE);
  for (const x of [9, 16, 29, 40, 49]) b.set(x, 2, BLOCK.TORCH);
  b.set(10, 3, BLOCK.CHEST); b.set(28, 3, BLOCK.CHEST); b.set(30, 3, BLOCK.CHEST); b.set(48, 3, BLOCK.TABLE);
}

function wizard(b) {
  const T = BLOCK.PURPLE_TILE;
  const o = { side: T, base: BLOCK.STONE, top: BLOCK.PLANKS, back: WALL.STONE };
  // four rooms stacked a little crooked
  b.shell(2, 12, 0, 3, o);
  b.shell(3, 11, -4, 3, o);
  b.shell(4, 12, -8, 3, o);
  b.shell(3, 11, -12, 3, o);
  b.row(2, 12, 0, BLOCK.STONE);
  b.row(2, 12, -4, BLOCK.PLANKS); b.row(3, 12, -8, BLOCK.PLANKS); b.row(3, 12, -12, BLOCK.PLANKS);
  b.door(2, 0, 'spruce', WALL.STONE);
  b.door(12, 0, 'spruce', WALL.STONE);
  b.ladder(10, -13, -1, 'spruce');
  // the hat: a wide brim and a tall cone that bends over at the tip
  b.row(0, 14, -16, BLOCK.PURPLE_WOOL);
  let l = 2;
  let r = 12;
  for (let y = -17; l < r; y -= 2, l++, r--) { b.row(l, r, y, T); b.row(l, r, y - 1, T); }
  b.set(7, -27, T); b.set(8, -27, T); b.set(8, -28, T); b.set(9, -28, T); b.set(10, -28, T); b.set(11, -28, BLOCK.YELLOW_WOOL);
  for (const [x, y] of [[4, -18], [9, -19], [6, -22], [8, -24], [11, -17]]) b.set(x, y, BLOCK.YELLOW_WOOL);
  b.set(0, -15, BLOCK.PAPER_LANTERN); b.set(14, -15, BLOCK.PAPER_LANTERN);
  // balcony with a telescope
  b.row(13, 15, -8, BLOCK.PLANKS);
  for (const x of [13, 14, 15]) { b.set(x, -9, BLOCK.FENCE); b.air(x, -10); b.air(x, -11); }
  b.door(12, -8, 'spruce', WALL.STONE);
  // round blue windows
  b.window(5, 6, -3, -2); b.window(6, 7, -7, -6, WALL.MOON); b.window(7, 8, -11, -10); b.window(6, 7, -15, -14, WALL.MOON);
  // study, potion room, library, bedroom
  b.set(4, -1, BLOCK.TABLE); b.set(5, -1, BLOCK.CHAIR); b.set(7, -1, BLOCK.CHEST); b.set(4, -3, BLOCK.CANDLE); b.set(4, -2, BLOCK.SHELF); b.lamp(8, -3);
  b.set(4, -5, BLOCK.FURNACE); b.pot(5, -5, BLOCK.MUSHROOM); b.set(6, -5, BLOCK.WORKBENCH); b.pot(8, -5, BLOCK.BLUEBELL);
  b.set(4, -6, BLOCK.SHELF); b.set(5, -6, BLOCK.SHELF); b.set(4, -7, BLOCK.CANDLE); b.lamp(9, -7);
  for (const x of [5, 6]) { b.set(x, -10, BLOCK.SHELF); b.set(x, -11, BLOCK.SHELF); }
  b.set(9, -9, BLOCK.CHAIR); b.set(11, -10, BLOCK.PICTURE); b.lamp(9, -11);
  b.set(4, -13, BLOCK.SOFT_BED); b.set(6, -13, BLOCK.RUG); b.set(8, -13, BLOCK.CHEST); b.set(5, -15, BLOCK.BANNER); b.lamp(9, -15);
  b.set(-2, -1, BLOCK.MUSHROOM); b.set(16, -1, BLOCK.MUSHROOM);
  b.post(-1, -1); b.post(15, -1);
}

function princess(b) {
  const W = BLOCK.WHITE_TILE;
  const o = { side: W, base: W, top: W, back: WALL.PLASTER };
  // side towers
  for (const x of [0, 30]) storeys(b, x, x + 6, [0, -4, -8], o);
  // the hall and the rooms above it
  b.shell(6, 30, 0, 4, o);
  b.shell(6, 30, -5, 3, o);
  // the tall middle tower
  b.shell(13, 23, -9, 3, o);
  b.door(0, 0, 'oak', WALL.PLASTER); b.door(36, 0, 'oak', WALL.PLASTER);
  b.door(6, 0, 'oak', WALL.PLASTER); b.door(30, 0, 'oak', WALL.PLASTER);
  b.ladder(8, -6, -1);
  b.ladder(22, -10, -1);
  b.ladder(2, -9, -1);
  b.ladder(34, -9, -1);
  // pointed roofs in blue and purple
  for (const x of [0, 30]) {
    const top = cone(b, x - 1, x + 7, -13, BLOCK.BLUE_TILE, BLOCK.PURPLE_TILE);
    b.flag(x + 3, top, BLOCK.PURPLE_WOOL);
  }
  const top = cone(b, 13, 23, -14, BLOCK.PURPLE_TILE, BLOCK.BLUE_TILE);
  b.flag(18, top, BLOCK.RED_WOOL);
  crown(b, 7, 12, -9, W); crown(b, 24, 29, -9, W);
  // a red jewel window high in the middle, and pink windows
  b.set(17, -12, BLOCK.RED_GLASS); b.set(19, -12, BLOCK.RED_GLASS);
  b.window(17, 19, -12, -11, WALL.GLASS);
  for (const x of [10, 14, 22, 26]) b.window(x, x, -3, -2);
  for (const x of [11, 17, 19, 27]) b.window(x, x, -8, -7);
  for (const x of [4, 32]) for (const y of [-3, -7, -11]) b.window(x, x, y, y + 1);
  // hall
  b.set(18, -1, BLOCK.CHAIR); b.set(17, -1, BLOCK.PURPLE_WOOL); b.set(19, -1, BLOCK.PURPLE_WOOL);
  for (let x = 12; x <= 15; x++) b.set(x, -1, BLOCK.RUG);
  for (let x = 21; x <= 24; x++) if (x !== 22) b.set(x, -1, BLOCK.RUG);
  b.pot(10, -1, BLOCK.BLOSSOM_LEAVES); b.pot(27, -1, BLOCK.BLOSSOM_LEAVES);
  b.set(18, -3, BLOCK.PICTURE); b.set(12, -3, BLOCK.BANNER); b.set(24, -3, BLOCK.BANNER);
  b.lantern(14, -4); b.lantern(21, -4); b.lamp(7, -3); b.lamp(29, -3);
  // bedrooms
  b.set(10, -6, BLOCK.GOLD_BED); b.set(12, -6, BLOCK.RUG); b.pot(14, -6, BLOCK.POPPY);
  b.set(17, -6, BLOCK.TABLE); b.set(18, -6, BLOCK.CHAIR); b.set(20, -6, BLOCK.CHEST);
  b.set(25, -6, BLOCK.SOFT_BED); b.set(27, -6, BLOCK.RUG); b.set(28, -6, BLOCK.CHEST);
  b.set(15, -8, BLOCK.PICTURE); b.set(24, -8, BLOCK.BANNER); b.lamp(9, -8); b.lamp(29, -8);
  b.set(16, -10, BLOCK.CHEST); b.set(19, -10, BLOCK.CHAIR); b.set(20, -10, BLOCK.TABLE); b.lamp(15, -11); b.lamp(21, -11);
  // towers
  b.set(3, -1, BLOCK.CHEST); b.set(33, -1, BLOCK.TABLE); b.set(32, -1, BLOCK.CHAIR);
  b.set(4, -5, BLOCK.SOFT_BED); b.set(32, -5, BLOCK.BED);
  for (const x of [3, 4]) { b.set(x, -10, BLOCK.SHELF); }
  b.set(32, -9, BLOCK.TABLE); b.set(31, -9, BLOCK.CHAIR);
  for (const y of [-3, -7, -11]) { b.lamp(5, y); b.lamp(31, y); }
  // rose bushes
  for (const x of [-3, 39]) { b.clump(x, -2, 1.5, 1, BLOCK.BLOSSOM_LEAVES); }
  b.flowers(-6, -5, -1); b.flowers(41, 42, -1);
}

function lighthouse(b) {
  const bands = [BLOCK.RED_WOOL, BLOCK.WHITE_WOOL];
  const floors = [0, -4, -8, -12];
  floors.forEach((f, i) => b.shell(2, 10, f, 3, { side: bands[i % 2], base: bands[(i + 1) % 2], top: bands[i % 2], back: WALL.PLASTER }));
  b.row(2, 10, 0, BLOCK.STONE);
  b.door(2, 0, 'oak', WALL.PLASTER);
  b.door(10, 0, 'oak', WALL.PLASTER);
  b.ladder(3, -17, -1);
  // the lamp room: glass all round, on a wider gallery
  b.row(0, 12, -16, BLOCK.BLACK_TILE);
  b.set(3, -16, BLOCK.LADDER);
  for (let y = -19; y <= -17; y++) {
    for (let x = 3; x <= 9; x++) if (!(x === 3 && y === -17)) { b.air(x, y); b.wall(x, y, WALL.GLASS); }
  }
  b.wall(3, -17, WALL.GLASS);
  for (const x of [2, 10]) b.col(x, -19, -17, BLOCK.YELLOW_GLASS);
  for (const x of [0, 1, 11, 12]) { b.set(x, -17, BLOCK.FENCE); b.air(x, -18); }
  b.set(6, -17, BLOCK.YELLOW_WOOL); b.set(6, -18, BLOCK.LANTERN);
  b.lantern(5, -19); b.lantern(7, -19);
  b.row(1, 11, -20, BLOCK.BLACK_TILE);
  b.gable(2, 10, -21, 'brick');
  b.set(6, -26, BLOCK.PILLAR);
  b.window(6, 7, -3, -2); b.window(6, 7, -7, -6); b.window(6, 7, -11, -10);
  b.set(8, -1, BLOCK.CHEST); b.set(9, -1, BLOCK.WORKBENCH);
  b.set(6, -5, BLOCK.TABLE); b.set(7, -5, BLOCK.CHAIR);
  b.set(6, -9, BLOCK.BED); b.set(8, -9, BLOCK.RUG);
  b.set(7, -13, BLOCK.CHAIR); b.set(8, -15, BLOCK.PICTURE);
  for (const y of [-3, -7, -11, -15]) b.lamp(9, y);
  // the keeper's cottage
  b.shell(11, 20, 0, 3, { side: BLOCK.WHITE_TILE, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER });
  b.col(11, -3, -3, BLOCK.WHITE_TILE);
  b.col(10, -3, -3, BLOCK.RED_WOOL);
  b.door(11, 0, 'oak', WALL.PLASTER);
  b.door(20, 0, 'oak', WALL.PLASTER);
  b.gable(11, 21, -5, 'slate', 4);
  // the cottage roof runs right up to the tower, so no dark pocket is left
  b.row(11, 12, -6, BLOCK.SLATE_TILES);
  b.row(11, 13, -7, BLOCK.SLATE_TILES);
  b.row(11, 14, -8, BLOCK.SLATE_TILES);
  b.window(15, 16, -3, -2);
  b.set(13, -1, BLOCK.BED); b.set(17, -1, BLOCK.TABLE); b.set(18, -1, BLOCK.CHAIR); b.lamp(14, -3); b.lamp(18, -3);
  // rocks and the sea
  b.set(1, -1, BLOCK.SLOPE_STONE); b.row(-1, 1, 0, BLOCK.STONE);
  b.set(0, -1, BLOCK.HALF_STONE);
  b.row(-12, -3, 0, BLOCK.WATER); b.row(-12, -3, 1, BLOCK.WATER); b.row(-10, -4, 2, BLOCK.WATER);
  b.col(-13, 0, 1, BLOCK.STONE); b.col(-2, 0, 2, BLOCK.STONE);
  b.row(-13, -11, 2, BLOCK.STONE); b.row(-11, -3, 3, BLOCK.STONE); b.set(-3, 2, BLOCK.STONE);
  b.set(21, -1, BLOCK.STONE_LANTERN);
}

/** A round clock face with two hands, built into the front of the tower. */
function face(b, cx, cy) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const d = dx * dx + dy * dy;
      if (d <= 11) b.set(cx + dx, cy + dy, BLOCK.WHITE_TILE);
      else if (d <= 21) b.set(cx + dx, cy + dy, BLOCK.YELLOW_TILE);
    }
  }
  for (const [dx, dy] of [[0, -3], [3, 0], [0, 3], [-3, 0]]) b.set(cx + dx, cy + dy, BLOCK.BLACK_TILE);
  b.set(cx, cy, BLOCK.BLACK_TILE); b.set(cx, cy - 1, BLOCK.BLACK_TILE); b.set(cx + 1, cy, BLOCK.BLACK_TILE);
  b.set(cx, cy - 2, BLOCK.BLACK_TILE);
}

function clock(b) {
  const o = { side: BLOCK.BRICK, base: BLOCK.PLANKS, top: BLOCK.SANDSTONE, back: WALL.BRICK };
  storeys(b, 1, 11, [0, -4, -8], o);
  b.row(1, 11, 0, BLOCK.STONE);
  b.door(1, 0, 'oak', WALL.BRICK);
  b.door(11, 0, 'oak', WALL.BRICK);
  b.ladder(2, -9, -1);
  b.fill(1, 11, -21, -13, BLOCK.BRICK);
  b.row(0, 12, -12, BLOCK.SANDSTONE);
  face(b, 6, -17);
  b.row(0, 12, -22, BLOCK.SANDSTONE);
  b.gable(0, 12, -23, 'jade', 4);
  b.flag(6, -27, BLOCK.YELLOW_WOOL);
  b.window(5, 7, -3, -2); b.window(5, 7, -7, -6); b.window(5, 7, -11, -10);
  b.set(4, -1, BLOCK.CHAIR); b.set(5, -1, BLOCK.TABLE); b.set(9, -1, BLOCK.CHEST);
  b.set(5, -5, BLOCK.WORKBENCH); b.set(8, -5, BLOCK.TABLE); b.set(9, -5, BLOCK.CHAIR); b.set(8, -7, BLOCK.PICTURE);
  b.set(5, -9, BLOCK.BED); b.set(7, -9, BLOCK.RUG); b.set(9, -9, BLOCK.CHEST); b.set(9, -11, BLOCK.BANNER);
  for (const y of [-3, -7, -11]) { b.lamp(3, y); b.lamp(10, y); }
  b.post(-3, -1); b.post(15, -1);
  b.tree(-6, 4); b.tree(18, 4);
}

export const CASTLES = [
  entry({ id: 'watchtower', name: 'Watchtower', group: G, icon: '🗼', line: 'Climb three rooms to a lookout' }, watchtower),
  entry({ id: 'small-fort', name: 'Small Fort', group: G, icon: '🛡️', line: 'Timber walls, two watch decks and a camp' }, fort),
  entry({ id: 'castle', name: 'Castle', group: G, icon: '🏰', line: 'Great hall, towers, bedrooms and a dungeon' }, castle),
  entry({ id: 'grand-castle', name: 'Grand Castle', group: G, icon: '👑', line: 'Throne room, four towers and royal rooms' }, grand),
  entry({ id: 'wizard-tower', name: 'Wizard Tower', group: G, icon: '🔮', line: 'A crooked purple tower with a starry hat' }, wizard),
  entry({ id: 'princess-castle', name: 'Princess Castle', group: G, icon: '🎀', line: 'White walls and tall blue and purple roofs' }, princess),
  entry({ id: 'lighthouse', name: 'Lighthouse', group: G, icon: '🚨', line: 'Red and white, a big lamp and the sea' }, lighthouse),
  entry({ id: 'clock-tower', name: 'Clock Tower', group: G, icon: '🕰️', line: 'A tall brick tower with a great clock' }, clock),
];

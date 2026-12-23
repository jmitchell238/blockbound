/** Snow time and holidays. y = 0 is the floor, level with the turf. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Snow & Holidays';
const BRIGHT = [BLOCK.RED_WOOL, BLOCK.YELLOW_WOOL, BLOCK.BLUE_WOOL, BLOCK.PURPLE_WOOL, BLOCK.ORANGE_WOOL];

/** Snow on the ground, over the columns given. */
function snowy(b, x0, x1) {
  for (let x = x0; x <= x1; x++) if (b.id(x, 0) == null) b.set(x, 0, BLOCK.SNOW);
}

/** Hollow out a room of rows up from the floor, each row with its own width. */
function hollowOut(b, rows, back) {
  rows.forEach(([x0, x1], i) => { for (let x = x0; x <= x1; x++) { b.air(x, -1 - i); b.wall(x, -1 - i, back); } });
}

function igloo(b) {
  const W = BLOCK.WHITE_TILE;
  const cx = 16;
  const within = (x, y, rx, ry) => ((x - cx) / rx) ** 2 + ((y + 0.5) / ry) ** 2 <= 1;
  // blocks of snow laid like bricks
  b.shape(cx - 12, cx + 12, -12, -1, (x, y) => within(x, y, 10.6, 11.8),
    (x, y) => ((x + (y & 1) * 2) & 3) && y % 3 ? W : BLOCK.WHITE_WOOL);
  // a little tunnel door each side
  for (const [a, z, door] of [[0, 6, 0], [26, 32, 32]]) {
    b.fill(a, z, -3, -1, W);
    b.row(a + 1, z - 1, -4, W);
    for (let x = a ? a - 2 : 1; x <= (a ? z - 1 : z + 2); x++) for (const y of [-2, -1]) { b.air(x, y); b.wall(x, y, WALL.PINE); }
    b.door(door, 0, 'spruce', WALL.PINE);
  }
  b.row(0, 32, 0, inWood(BLOCK.PLANKS, 'spruce'));
  b.room(cx - 7, cx + 7, 0, 4, WALL.PLASTER);
  hollowOut(b, [[cx - 8, cx + 8], [cx - 8, cx + 8], [cx - 8, cx + 8], [cx - 7, cx + 7], [cx - 6, cx + 6], [cx - 4, cx + 4]], WALL.PLASTER);
  b.door(0, 0, 'spruce', WALL.PINE); b.door(32, 0, 'spruce', WALL.PINE);
  b.bed(8, -1, BLOCK.SOFT_BED); b.set(11, -1, BLOCK.CHAIR); b.set(12, -1, BLOCK.TABLE); b.pot(12, -2, 'berries');
  b.set(cx, -1, BLOCK.CAMPFIRE); b.set(cx - 2, -1, BLOCK.RUG); b.set(cx + 2, -1, BLOCK.RUG);
  b.bed(20, -1, BLOCK.BED); b.set(23, -1, BLOCK.CHEST);
  b.set(13, -5, BLOCK.PICTURE); b.lamp(10, -4); b.lamp(22, -4); b.lantern(cx, -7);
  b.tree(-6, 6, BLOCK.SNOWY_SPRUCE_LEAVES, undefined, true);
  b.tree(38, 6, BLOCK.SNOWY_SPRUCE_LEAVES, undefined, true);
  snowy(b, -10, 42);
}

function snowman(b) {
  const W = BLOCK.WHITE_WOOL;
  const K = BLOCK.BLACK_WOOL;
  const R = BLOCK.RED_WOOL;
  const cx = 14;
  // three balls of snow, h rows up from the ground
  const ball = (h, rx, ry) => b.shape(cx - Math.ceil(rx), cx + Math.ceil(rx), -Math.floor(h + ry), -1,
    (x, y) => ((x - cx) / rx) ** 2 + ((-y - h) / ry) ** 2 <= 1, W);
  ball(6, 10.4, 6.4);
  ball(15.5, 7.4, 4.8);
  ball(22, 5.6, 4.4);
  b.fill(cx - 8, cx + 8, -2, -1, W);
  // arms, with mittens
  for (const d of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = cx + d * (7 + i);
      b.set(x, -15 - i, inWood(BLOCK.PLANKS, 'spruce')); b.set(x, -16 - i, inWood(BLOCK.PLANKS, 'spruce'));
    }
    b.fill(cx + d * 12 - 1, cx + d * 12 + 1, -23, -21, R);
  }
  // scarf, buttons and face
  b.row(cx - 5, cx + 5, -19, R); b.row(cx - 4, cx + 4, -18, R); b.fill(cx - 5, cx - 3, -17, -13, R);
  for (const y of [-15, -12, -9, -7]) b.set(cx, y, K);
  b.fill(cx - 3, cx - 2, -24, -23, K); b.fill(cx + 2, cx + 3, -24, -23, K);
  b.row(cx, cx + 6, -22, BLOCK.ORANGE_WOOL);
  for (const [x, y] of [[-3, -21], [-2, -20], [-1, -20], [0, -20], [1, -20], [2, -20], [3, -21]]) b.set(cx + x, y, K);
  // top hat
  b.row(cx - 6, cx + 6, -26, K);
  b.row(cx - 4, cx + 4, -27, R);
  b.fill(cx - 4, cx + 4, -29, -28, K);
  // a warm room in the bottom ball
  b.row(cx - 8, cx + 8, 0, inWood(BLOCK.PLANKS, 'birch'));
  b.room(cx - 6, cx + 6, 0, 4, WALL.PINE);
  hollowOut(b, [[cx - 7, cx + 7], [cx - 7, cx + 7]], WALL.PINE);
  b.door(cx - 8, 0, 'spruce', WALL.PINE); b.door(cx + 8, 0, 'spruce', WALL.PINE);
  b.bed(cx - 6, -1, BLOCK.SOFT_BED); b.set(cx - 2, -1, BLOCK.CHAIR); b.set(cx - 1, -1, BLOCK.TABLE); b.set(cx, -1, BLOCK.CHAIR);
  b.pot(cx - 1, -2, 'carrot'); b.set(cx + 4, -1, BLOCK.CAMPFIRE); b.lamp(cx - 4, -3); b.lamp(cx + 2, -3);
  b.tree(cx - 18, 6, BLOCK.SNOWY_SPRUCE_LEAVES, undefined, true);
  b.tree(cx + 18, 6, BLOCK.SNOWY_SPRUCE_LEAVES, undefined, true);
  snowy(b, cx - 22, cx + 22);
}

/** A present: a box w wide and h tall standing on the ground, with a ribbon. */
function present(b, x, w, h, color, ribbon) {
  b.fill(x, x + w - 1, -h, -1, color);
  b.col(x + (w >> 1), -h, -1, ribbon);
}

function christmasTree(b) {
  const L = BLOCK.SPRUCE_LEAVES;
  const cx = 18;
  // three tiers of branches
  for (const [h0, h1, wide, narrow] of [[5, 10, 15, 8], [11, 16, 11, 5], [17, 20, 8, 2]]) {
    for (let h = h0; h <= h1; h++) {
      const half = Math.round(wide - (wide - narrow) * (h - h0) / (h1 - h0));
      b.row(cx - half, cx + half, -h, L);
    }
  }
  // strings of lights
  let n = 0;
  for (const [h, half] of [[7, 11], [13, 7], [18, 5]]) {
    for (let x = cx - half; x <= cx + half; x += 2) {
      const sag = Math.round(2 * ((x - cx) / half) ** 2);
      b.set(x, -(h - 1 + sag), BRIGHT[n++ % BRIGHT.length]);
    }
  }
  // the star
  b.stamp(cx - 4, -29, [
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
  b.row(cx - 1, cx + 1, -21, BLOCK.RED_WOOL); b.set(cx, -22, BLOCK.RED_WOOL);
  // a room in the trunk
  const log = BLOCK.SPRUCE_WOOD;
  b.shell(cx - 5, cx + 5, 0, 3, { side: log, base: BLOCK.PLANKS, top: log, back: WALL.SPRUCE });
  b.door(cx - 5, 0, 'maple', WALL.SPRUCE); b.door(cx + 5, 0, 'maple', WALL.SPRUCE);
  b.set(cx - 3, -1, BLOCK.CHAIR); b.set(cx - 2, -1, BLOCK.TABLE); b.set(cx - 1, -1, BLOCK.CHAIR); b.set(cx - 2, -2, BLOCK.CANDLE);
  b.set(cx + 2, -1, BLOCK.CAMPFIRE); b.set(cx + 4, -1, BLOCK.CHEST); b.lamp(cx, -3); b.set(cx + 2, -3, BLOCK.BANNER);
  // presents, stepped so he can climb over them
  present(b, cx - 14, 3, 1, BLOCK.BLUE_WOOL, BLOCK.WHITE_WOOL);
  present(b, cx - 11, 3, 2, BLOCK.RED_WOOL, BLOCK.YELLOW_WOOL);
  present(b, cx - 8, 2, 1, BLOCK.PURPLE_WOOL, BLOCK.YELLOW_WOOL);
  present(b, cx + 7, 2, 1, BLOCK.ORANGE_WOOL, BLOCK.WHITE_WOOL);
  present(b, cx + 9, 3, 2, BLOCK.PURPLE_WOOL, BLOCK.WHITE_WOOL);
  present(b, cx + 12, 3, 1, BLOCK.RED_WOOL, BLOCK.WHITE_WOOL);
  b.post(cx - 17, -1); b.post(cx + 17, -1);
  snowy(b, cx - 19, cx + 19);
}

/** A lollipop on a white stick he can walk past. */
function lollipop(b, x, color) {
  b.walls(x, x, -4, -1, WALL.PLASTER);
  b.stamp(x - 2, -9, ['.ccc.', 'cwwwc', 'cwcwc', 'cwccc', '.ccc.'], { c: color, w: BLOCK.WHITE_WOOL });
}

function gingerbread(b) {
  const P = inWood(BLOCK.PLANKS, 'pine');
  const W = BLOCK.WHITE_WOOL;
  const R = BLOCK.RED_WOOL;
  b.shell(6, 26, 0, 4, { side: P, base: P, top: P, back: WALL.PINE });
  b.shell(10, 22, -5, 3, { side: P, base: P, top: P, back: WALL.MAPLE });
  b.gable(3, 29, -6, 'spruce', 12);
  // icing all round the roof, and candy on it
  for (let i = 0; i < 12; i++) {
    for (const x of [4 + i, 28 - i]) b.set(x, -6 - i, W);
  }
  for (let x = 3; x <= 29; x++) b.set(x, -5, x % 3 === 0 && (x < 10 || x > 22) ? BLOCK.ORANGE_WOOL : W);
  b.row(15, 17, -18, W); b.set(16, -19, R);
  for (const [x, y, c] of [[8, -7, BLOCK.GREEN_WOOL], [24, -7, BLOCK.BLUE_WOOL], [9, -10, BLOCK.PURPLE_WOOL], [23, -10, R], [12, -12, BLOCK.YELLOW_WOOL], [20, -12, BLOCK.GREEN_WOOL]]) {
    b.fill(x, x + 1, y, y, c);
  }
  b.stamp(14, -15, ['.rwr.', 'rwwwr', '.rwr.'], { r: R, w: W });
  // candy cane corners, and a candy cane chimney
  for (let y = -4; y <= -3; y++) for (const x of [6, 26]) b.set(x, y, y % 2 ? R : W);
  for (let y = -20; y <= -12; y++) b.row(23, 24, y, y & 1 ? R : W);
  b.row(25, 26, -20, R);
  b.door(6, 0, 'cherry', WALL.PINE); b.door(26, 0, 'cherry', WALL.PINE);
  b.ladder(12, -6, -1);
  b.window(9, 10, -3, -2); b.window(22, 23, -3, -2);
  b.set(14, -1, BLOCK.CHAIR); b.set(15, -1, BLOCK.TABLE); b.set(16, -1, BLOCK.CHAIR); b.pot(15, -2, 'berries');
  b.set(19, -1, BLOCK.FURNACE); b.set(21, -1, BLOCK.CHEST); b.lamp(11, -3); b.lamp(20, -3); b.set(17, -3, BLOCK.PICTURE);
  b.bed(18, -6, BLOCK.SOFT_BED); b.set(15, -6, BLOCK.RUG); b.set(21, -6, BLOCK.SHELF); b.lamp(14, -8); b.lamp(20, -8);
  lollipop(b, -1, BLOCK.PURPLE_WOOL);
  lollipop(b, 33, BLOCK.GREEN_WOOL);
  b.flowers(2, 4, -1, [BLOCK.POPPY]); b.flowers(28, 30, -1, [BLOCK.POPPY]);
  snowy(b, -4, 36);
}

/** A small pumpkin beside the path: two steps, so he can hop over it. */
function littlePumpkin(b, x) {
  b.row(x, x + 3, -1, BLOCK.ORANGE_WOOL);
  b.row(x + 1, x + 2, -2, BLOCK.ORANGE_WOOL);
  b.set(x + 1, -3, BLOCK.GREEN_WOOL);
}

function pumpkinHouse(b) {
  const O = BLOCK.ORANGE_WOOL;
  const Y = BLOCK.YELLOW_WOOL;
  const cx = 20;
  const wide = (h) => (h <= 2 ? 11 : Math.round(15.4 * Math.sqrt(Math.max(0, 1 - ((h - 11) / 11.2) ** 2))));
  for (let h = 1; h <= 21; h++) {
    const w = wide(h);
    b.row(cx - w, cx + w, -h, O);
    // ribs that bend with its round sides
    for (const part of [-0.68, 0.68]) b.set(cx + Math.round(w * part), -h, BLOCK.ORANGE_TILE);
  }
  // a jolly face
  b.mirrored(cx - 8, -17, [
    '...y.....',
    '..yyy....',
    '.yyyyy...',
    'yyyyyyy..',
    '.........',
    '.......yy',
    '......yyy',
    'y........',
    'yyyyyyyyy',
    '.yyooyyyy',
    '..yyyyooy',
    '....yyyyy',
  ], { y: BLOCK.BLACK_WOOL, o: Y });
  // stalk and leaves
  b.fill(cx - 1, cx + 1, -25, -22, BLOCK.GREEN_TILE);
  b.row(cx + 2, cx + 4, -25, BLOCK.GREEN_TILE);
  b.row(cx - 6, cx - 2, -23, BLOCK.GREEN_WOOL); b.row(cx - 5, cx - 3, -24, BLOCK.GREEN_WOOL); b.row(cx - 4, cx - 2, -22, BLOCK.GREEN_WOOL);
  // the room inside
  b.row(cx - 11, cx + 11, 0, BLOCK.PLANKS);
  b.room(cx - 10, cx + 10, 0, 4, WALL.SAND);
  b.door(cx - 11, 0, 'maple', WALL.SAND); b.door(cx + 11, 0, 'maple', WALL.SAND);
  b.bed(cx - 9, -1, BLOCK.SOFT_BED); b.set(cx - 6, -1, BLOCK.RUG);
  b.set(cx - 3, -1, BLOCK.CHAIR); b.set(cx - 2, -1, BLOCK.TABLE); b.set(cx - 1, -1, BLOCK.CHAIR); b.pot(cx - 2, -2, 'pumpkin');
  b.set(cx + 3, -1, BLOCK.CAMPFIRE); b.set(cx + 6, -1, BLOCK.FURNACE); b.set(cx + 8, -1, BLOCK.CHEST);
  b.set(cx + 1, -3, BLOCK.PICTURE); b.lamp(cx - 6, -3); b.lamp(cx + 5, -3);
  littlePumpkin(b, cx - 21); littlePumpkin(b, cx + 18);
  b.tree(cx - 25, 6, BLOCK.AUTUMN_LEAVES);
  b.tree(cx + 25, 6, BLOCK.MAPLE_LEAVES);
  b.post(cx - 16, -1); b.post(cx + 16, -1);
}

export const SNOW = [
  entry({ id: 'igloo', name: 'Igloo', group: G, icon: '🧊', line: 'Round snow walls and a warm fire' }, igloo),
  entry({ id: 'snowman', name: 'Snowman', group: G, icon: '⛄', line: 'A giant snowman with a room inside' }, snowman),
  entry({ id: 'christmas-tree', name: 'Christmas Tree', group: G, icon: '🎄', line: 'Lights, presents and a great star' }, christmasTree),
  entry({ id: 'gingerbread-house', name: 'Gingerbread House', group: G, icon: '🍭', line: 'Icing, candy and two sweet rooms' }, gingerbread),
  entry({ id: 'pumpkin-house', name: 'Pumpkin House', group: G, icon: '🎃', line: 'A big smiling pumpkin to live in' }, pumpkinHouse),
];

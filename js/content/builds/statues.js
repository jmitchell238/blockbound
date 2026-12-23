/** Big statues: pictures in blocks on a base, each with a little garden to sit in. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Big Statues';

/** A two step base over x0..x1 that he can climb. */
function base(b, x0, x1, top = BLOCK.WHITE_TILE, under = BLOCK.SANDSTONE) {
  b.row(x0 - 1, x1 + 1, -1, under);
  b.row(x0, x1, -2, top);
}

/** Flowers and a lamp on the left of x0, a lamp and a bench on the right of x1. */
function garden(b, x0, x1) {
  b.walls(x0 - 6, x0 - 2, -1, -1, WALL.FENCE_BIRCH); b.walls(x1 + 2, x1 + 9, -1, -1, WALL.FENCE_BIRCH);
  b.post(x0 - 4, -1); b.flowers(x0 - 6, x0 - 5, -1); b.flowers(x0 - 3, x0 - 2, -1);
  b.post(x1 + 3, -1); b.flowers(x1 + 2, x1 + 2, -1);
  b.set(x1 + 5, -1, BLOCK.CHAIR); b.set(x1 + 6, -1, BLOCK.TABLE); b.set(x1 + 7, -1, BLOCK.CHAIR);
  b.pot(x1 + 6, -2, BLOCK.DAISY); b.flowers(x1 + 8, x1 + 9, -1);
}

function redPanda(b) {
  const key = { o: BLOCK.ORANGE_WOOL, w: BLOCK.WHITE_WOOL, k: BLOCK.BLACK_WOOL, r: BLOCK.RED_TILE };
  base(b, 0, 28);
  // the ringed tail first, curling up behind him
  for (let x = 17; x <= 27; x++) for (let y = -6; y <= -3; y++) b.set(x, y, (x >> 1) % 2 ? BLOCK.ORANGE_WOOL : BLOCK.RED_TILE);
  for (let y = -16; y <= -7; y++) b.row(y < -14 ? 24 : 23, y < -14 ? 26 : 27, y, (y & 2) ? BLOCK.ORANGE_WOOL : BLOCK.RED_TILE);
  b.row(24, 26, -17, BLOCK.WHITE_WOOL);
  b.mirrored(2, -23, [
    '..ww......',
    '.wkkw.....',
    'wwkkwo....',
    'wwwooooooo',
    '.ooooooooo',
    '.oooowwooo',
    'oooooooooo',
    'oooowkoooo',
    'wwookkooww',
    'wwwooowwww',
    'wwwwowwwkk',
    '.wwwwwwwwk',
    '..wwwwwkkw',
    '....wwwwww',
    '....ooorrr',
    '...ooorrrr',
    '...ooorrrr',
    '..kkoorrrr',
    '..kkkorrrr',
    '.kkkkkorrr',
    '.wkwkkoooo',
  ], key);
  garden(b, -1, 29);
}

function heart(b) {
  base(b, 3, 25);
  b.mirrored(3, -20, [
    '...rrrr.....',
    '.rrrrrrr....',
    'rrrrrrrrr...',
    'rrrrrrrrrr..',
    'rrrrrrrrrrr.',
    'rrrrrrrrrrrr',
    'rrrrrrrrrrrr',
    'rrrrrrrrrrrr',
    'rrrrrrrrrrrr',
    '.rrrrrrrrrrr',
    '..rrrrrrrrrr',
    '...rrrrrrrrr',
    '....rrrrrrrr',
    '.....rrrrrrr',
    '......rrrrrr',
    '.......rrrrr',
    '........rrrr',
    '........rrrr',
  ], { r: BLOCK.RED_WOOL });
  b.stamp(5, -18, ['..ww', '.ww.', 'ww..', 'ww..', 'w...'], { w: BLOCK.WHITE_WOOL });
  b.set(5, -12, BLOCK.WHITE_WOOL);
  // two little hearts of pink blossom beside it
  for (const x of [-9, 30]) {
    b.stamp(x, -6, ['.pp.pp.', 'ppppppp', 'ppppppp', '.ppppp.', '..ppp..', '...p...'], { p: BLOCK.BLOSSOM_LEAVES });
  }
  garden(b, -9, 34);
}

function rainbow(b) {
  // Stained glass, so the sky shines through and under the arch is never dark.
  const bands = [BLOCK.RED_GLASS, BLOCK.YELLOW_GLASS, BLOCK.GREEN_GLASS, BLOCK.BLUE_GLASS];
  const cx = 29;
  const within = (x, y, rx, ry) => ((x - cx) / rx) ** 2 + ((y + 0.5) / ry) ** 2 <= 1;
  for (let y = -15; y <= -1; y++) {
    for (let x = cx - 22; x <= cx + 22; x++) {
      for (let i = 0; i < 4; i++) {
        if (within(x, y, 21.6 - i * 2, 14.6 - i * 2) && !within(x, y, 19.6 - i * 2, 12.6 - i * 2)) b.set(x, y, bands[i]);
      }
    }
  }
  // Cloud steps at both feet, up to where the arch is gentle enough to walk on.
  const high = (x) => { for (let y = -15; y <= -1; y++) if (b.id(x, y) != null) return -y; return 0; };
  for (const d of [-1, 1]) {
    let out = 0;
    while (out < 22 && high(cx + d * (out + 1)) >= high(cx + d * out) - 1) out++;
    let h = high(cx + d * out);
    for (let i = out + 1; i <= cx; i++) {
      const x = cx + d * i;
      h = Math.max(high(x), h - 1);
      if (h <= 0) break;
      for (let y = -h; y <= -1; y++) if (b.id(x, y) == null) b.set(x, y, BLOCK.WHITE_WOOL);
    }
  }
  b.flowers(cx - 8, cx - 5, -1); b.flowers(cx + 5, cx + 8, -1);
  b.post(cx - 3, -1); b.post(cx + 3, -1);
  b.flowers(cx - 2, cx + 2, -1, [BLOCK.POPPY, BLOCK.DAISY]);
}

function cat(b) {
  const key = { k: BLOCK.BLACK_WOOL, w: BLOCK.WHITE_WOOL, g: BLOCK.GREEN_WOOL, p: BLOCK.RED_WOOL, y: BLOCK.YELLOW_WOOL };
  // his base is a little house for cats
  b.shell(2, 22, 0, 3, { side: BLOCK.SANDSTONE, base: BLOCK.PLANKS, top: BLOCK.WHITE_TILE, back: WALL.PLASTER });
  b.door(2, 0, 'cherry', WALL.PLASTER); b.door(22, 0, 'cherry', WALL.PLASTER);
  b.row(1, 23, -4, BLOCK.WHITE_TILE);
  b.bed(4, -1, BLOCK.SOFT_BED); b.bed(8, -1, BLOCK.BED); b.set(11, -1, BLOCK.RUG);
  b.set(13, -1, BLOCK.CHAIR); b.set(14, -1, BLOCK.TABLE); b.set(15, -1, BLOCK.CHAIR); b.pot(14, -2, 'berries');
  b.set(19, -1, BLOCK.CHEST); b.lamp(7, -3); b.lamp(17, -3); b.set(12, -2, BLOCK.PICTURE);
  // the tail, up beside him
  b.fill(17, 25, -7, -5, BLOCK.BLACK_WOOL);
  b.fill(23, 25, -13, -8, BLOCK.BLACK_WOOL);
  b.fill(23, 25, -15, -14, BLOCK.WHITE_WOOL);
  b.mirrored(3, -27, [
    'k.........',
    'kk........',
    'kppk......',
    'kpppk.....',
    'kkkkkkkkkk',
    'kkkkkkkkkk',
    'kkkyyykkkk',
    'kkyywkykkk',
    'kkyykkykkk',
    'kkkyyykkww',
    'kkkkkkwwpp',
    'kkkkkwwwwk',
    '.kkkwwkkww',
    '..kkkwwwww',
    '.....ppppp',
    '...kkkwwyy',
    '..kkkkwwww',
    '..kkkkwwww',
    '.kkkkkkwww',
    '.kkkkkkkww',
    '.kkkkkkkkk',
    '.kkwwwkkkk',
    '.kwwwwwkkk',
  ], key);
  garden(b, 1, 23);
}

function dinosaur(b) {
  const P = BLOCK.PURPLE_WOOL;
  const D = BLOCK.PURPLE_TILE;
  const S = BLOCK.SANDSTONE;
  // tail to back, one step a column, so he can walk up it
  [1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 12, 12, 13, 13, 13, 13, 13, 12, 12, 12, 11, 11, 10, 10, 9]
    .forEach((h, i) => b.col(i + 2, -h, -1, P));
  // belly, neck and head
  b.row(19, 29, -5, S); b.row(21, 27, -6, S); b.row(23, 25, -7, S);
  for (let i = 0; i <= 14; i++) {
    const x = 28 + Math.floor(i / 3);
    b.row(x, x + 5, -9 - i, P);
    b.row(x + 4, x + 5, -9 - i, S);
  }
  b.fill(32, 42, -28, -23, P);
  b.row(33, 40, -29, P);
  b.fill(36, 37, -28, -27, BLOCK.WHITE_WOOL); b.set(37, -27, BLOCK.BLACK_WOOL); b.set(37, -28, BLOCK.BLACK_WOOL);
  b.row(37, 42, -24, BLOCK.BLACK_WOOL); b.set(36, -25, BLOCK.BLACK_WOOL);
  b.set(41, -27, BLOCK.BLACK_WOOL);
  b.set(34, -25, BLOCK.RED_WOOL); b.set(33, -25, BLOCK.RED_WOOL);
  // great legs, and spots
  b.fill(14, 19, -7, -1, D); b.fill(27, 32, -7, -1, D);
  for (const x of [15, 17, 28, 30]) b.set(x, -1, BLOCK.WHITE_TILE);
  for (const [x, y] of [[12, -6], [19, -10], [23, -11], [26, -9], [31, -14], [33, -19], [8, -2]]) b.fill(x, x + 1, y, y + 1, D);
  // a den under his tummy
  b.shell(15, 32, 0, 3, { side: D, base: BLOCK.PLANKS, top: S, back: WALL.CHERRY });
  b.door(32, 0, 'cherry', WALL.CHERRY);
  b.bed(17, -1, BLOCK.SOFT_BED); b.set(21, -1, BLOCK.CHAIR); b.set(22, -1, BLOCK.TABLE); b.set(23, -1, BLOCK.CHAIR);
  b.pot(22, -2, BLOCK.BLUEBELL); b.set(26, -1, BLOCK.RUG); b.set(29, -1, BLOCK.CHEST);
  b.lamp(20, -3); b.lamp(27, -3);
  b.tree(46, 5, BLOCK.PALM_LEAVES);
  b.post(37, -1); b.set(39, -1, BLOCK.CHAIR); b.set(40, -1, BLOCK.TABLE); b.set(41, -1, BLOCK.CHAIR); b.pot(40, -2, 'apple');
  b.flowers(34, 36, -1); b.flowers(43, 44, -1);
  b.post(-1, -1); b.flowers(-3, -2, -1);
}

function owl(b) {
  const key = {
    s: inWood(BLOCK.PLANKS, 'spruce'), p: inWood(BLOCK.PLANKS, 'pine'), w: BLOCK.WHITE_WOOL,
    y: BLOCK.YELLOW_WOOL, k: BLOCK.BLACK_WOOL, o: BLOCK.ORANGE_WOOL, c: BLOCK.SANDSTONE,
  };
  // a great mossy stump
  const log = BLOCK.WOOD;
  b.row(-1, 23, -1, BLOCK.MOSS);
  b.fill(1, 21, -4, -2, log);
  b.walls(1, 21, -4, -2, WALL.WOOD);
  b.set(0, -2, log); b.set(22, -2, log);
  b.row(1, 21, -5, BLOCK.MOSS);
  b.mirrored(1, -28, [
    's..........',
    'sss........',
    'sssss......',
    'ssssssssss.',
    'sssssssssss',
    'sswwwwwwsss',
    'swwyyyywwss',
    'swyyyyyywss',
    'swyykkkyywo',
    'swyykwkyyoo',
    'swyykkkyywo',
    'swwyyyyywws',
    'sswwwwwwwss',
    'sssssssssss',
    'sppssccccsc',
    'spppsccsccs',
    'spppscccccc',
    'spppssccsss',
    'spppscccccc',
    'spppsccsccs',
    '.sppsscccsc',
    '..sssssssss',
    '...ooosooss',
  ], key);
  b.tree(-9, 6, BLOCK.AUTUMN_LEAVES);
  garden(b, -1, 23);
}

export const STATUES = [
  entry({ id: 'red-panda', name: 'Red Panda', group: G, icon: '🐼', line: 'A giant red panda with a ringed tail', outdoor: true }, redPanda),
  entry({ id: 'heart', name: 'Giant Heart', group: G, icon: '❤️', line: 'A big red heart in a garden', outdoor: true }, heart),
  entry({ id: 'rainbow', name: 'Rainbow', group: G, icon: '🌈', line: 'Climb the clouds and walk over it', outdoor: true }, rainbow),
  entry({ id: 'cat-statue', name: 'Big Cat', group: G, icon: '🐱', line: 'A giant cat on a little cat house' }, cat),
  entry({ id: 'dinosaur', name: 'Dinosaur', group: G, icon: '🦕', line: 'Walk up his tail. A den hides below' }, dinosaur),
  entry({ id: 'owl', name: 'Wise Owl', group: G, icon: '🦉', line: 'A great owl on a mossy stump', outdoor: true }, owl),
];

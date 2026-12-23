/**
 * Bridges and a path. A bridge is never settled into the gap it crosses: tap the
 * top of one bank. Nothing of one goes below that bank.
 */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Bridges & Paths';

function wooden(b) {
  const beam = inWood(BLOCK.PLANKS, 'spruce');
  b.row(0, 18, 0, beam);
  b.row(1, 17, -1, BLOCK.PLANKS);
  b.set(0, -1, BLOCK.SLOPE_WOOD); b.set(18, -1, BLOCK.SLOPE_WOOD_L);
  // a railing behind him, between stout posts with lamps
  b.walls(1, 17, -2, -2, WALL.FENCE);
  for (const x of [1, 9, 17]) { b.col(x, -3, -2, BLOCK.WELL_POST); b.lantern(x, -4); b.walls(x, x, -4, -4, WALL.FENCE_SPRUCE); }
}

function stoneArch(b) {
  const S = BLOCK.STONE;
  for (let i = 0; i < 4; i++) {
    b.set(i, -1 - i, BLOCK.SLOPE_STONE);
    b.set(22 - i, -1 - i, BLOCK.SLOPE_STONE_L);
    if (i) { b.col(i, -i, -1, S); b.col(22 - i, -i, -1, S); }
  }
  b.row(4, 18, -4, S);
  // two round arches with a pier between them
  for (const [a, z] of [[4, 9], [13, 18]]) {
    b.set(a, -3, S); b.set(z, -3, S);
    for (const [x, y] of [[a + 1, -3], [z - 1, -3], [a, -2], [z, -2]]) b.set(x, y, BLOCK.ARCH_STONE);
  }
  b.fill(10, 12, -3, -1, S);
  // a golden keystone in the deck over each arch: the daylight comes through under it
  b.set(7, -4, BLOCK.YELLOW_GLASS); b.set(15, -4, BLOCK.YELLOW_GLASS);
  // a low wall behind him, and lamps
  b.walls(4, 18, -5, -5, WALL.STONE);
  for (const x of [4, 11, 18]) b.post(x, -5);
}

function covered(b) {
  const R = BLOCK.RED_TILE;
  b.shell(1, 21, 0, 4, { side: R, base: inWood(BLOCK.PLANKS, 'spruce'), top: R, back: WALL.MAPLE });
  b.openDoor(1, 0, 'maple', WALL.MAPLE);
  b.openDoor(21, 0, 'maple', WALL.MAPLE);
  for (const x of [3, 7, 11, 15, 18]) b.window(x, x + 1, -3, -2);
  for (const x of [5, 9, 13, 17]) b.lamp(x, -3);
  b.set(9, -1, BLOCK.CHAIR); b.set(13, -1, BLOCK.CHAIR);
  b.gable(-1, 23, -6, 'slate', 4);
  // a big red heart on the roof
  b.stamp(7, -17, [
    '.rrr...rrr.',
    'rwwrr.rrrrr',
    'rwrrrrrrrrr',
    'rrrrrrrrrrr',
    '.rrrrrrrrr.',
    '..rrrrrrr..',
    '...rrrrr...',
    '....rrr....',
  ], { r: BLOCK.RED_WOOL, w: BLOCK.WHITE_WOOL });
  // a half step up at each end
  b.set(0, 0, inWood(BLOCK.PLANKS, 'spruce')); b.set(22, 0, inWood(BLOCK.PLANKS, 'spruce'));
}

function redBridge(b) {
  const R = BLOCK.RED_TILE;
  const D = BLOCK.RED_BRIDGE;
  // half a step at a time up to the top, and down again
  const half = (x) => {
    b.set(x, -1, D);
    b.set(x + 1, -1, R);
    b.set(x + 2, -1, R); b.set(x + 2, -2, D);
    b.col(x + 3, -2, -1, R);
  };
  half(0);
  b.col(4, -2, -1, R); b.set(4, -3, D);
  b.col(5, -3, -1, R);
  b.row(6, 16, -4, D);
  b.col(6, -3, -2, R); b.set(7, -3, R);
  b.col(17, -3, -1, R);
  b.col(18, -2, -1, R); b.set(18, -3, D);
  b.col(19, -2, -1, R);
  b.col(20, -1, -1, R); b.set(20, -2, D);
  b.set(21, -1, R); b.set(22, -1, D);
  b.col(16, -3, -2, R); b.set(15, -3, R);
  // one wide round arch: nothing solid over its ends, so the daylight comes in
  for (const x of [6, 16]) { b.air(x, -2); b.air(x, -1); b.set(x, -3, BLOCK.ARCH_BRICK); }
  b.air(7, -3); b.air(15, -3);
  // lanterns hung under the arch
  for (const x of [9, 11, 13]) b.set(x, -3, BLOCK.PAPER_LANTERN);
  // a jade roofed rest at the top
  for (const x of [8, 14]) b.col(x, -7, -5, BLOCK.RED_POST);
  b.row(7, 15, -8, BLOCK.JADE_EAVE);
  b.row(8, 14, -8, BLOCK.JADE_TILES);
  b.gable(7, 15, -9, 'jade', 3);
  b.lantern(10, -7); b.lantern(12, -7);
  // stone lanterns and blossom on the banks
  b.set(-1, -1, BLOCK.STONE_LANTERN); b.set(23, -1, BLOCK.STONE_LANTERN);
  b.tree(-3, 6, BLOCK.BLOSSOM_LEAVES);
  b.tree(25, 6, BLOCK.MAPLE_LEAVES);
}

function gardenPath(b) {
  const pink = BLOCK.BLOSSOM_LEAVES;
  b.row(0, 30, 0, BLOCK.SANDSTONE);
  // the arch of blossom in the middle
  for (const x of [12, 18]) b.col(x, -4, -1, BLOCK.WELL_POST);
  b.row(11, 19, -5, inWood(BLOCK.PLANKS, 'cherry')); b.row(11, 19, -6, pink); b.row(12, 18, -7, pink); b.row(14, 16, -8, pink);
  b.set(11, -4, pink); b.set(19, -4, pink); b.set(10, -5, pink); b.set(20, -5, pink);
  b.lantern(14, -4); b.lantern(16, -4);
  // clipped hedges, round and square, with flowers between
  for (const x of [0, 7, 23, 28]) {
    b.row(x, x + 2, -1, BLOCK.LEAVES); b.set(x + 1, -2, BLOCK.LEAVES);
  }
  b.flowers(3, 4, -1); b.flowers(20, 22, -1); b.flowers(26, 27, -1);
  b.post(5, -1); b.post(10, -1); b.post(25, -1);
  b.set(14, -1, BLOCK.CHAIR); b.set(15, -1, BLOCK.TABLE); b.set(16, -1, BLOCK.CHAIR);
  b.pot(15, -2, BLOCK.POPPY);
  b.walls(2, 10, -1, -1, WALL.FENCE_BIRCH); b.walls(20, 28, -1, -1, WALL.FENCE_BIRCH);
  b.tree(-3, 5, BLOCK.BIRCH_LEAVES);
  b.tree(33, 5, BLOCK.MAPLE_LEAVES);
}

export const BRIDGES = [
  entry({ id: 'bridge', name: 'Bridge', group: G, icon: '🌉', line: 'Tap a bank: a wooden bridge with rails', snapToGround: false, outdoor: true, span: 3 }, wooden),
  entry({ id: 'stone-bridge', name: 'Stone Arch Bridge', group: G, icon: '🌁', line: 'Two stone arches and three lamps', snapToGround: false, outdoor: true, span: 4 }, stoneArch),
  entry({ id: 'covered-bridge', name: 'Covered Bridge', group: G, icon: '❤️', line: 'A red bridge house with a big heart', snapToGround: false, span: 4 }, covered),
  entry({ id: 'red-bridge', name: 'Red Garden Bridge', group: G, icon: '🏮', line: 'A curved bridge with a jade roof', snapToGround: false, outdoor: true, span: 10 }, redBridge),
  entry({ id: 'garden-path', name: 'Garden Path', group: G, icon: '🌸', line: 'Hedges, lamps and a blossom arch', outdoor: true }, gardenPath),
];

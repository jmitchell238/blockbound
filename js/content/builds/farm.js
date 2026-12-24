/** The farm and the garden: barns and pens that hold animals, crops, trees and flowers. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const G = 'Farm & Garden';
const HAY = BLOCK.YELLOW_WOOL;
const STRAW = BLOCK.HALF_SANDSTONE;
const FLOWERS = [BLOCK.POPPY, BLOCK.DAISY, BLOCK.BLUEBELL];

/** A Fence Gate on open ground, with a short fence beyond it. */
function gate(b, x, out, wood = 'oak') {
  b.set(x, -1, inWood(BLOCK.FENCE_GATE, wood));
  for (let i = 1; i <= out; i++) b.set(x + i * Math.sign(out), -1, inWood(BLOCK.FENCE, wood));
  for (let i = 1; i <= -out; i++) b.set(x - i, -1, inWood(BLOCK.FENCE, wood));
}

function barn(b) {
  const RED = BLOCK.RED_TILE;
  const WHITE = BLOCK.WHITE_TILE;
  b.gambrel(0, 23, -6, [-7, -9, -11, -12, -13, -13, -14, -14, -15, -15, -15], -16,
    { fill: RED, skin: BLOCK.SLATE_TILES, up: BLOCK.SLATE_ROOF, down: BLOCK.SLATE_ROOF_L, half: BLOCK.SLATE_EAVE });
  b.shell(1, 21, 0, 5, { side: RED, base: BLOCK.PLANKS, top: WHITE, back: WALL.BRICK });
  b.room(4, 18, -6, 5, WALL.PINE);
  b.door(1, 0, 'spruce', WALL.BRICK);
  b.door(21, 0, 'spruce', WALL.BRICK);
  // the big barn doors: two dark leaves, each with a white cross, in a white frame
  b.walls(5, 17, -5, -1, WALL.PLASTER);
  for (const x0 of [6, 12]) {
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) if (i !== j && i !== 4 - j) b.wall(x0 + i, -5 + j, WALL.SPRUCE);
    }
  }
  // hay door high in the gable, and a gold weather vane
  b.stamp(9, -15, ['wwwww', 'whhhw', 'whhhw'], { w: WHITE, h: HAY });
  b.set(11, -17, BLOCK.PILLAR); b.set(11, -18, HAY);
  b.ladder(4, -7, -1);
  // downstairs: hay stacks, tools and a feed bin
  b.set(3, -1, HAY); b.set(6, -1, BLOCK.WORKBENCH);
  b.set(16, -1, BLOCK.CHEST); b.set(18, -1, HAY); b.set(19, -1, HAY);
  b.lamp(3, -3); b.lamp(20, -4); b.lantern(7, -5); b.lantern(15, -5);
  // the loft
  b.stamp(7, -8, ['.hh......', 'hhhh....h'], { h: HAY });
  b.bed(17, -7, BLOCK.BED, true); b.set(14, -7, BLOCK.CHEST); b.pot(13, -7, 'wheat');
  b.lantern(10, -11); b.lantern(12, -11); b.lamp(5, -10); b.lamp(17, -10);
  // the grain silo next door
  b.shell(23, 27, 0, 12, { side: BLOCK.STONE, base: BLOCK.STONE, top: BLOCK.STONE, back: WALL.STONE });
  for (const y of [-5, -9]) { b.set(23, y, WHITE); b.set(27, y, WHITE); }
  b.door(23, 0, 'spruce', WALL.STONE);
  b.door(27, 0, 'spruce', WALL.STONE);
  b.steps(22, 28, -14, RED, 2); b.steps(23, 27, -16, RED);
  b.ladder(26, -10, -1);
  b.set(24, -1, HAY); b.lamp(24, -4); b.lamp(24, -9);
  for (const y of [-7, -11]) b.window(24, 25, y, y);
  // bales waiting outside
  b.stamp(-4, -2, ['.h.', 'hhh'], { h: HAY });
  // the way between barn and silo
  b.walls(22, 22, -9, -1, WALL.MAPLE);
  b.set(30, -1, HAY);
}

function stable(b) {
  const P = BLOCK.PINE_PLANKS;
  const fence = inWood(BLOCK.FENCE, 'pine');
  b.shell(1, 25, 0, 4, { side: BLOCK.PINE_WOOD, base: P, top: P, back: WALL.PINE });
  b.door(1, 0, 'pine', WALL.PINE);
  b.door(25, 0, 'pine', WALL.PINE);
  // thick straw thatch with a little vented lantern on the ridge
  b.gable(-1, 27, -6, 'sand', 4);
  // a horse's head over the stalls, so everyone knows who lives here
  b.stamp(9, -17, [
    '....b.b.',
    '....bbbm',
    '...bbbmm',
    '..bkbbmm',
    '.wbbbbbm',
    'wwbbbbbm',
    'bbb.bbbm',
    '....bbbm',
  ], { b: BLOCK.PINE_PLANKS, k: BLOCK.BLACK_WOOL, m: BLOCK.BLACK_WOOL, w: BLOCK.WHITE_WOOL });
  // the saddle room
  b.set(3, -1, inWood(BLOCK.CHEST, 'pine')); b.set(5, -1, BLOCK.WORKBENCH);
  b.set(3, -3, BLOCK.BANNER); b.set(5, -3, inWood(BLOCK.SHELF, 'pine')); b.lamp(4, -4);
  // three stalls, each with a name, straw and a hay rack
  for (const x of [7, 12, 17, 22]) { b.set(x, -1, fence); b.set(x, -2, fence); b.wall(x, -1, WALL.WOOD); b.walls(x, x, -4, -2, WALL.WOOD); }
  ['Clover', 'Biscuit', 'Maple'].forEach((name, i) => {
    const x = 8 + i * 5;
    b.pen(x, x + 3);
    b.sign(x + 1, -3, name, 'pine');
    b.set(x, -1, STRAW);
    b.set(x + 3, -2, inWood(BLOCK.SHELF, 'pine'));
    b.window(x + 2, x + 2, -3, -2);
    b.lantern(x + 2, -4);
  });
  b.set(23, -1, HAY); b.lamp(24, -4);
  // the paddock, with its gate
  b.pen(26, 32);
  gate(b, 34, 3, 'pine');
  // a fence behind the paddock, and a tall post each side of the gate and at the far end
  b.walls(26, 33, -1, -1, WALL.FENCE_PINE);
  b.walls(35, 37, -1, -1, WALL.FENCE_PINE);
  b.col(33, -2, -1, fence); b.col(35, -2, -1, fence); b.col(37, -2, -1, fence);
  b.set(29, -1, STRAW); b.set(30, -1, STRAW);
  b.set(32, -1, BLOCK.HALF_STONE);
  b.tree(40, 4);
  b.set(-3, -1, HAY); b.set(-4, -1, HAY); b.set(-3, -2, HAY);
}

function coop(b) {
  const W = BLOCK.PLASTER;
  const red = BLOCK.RED_TILE;
  // the hen house stands one step up, with a ramp at each door
  b.row(1, 9, 0, BLOCK.DIRT);
  b.shell(1, 9, -1, 3, { side: W, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER });
  b.door(1, -1, 'oak', WALL.PLASTER);
  b.door(9, -1, 'oak', WALL.PLASTER);
  b.set(0, -1, BLOCK.SLOPE_WOOD);
  b.set(10, -1, BLOCK.SLOPE_WOOD_L);
  b.gable(0, 10, -6, 'brick');
  // a rooster on the roof
  b.stamp(2, -17, ['.r.r....', '.rrr..w.', '.wkw.www', 'ywwwwwww', '.rwwwww.', '..wwwww.', '...y....'],
    { r: red, w: BLOCK.WHITE_WOOL, y: BLOCK.ORANGE_WOOL, k: BLOCK.BLACK_WOOL });
  b.set(5, -10, BLOCK.PILLAR);
  // nests of straw, perches, and a round window
  for (const x of [3, 5, 7]) b.set(x, -2, STRAW);
  for (const x of [3, 4, 6, 7]) b.set(x, -3, BLOCK.PLATFORM);
  b.window(5, 5, -4, -3, WALL.GLASS);
  b.lamp(2, -4); b.lamp(8, -4);
  b.pen(2, 8, -1);
  // the run: a low fence behind it, a tall post at its end and each side of the gate
  b.pen(12, 16);
  b.walls(11, 17, -1, -1, WALL.FENCE);
  b.wall(19, -1, WALL.FENCE);
  gate(b, 18, 1);
  for (const x of [11, 17, 19]) b.col(x, -2, -1, BLOCK.FENCE);
  b.set(13, -1, BLOCK.HALF_STONE); b.set(14, -1, BLOCK.HALF_STONE);
  b.set(16, -1, STRAW);
  b.set(-3, -1, BLOCK.CHEST); b.pot(-2, -1, 'wheat');
  b.tree(23, 4);
  b.flowers(20, 21, -1);
}

/** Four sails turning round a hub, each a wooden spar with white cloth to one side. */
function sails(b, cx, cy, long) {
  for (const [sx, sy, ox, oy] of [[1, -1, 1, 0], [1, 1, 0, 1], [-1, 1, -1, 0], [-1, -1, 0, -1]]) {
    for (let i = 1; i <= long; i++) {
      const x = cx + sx * i;
      const y = cy + sy * i;
      b.set(x, y - sy, BLOCK.SPRUCE_PLANKS);
      b.set(x, y, BLOCK.SPRUCE_PLANKS);
      if (i > 2) { b.set(x + ox, y + oy, BLOCK.WHITE_WOOL); b.set(x + ox * 2, y + oy * 2, BLOCK.WHITE_WOOL); }
    }
  }
  b.fill(cx - 1, cx + 1, cy - 1, cy + 1, BLOCK.RED_TILE);
  b.set(cx, cy, BLOCK.YELLOW_TILE);
}

function windmill(b) {
  b.shell(5, 17, 0, 3, { side: BLOCK.STONE, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.STONE });
  const up = { side: BLOCK.BRICK, base: BLOCK.PLANKS, top: BLOCK.PLANKS, back: WALL.PLASTER };
  b.shell(6, 16, -4, 3, up);
  b.shell(7, 15, -8, 3, up);
  b.door(5, 0, 'spruce', WALL.STONE);
  b.door(17, 0, 'spruce', WALL.STONE);
  b.row(4, 6, -4, BLOCK.HALF_WOOD); b.row(16, 18, -4, BLOCK.HALF_WOOD);
  b.fill(9, 13, -16, -13, BLOCK.BRICK);
  b.gable(7, 15, -17, 'spruce');
  b.ladder(8, -9, -1);
  sails(b, 11, -18, 8);
  for (const [a, z, y] of [[8, 8, -14], [7, 8, -13], [6, 6, -12], [5, 6, -11], [4, 6, -10],
    [16, 16, -10], [16, 17, -9], [17, 18, -8]]) b.walls(a, z, y, y, WALL.PLASTER);
  b.window(12, 13, -3, -2); b.window(11, 11, -7, -6); b.window(11, 11, -11, -10, WALL.MOON);
  // millstones and sacks of flour
  b.set(11, -1, BLOCK.HALF_STONE); b.set(12, -1, BLOCK.HALF_STONE); b.set(14, -1, BLOCK.WHITE_WOOL);
  b.set(15, -1, BLOCK.WHITE_WOOL); b.set(15, -2, BLOCK.WHITE_WOOL); b.lamp(10, -3);
  // the grain room
  b.stamp(11, -6, ['.hh.', 'hhhh'], { h: HAY });
  b.pot(9, -5, 'wheat'); b.set(10, -5, BLOCK.CHEST); b.lamp(12, -7);
  // the miller sleeps at the top
  b.bed(10, -9); b.set(12, -9, BLOCK.TABLE); b.set(13, -9, BLOCK.CHAIR);
  b.set(13, -11, BLOCK.PICTURE); b.lamp(9, -11);
  // wheat all round
  b.garden(-1, 3, [BLOCK.WHEAT_CROP]);
  b.garden(19, 23, [BLOCK.WHEAT_CROP]);
  b.set(4, 0, BLOCK.SANDSTONE); b.set(18, 0, BLOCK.SANDSTONE);
}

function greenhouse(b) {
  const W = BLOCK.WHITE_TILE;
  const glass = BLOCK.GLASS;
  b.shell(1, 21, 0, 4, { side: glass, base: BLOCK.DIRT, top: BLOCK.DIRT, back: WALL.GLASS });
  b.shell(1, 21, -5, 3, { side: glass, base: BLOCK.DIRT, top: glass, back: WALL.GLASS });
  // white frame and a curved glass roof
  for (const x of [1, 21]) for (const y of [0, -5, -9]) b.set(x, y, W);
  [[1, 21], [2, 20], [4, 18], [7, 15]].forEach(([a, z], i) => {
    b.row(a, z, -9 - i, glass);
    for (const x of [a, z, 6, 11, 16]) if (x >= a && x <= z) b.set(x, -9 - i, W);
    if (i) for (const x of [a + 1, z - 1]) b.set(x, -9 - i, W);
    b.walls(a, z, -9 - i, -9 - i, WALL.GLASS);
  });
  b.row(9, 13, -13, W);
  b.set(11, -14, BLOCK.GREEN_TILE);
  b.door(1, 0, 'oak', WALL.GLASS);
  b.door(21, 0, 'oak', WALL.GLASS);
  b.row(0, 2, 0, W); b.row(20, 22, 0, W);
  b.ladder(11, -6, -1);
  const low = [BLOCK.CARROT_CROP, BLOCK.PUMPKIN_CROP, BLOCK.WHEAT_CROP];
  const high = [BLOCK.BERRY_CROP, BLOCK.PUMPKIN_CROP, BLOCK.CARROT_CROP];
  for (let x = 3; x <= 19; x++) {
    if (x === 11) continue;
    b.crop(x, -1, low[Math.floor((x - 3) / 3) % 3]);
    b.crop(x, -6, high[Math.floor((x - 3) / 3) % 3]);
  }
  for (const x of [5, 9, 13, 17]) { b.lamp(x, -3); b.lamp(x, -8); }
  for (const x of [7, 15]) { b.set(x, -3, BLOCK.VINE); b.set(x, -4, BLOCK.VINE); }
  b.pot(-1, -1, BLOCK.POPPY); b.pot(23, -1, 'apple');
  b.pot(2, -6, BLOCK.LEAVES); b.pot(20, -6, BLOCK.BIRCH_LEAVES);
}

function cropField(b) {
  b.row(0, 34, 0, BLOCK.DIRT);
  const beds = [
    [2, 7, BLOCK.WHEAT_CROP], [9, 14, BLOCK.CARROT_CROP],
    [20, 25, BLOCK.PUMPKIN_CROP], [27, 32, BLOCK.BERRY_CROP],
  ];
  for (const [a, z, id] of beds) for (let x = a; x <= z; x++) b.crop(x, -1, id);
  // water channels to keep them quick
  for (const x of [8, 26]) { b.set(x, 0, BLOCK.WATER); b.set(x, 1, BLOCK.STONE); }
  b.row(15, 19, 0, BLOCK.SANDSTONE);
  gate(b, 0, -3); gate(b, 34, 3);
  b.pen(1, 33);
  // the scarecrow, high enough to walk under
  b.col(17, -2, -1, BLOCK.FENCE);
  b.stamp(14, -7, ['..hhh..', '.hhhhh.', '..yyy..', 'yrrrrry', '..bbb..'],
    { h: BLOCK.SPRUCE_PLANKS, y: BLOCK.YELLOW_WOOL, r: BLOCK.RED_WOOL, b: BLOCK.BLUE_WOOL });
  // the tool shed
  b.shell(37, 45, 0, 3, { side: BLOCK.RED_TILE, base: BLOCK.PLANKS, top: BLOCK.WHITE_TILE, back: WALL.WOOD });
  b.door(37, 0, 'spruce', WALL.WOOD);
  b.door(45, 0, 'spruce', WALL.WOOD);
  b.gable(36, 46, -5, 'slate');
  b.set(39, -1, BLOCK.WORKBENCH); b.set(41, -1, BLOCK.CHEST); b.set(43, -1, HAY);
  b.set(40, -3, BLOCK.SHELF); b.pot(44, -1, 'pumpkin'); b.lamp(42, -3);
}

/** A tree heavy with fruit. The trunk is a real tree's, so it can be picked and felled. */
function fruitTree(b, x, high, leaf, fruit) {
  b.col(x, -high, -1, leaf === BLOCK.BIRCH_LEAVES ? BLOCK.BIRCH_WOOD : BLOCK.WOOD);
  const cy = -high - 2;
  b.clump(x, cy, 3.2, 2.2, leaf, -3);
  b.clump(x, cy - 1, 2, 2, leaf, -3);
  for (const [dx, dy] of [[-2, 1], [2, 1], [0, -2], [-1, -1], [2, -1], [1, 1], [-3, 0]]) b.set(x + dx, cy + dy, fruit);
}

function orchard(b) {
  fruitTree(b, 4, 4, BLOCK.LEAVES, BLOCK.RED_WOOL);
  fruitTree(b, 13, 5, BLOCK.PINE_LEAVES, BLOCK.ORANGE_WOOL);
  fruitTree(b, 29, 5, BLOCK.BIRCH_LEAVES, BLOCK.YELLOW_WOOL);
  fruitTree(b, 38, 4, BLOCK.LEAVES, BLOCK.PURPLE_WOOL);
  // a ladder for picking, baskets of fruit, and a picnic in the middle
  b.ladder(12, -5, -1);
  b.pot(7, -1, 'apple'); b.pot(16, -1, 'apple'); b.pot(32, -1, 'berries');
  b.row(18, 23, -1, BLOCK.RUG);
  b.set(24, -1, BLOCK.CHEST);
  b.set(20, -1, BLOCK.CHAIR); b.set(21, -1, BLOCK.TABLE); b.set(22, -1, BLOCK.CHAIR);
  b.pot(21, -2, 'apple');
  b.sign(17, -1, 'Orchard');
  b.fence(-2, 0, -1); b.fence(41, 43, -1);
  b.flowers(8, 10, -1); b.flowers(34, 35, -1, FLOWERS);
}

function flowerGarden(b) {
  const pink = BLOCK.BLOSSOM_LEAVES;
  const bed = (x0, x1, kind) => {
    b.row(x0, x1, 0, BLOCK.GRASS);
    for (let x = x0; x <= x1; x++) b.set(x, -1, kind);
  };
  b.row(0, 36, 0, BLOCK.SANDSTONE);
  // rose arches at both ends
  for (const x of [0, 33]) {
    for (const c of [x, x + 3]) b.col(c, -3, -1, BLOCK.WELL_POST);
    b.row(x, x + 3, -4, pink);
    b.row(x + 1, x + 2, -5, pink);
    b.set(x, -4, BLOCK.LEAVES); b.set(x + 3, -4, BLOCK.LEAVES);
    b.set(x + 1, -3, BLOCK.VINE);
  }
  bed(5, 8, BLOCK.POPPY); bed(9, 11, BLOCK.DAISY);
  bed(25, 27, BLOCK.DAISY); bed(28, 31, BLOCK.BLUEBELL);
  // the gazebo: a bench under a purple roof
  b.row(13, 23, 0, BLOCK.WHITE_TILE);
  for (const x of [13, 23]) b.col(x, -4, -1, BLOCK.WELL_POST);
  b.row(12, 24, -5, BLOCK.WHITE_TILE);
  b.steps(12, 24, -6, BLOCK.PURPLE_TILE, 4, 2);
  b.set(18, -10, BLOCK.PILLAR); b.set(18, -11, BLOCK.YELLOW_WOOL);
  b.walls(15, 21, -4, -1, WALL.SCREEN);
  b.set(16, -1, BLOCK.CHAIR); b.set(17, -1, BLOCK.CHAIR); b.set(18, -1, BLOCK.TABLE);
  b.set(19, -1, BLOCK.CHAIR); b.set(20, -1, BLOCK.CHAIR); b.pot(18, -2, BLOCK.POPPY);
  b.turn(20, -1);
  b.lantern(16, -4); b.lantern(20, -4);
  // blossom trees behind the beds, and lamps
  b.tree(7, 4, pink);
  b.tree(29, 4, BLOCK.MAPLE_LEAVES);
  b.post(12, -1); b.post(24, -1);
  b.pot(-1, -1, BLOCK.BLUEBELL); b.pot(37, -1, BLOCK.POPPY);
}

function wishingWell(b) {
  const S = BLOCK.STONE;
  // a cobbled path to stand it all on
  b.row(0, 12, 0, S);
  // the stone ring, two high, lining a narrow shaft down to the water
  b.col(5, -2, 4, S); b.col(7, -2, 4, S); b.set(6, 4, S);
  b.walls(6, 6, -2, 3, WALL.STONE);
  b.fill(6, 6, 2, 3, BLOCK.WATER);
  // a ladder up to the bucket's rope, so whoever falls in climbs straight out
  b.ladder(6, -2, 1, 'spruce');
  // two posts, the bucket between them, and a steep little roof
  for (const x of [5, 7]) b.col(x, -4, -3, BLOCK.WELL_POST);
  b.set(6, -3, BLOCK.WELL_BUCKET);
  // cut off flat: a half block on the tip reads as a chimney
  b.gable(4, 8, -5, 'spruce', 2);
  // a step stone each side, to hop up on
  b.set(4, -1, BLOCK.HALF_STONE); b.set(8, -1, BLOCK.HALF_STONE);
  b.post(0, -1);
  b.set(1, -1, BLOCK.CHAIR); b.set(2, -1, BLOCK.CHAIR); b.turn(2, -1);
  b.sign(10, -1, 'Make a wish');
  b.flowers(3, 3, -1, FLOWERS); b.flowers(9, 9, -1); b.flowers(11, 12, -1, FLOWERS);
}

export const FARM = [
  entry({ id: 'red-barn', name: 'Red Barn', group: G, icon: '🐄', line: 'Big doors, a hay loft and a grain silo' }, barn),
  entry({ id: 'stable', name: 'Stable', group: G, icon: '🐴', line: 'Three stalls with names and a paddock' }, stable),
  entry({ id: 'chicken-coop', name: 'Chicken Coop', group: G, icon: '🐔', line: 'Nests, perches and a run with a gate' }, coop),
  entry({ id: 'windmill', name: 'Windmill', group: G, icon: '🌬️', line: 'Great white sails and a grain room' }, windmill),
  entry({ id: 'greenhouse', name: 'Greenhouse', group: G, icon: '🌱', line: 'Two floors of ripe crops under glass' }, greenhouse),
  entry({ id: 'crop-field', name: 'Crop Field', group: G, icon: '🥕', line: 'Four ripe crops, a scarecrow and a shed' }, cropField),
  entry({ id: 'orchard', name: 'Orchard', group: G, icon: '🍎', line: 'Fruit trees and a picnic', outdoor: true }, orchard),
  entry({ id: 'flower-garden', name: 'Flower Garden', group: G, icon: '🌷', line: 'Rose arches, flower beds and a gazebo', outdoor: true }, flowerGarden),
  entry({ id: 'wishing-well', name: 'Wishing Well', group: G, icon: '🪙', line: 'Drop a wish down the deep stone well', outdoor: true }, wishingWell),
];

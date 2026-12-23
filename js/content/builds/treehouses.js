/** Tree houses: five oak sizes, then a blossom, an autumn and a snowy one. All stand on the ground. */
import { BLOCK, WALL, inWood, entry } from './kit.js';

const L = BLOCK.LEAVES;
const G = 'Tree Houses';

/** Rails along a deck, and nothing but air over it so the leaves stay back. */
function deck(b, x0, x1, floor, { rail = true, wood = 'oak', lamp = null } = {}) {
  b.row(x0, x1, floor, inWood(BLOCK.PLANKS, wood));
  for (let x = x0; x <= x1; x++) { b.air(x, floor - 2); b.air(x, floor - 3); b.set(x, floor - 1, rail ? inWood(BLOCK.FENCE, wood) : BLOCK.AIR); }
  if (lamp != null) { b.set(lamp, floor + 1, BLOCK.PAPER_LANTERN); }
}

/** A knee of wood that carries a deck out from the trunk. `x` is the column beside it. */
function brace(b, x, floor, dir, log = BLOCK.WOOD) {
  b.set(x, floor + 1, log);
  b.set(x, floor + 2, log);
  b.set(x + dir, floor + 1, log);
}

/** Dark root flares at the foot of a trunk, low enough to step over. */
function roots(b, x0, x1) {
  b.set(x0 - 1, -1, BLOCK.SPRUCE_SLOPE);
  b.set(x1 + 1, -1, BLOCK.SPRUCE_SLOPE_L);
}

function tiny(b) {
  b.trunk(5, 6, -7);
  b.shell(2, 8, -7, 3);
  b.hollow(5, 6);
  roots(b, 5, 6);
  deck(b, 9, 10, -7);
  b.door(8, -7, 'oak', WALL.WOOD);
  b.ladder(10, -8, -1);
  brace(b, 7, -7, 1);
  b.gable(1, 9, -12, 'brick', 4);
  b.window(3, 4, -10, -9);
  b.set(3, -8, BLOCK.BED);
  b.set(5, -8, BLOCK.TABLE);
  b.set(6, -8, BLOCK.CHAIR);
  b.lamp(5, -10);
  b.set(7, -10, BLOCK.PICTURE);
  b.clump(5, -15, 5.5, 3.5, L);
  b.clump(1, -11, 2.5, 3, L);
  b.clump(10, -11, 2.5, 3, L);
  b.clump(2, -7, 1.5, 1, L);
  b.flowers(1, 3, -1);
  b.flowers(8, 9, -1, [BLOCK.POPPY, BLOCK.DAISY]);
}

function small(b) {
  b.trunk(9, 11, -8);
  b.shell(4, 12, -8, 3);
  b.hollow(9, 11);
  roots(b, 9, 11);
  // porch on the left, under its own lantern, with a door out to it
  deck(b, 1, 3, -8, { lamp: 2 });
  brace(b, 8, -8, -1);
  b.ladder(1, -9, -1);
  b.door(4, -8, 'oak', WALL.WOOD);
  b.gable(3, 13, -13, 'slate', 5);
  b.window(6, 7, -11, -10);
  b.set(5, -9, BLOCK.BED);
  b.set(7, -9, BLOCK.TABLE);
  b.set(8, -9, BLOCK.CHAIR);
  b.set(9, -9, BLOCK.CHEST);
  b.set(10, -11, BLOCK.PICTURE);
  b.set(5, -10, BLOCK.SHELF);
  b.lamp(8, -11);
  b.clump(10, -18, 6, 4, L);
  b.clump(3, -15, 4, 3, L);
  b.clump(15, -13, 3, 4, L);
  b.clump(1, -13, 2, 1.5, L);
  b.clump(14, -7, 2, 1.5, L);
  b.pot(2, -9);
  b.flowers(5, 8, -1);
  b.flowers(13, 15, -1, [BLOCK.BLUEBELL, BLOCK.DAISY]);
}

function medium(b) {
  b.trunk(13, 16, -9);
  b.shell(6, 17, -9, 4);
  b.hollow(13, 16);
  roots(b, 13, 16);
  deck(b, 2, 5, -9, { lamp: 3 });
  deck(b, 18, 21, -9, { lamp: 20 });
  brace(b, 12, -9, -1);
  brace(b, 17, -9, 1);
  b.ladder(2, -10, -1);
  b.door(6, -9, 'oak', WALL.WOOD);
  b.door(17, -9, 'oak', WALL.WOOD);
  b.gable(5, 18, -15, 'brick', 6);
  // a round window up in the gable
  b.set(11, -17, BLOCK.YELLOW_GLASS); b.set(12, -17, BLOCK.YELLOW_GLASS);
  b.window(8, 9, -12, -11);
  b.window(13, 14, -12, -11);
  b.set(7, -10, BLOCK.BED);
  b.set(9, -10, BLOCK.RUG);
  b.set(10, -10, BLOCK.CHAIR);
  b.set(11, -10, BLOCK.TABLE);
  b.set(12, -10, BLOCK.CHAIR);
  b.set(14, -10, BLOCK.CHEST);
  b.set(15, -10, BLOCK.WORKBENCH);
  b.set(7, -12, BLOCK.SHELF);
  b.set(15, -12, BLOCK.BANNER);
  b.set(11, -12, BLOCK.PICTURE);
  b.lamp(10, -13);
  b.lamp(15, -13);
  b.clump(11.5, -22, 8, 5, L);
  b.clump(4, -18, 5, 4, L);
  b.clump(19, -18, 5, 4, L);
  b.clump(2, -14, 2.5, 2, L);
  b.clump(21, -14, 2.5, 2, L);
  b.pot(3, -10, BLOCK.POPPY);
  b.pot(20, -10, BLOCK.BLUEBELL);
  b.flowers(7, 10, -1);
  b.flowers(19, 21, -1, [BLOCK.POPPY, BLOCK.DAISY]);
}

function big(b) {
  b.trunk(16, 20, -16);
  // downstairs: the kitchen
  b.shell(8, 21, -8, 4);
  // upstairs: the bedroom, set in from the left to leave a balcony
  b.shell(11, 21, -13, 3);
  b.hollow(16, 20);
  b.ladder(20, -14, -9);
  roots(b, 16, 20);
  deck(b, 3, 7, -8, { lamp: 4 });
  deck(b, 22, 26, -8, { lamp: 25 });
  brace(b, 15, -8, -1);
  brace(b, 21, -8, 1);
  b.ladder(3, -9, -1);
  deck(b, 7, 10, -13);
  b.door(8, -8, 'oak', WALL.WOOD);
  b.door(21, -8, 'oak', WALL.WOOD);
  b.door(11, -13, 'oak', WALL.WOOD);
  b.gable(9, 23, -18, 'jade', 6);
  b.set(15, -20, BLOCK.YELLOW_GLASS); b.set(16, -20, BLOCK.YELLOW_GLASS); b.set(17, -20, BLOCK.YELLOW_GLASS);
  // kitchen
  b.window(11, 12, -11, -10);
  b.window(16, 17, -11, -10);
  b.set(9, -9, BLOCK.FURNACE);
  b.set(10, -9, BLOCK.WORKBENCH);
  b.set(12, -9, BLOCK.CHAIR);
  b.set(13, -9, BLOCK.TABLE);
  b.set(14, -9, BLOCK.TABLE);
  b.set(15, -9, BLOCK.CHAIR);
  b.set(18, -9, BLOCK.CHEST);
  b.set(10, -11, BLOCK.SHELF);
  b.set(9, -11, BLOCK.SHELF);
  b.set(14, -11, BLOCK.PICTURE);
  b.lamp(13, -11);
  b.lamp(19, -11);
  // bedroom
  b.window(14, 15, -16, -15);
  b.set(12, -14, BLOCK.SOFT_BED);
  b.set(13, -14, BLOCK.PLANT_POT);
  b.set(15, -14, BLOCK.RUG);
  b.set(16, -14, BLOCK.RUG);
  b.set(17, -14, BLOCK.BED);
  b.set(18, -14, BLOCK.CHEST);
  b.set(17, -16, BLOCK.PICTURE);
  b.set(12, -16, BLOCK.BANNER);
  b.lamp(18, -16);
  b.clump(16, -24, 9, 4.5, L);
  b.clump(7, -21, 5.5, 5, L);
  b.clump(25, -20, 5, 5, L);
  b.clump(3, -15, 3, 2.5, L);
  b.clump(27, -13, 2.5, 2.5, L);
  b.clump(11, -23, 4, 3, L);
  b.pot(4, -9, BLOCK.DAISY);
  b.pot(25, -9, BLOCK.POPPY);
  b.pot(9, -14, BLOCK.BLUEBELL);
  b.flowers(9, 13, -1);
  b.flowers(23, 26, -1, [BLOCK.BLUEBELL, BLOCK.DAISY]);
}

/** A plank walk between two trees, with rails and hanging lamps. */
function bridge(b, x0, x1, floor) {
  b.row(x0, x1, floor, BLOCK.PLATFORM);
  for (let x = x0; x <= x1; x++) {
    b.set(x, floor - 1, BLOCK.FENCE);
    b.air(x, floor - 2);
    b.air(x, floor - 3);
  }
  b.set((x0 + x1) >> 1, floor + 1, BLOCK.PAPER_LANTERN);
}

function giant(b) {
  // three great trees
  b.trunk(5, 9, -14);
  b.trunk(24, 30, -18);
  b.trunk(45, 49, -19);
  // left tree: a den with a bed
  b.shell(3, 13, -9, 4);
  // middle tree: hall, then study, then the lookout above
  b.shell(20, 34, -9, 4);
  b.shell(21, 33, -14, 4);
  // right tree: the playroom
  b.shell(41, 51, -14, 4);

  b.hollow(5, 9); b.hollow(24, 30); b.hollow(45, 49);
  b.ladder(23, -15, -10);
  roots(b, 5, 9); roots(b, 24, 30); roots(b, 45, 49);

  b.door(13, -9, 'oak', WALL.WOOD);
  b.door(20, -9, 'oak', WALL.WOOD);
  b.door(34, -14, 'oak', WALL.WOOD);
  b.door(41, -14, 'oak', WALL.WOOD);
  bridge(b, 14, 19, -9);
  bridge(b, 35, 40, -14);
  deck(b, 1, 2, -9);
  b.door(3, -9, 'oak', WALL.WOOD);
  deck(b, 35, 37, -9, { lamp: 36 });
  brace(b, 31, -9, 1);
  b.door(34, -9, 'oak', WALL.WOOD);
  deck(b, 52, 53, -14);
  b.ladder(1, -10, -1);
  b.ladder(37, -10, -1);
  b.ladder(53, -15, -1);
  b.door(51, -14, 'oak', WALL.WOOD);

  b.gable(2, 14, -15, 'brick', 5);
  b.gable(40, 52, -20, 'slate', 5);
  // lookout on top of the middle tree
  deck(b, 19, 34, -19);
  b.ladder(19, -20, -10);
  for (const x of [22, 32]) { b.col(x, -22, -20, BLOCK.FENCE); }
  b.gable(20, 34, -23, 'jade', 4);
  b.set(25, -20, BLOCK.CHEST);
  b.flag(27, -27, BLOCK.RED_WOOL);
  b.set(22, -22, BLOCK.PAPER_LANTERN);
  b.set(32, -22, BLOCK.PAPER_LANTERN);

  // den
  b.window(7, 8, -12, -11);
  b.set(4, -10, BLOCK.CHEST);
  b.set(7, -10, BLOCK.BED);
  b.set(9, -10, BLOCK.RUG);
  b.set(10, -10, BLOCK.SOFT_BED);
  b.set(11, -12, BLOCK.PICTURE);
  b.lamp(6, -12); b.lamp(12, -12);
  // hall
  b.window(22, 23, -12, -11); b.window(31, 32, -12, -11);
  b.set(21, -10, BLOCK.FURNACE);
  b.set(22, -10, BLOCK.WORKBENCH);
  b.set(24, -10, BLOCK.CHAIR);
  b.set(25, -10, BLOCK.TABLE); b.set(26, -10, BLOCK.TABLE); b.set(27, -10, BLOCK.TABLE);
  b.set(28, -10, BLOCK.CHAIR);
  b.set(32, -10, BLOCK.CHEST);
  b.set(26, -12, BLOCK.BANNER);
  b.set(29, -12, BLOCK.PICTURE);
  b.lamp(24, -12); b.lamp(28, -12);
  // study
  b.window(25, 26, -17, -16); b.window(29, 30, -17, -16);
  b.set(22, -15, BLOCK.SHELF);
  b.set(25, -15, BLOCK.CHAIR); b.set(26, -15, BLOCK.TABLE);
  b.set(29, -15, BLOCK.RUG); b.set(30, -15, BLOCK.PLANT_POT);
  b.set(31, -16, BLOCK.SHELF); b.set(32, -16, BLOCK.SHELF); b.set(31, -15, BLOCK.CHEST);
  b.lamp(28, -17); b.lamp(22, -17);
  // playroom
  b.window(44, 45, -17, -16);
  b.set(43, -15, BLOCK.TRAMPOLINE);
  b.set(46, -15, BLOCK.RUG); b.set(47, -15, BLOCK.TABLE); b.set(48, -15, BLOCK.CHAIR);
  b.set(50, -15, BLOCK.CHEST);
  b.set(46, -17, BLOCK.BANNER); b.set(48, -17, BLOCK.PICTURE);
  b.lamp(42, -17); b.lamp(50, -17);

  b.clump(8, -20, 8, 5, L);
  b.clump(3, -15, 4, 3.5, L);
  b.clump(27, -25, 9, 4.5, L);
  b.clump(20, -24, 6, 4, L);
  b.clump(35, -24, 6, 4, L);
  b.clump(46, -23, 8, 5, L);
  b.clump(52, -18, 3.5, 4, L);
  b.clump(14, -18, 3, 3, L);
  b.clump(39, -20, 3, 3, L);
  b.flowers(11, 22, -1);
  b.flowers(33, 43, -1, [BLOCK.BLUEBELL, BLOCK.DAISY, BLOCK.POPPY]);
  b.set(17, -1, BLOCK.CAMPFIRE);
}

/** A little garden pavilion on a deck: red posts, screens and a jade roof. */
function pavilion(b, x0, x1, floor) {
  b.shell(x0, x1, floor, 3, { side: BLOCK.RED_TILE, base: BLOCK.PLANKS, top: BLOCK.PLASTER, back: WALL.PLASTER });
  b.door(x0, floor, 'oak', WALL.TIMBER);
  b.door(x1, floor, 'oak', WALL.TIMBER);
  const mid = (x0 + x1) >> 1;
  b.window(mid - 1, mid, floor - 3, floor - 2, WALL.MOON);
  b.set(x0 - 1, floor - 4, BLOCK.JADE_EAVE);
  b.set(x1 + 1, floor - 4, BLOCK.JADE_EAVE);
  b.row(x0, x1, floor - 4, BLOCK.JADE_TILES);
  b.gable(x0, x1, floor - 5, 'jade', 3);
  b.set(x0 - 1, floor - 3, BLOCK.PAPER_LANTERN);
  b.set(x1 + 1, floor - 3, BLOCK.PAPER_LANTERN);
}

function blossom(b) {
  b.trunk(11, 13, -13, BLOCK.CHERRY_WOOD);
  b.trunk(12, 14, -18, BLOCK.CHERRY_WOOD, -14);
  pavilion(b, 3, 10, -7);
  pavilion(b, 15, 22, -11);
  b.hollow(11, 13, 3, WALL.CHERRY);
  deck(b, 0, 2, -7);
  b.ladder(0, -8, -1);
  deck(b, 11, 12, -7);
  b.row(11, 14, -11, BLOCK.PLANKS);
  b.ladder(12, -12, -8);
  for (const x of [11, 12, 13, 14]) { b.air(x, -12); b.air(x, -13); }
  b.ladder(12, -12, -8);
  brace(b, 10, -7, -1, BLOCK.CHERRY_WOOD);
  brace(b, 15, -11, 1, BLOCK.CHERRY_WOOD);
  roots(b, 11, 13);
  b.lamp(4, -9); b.lamp(9, -9);
  b.set(5, -8, BLOCK.CHAIR); b.set(6, -8, BLOCK.TABLE); b.set(7, -8, BLOCK.CHAIR);
  b.pot(9, -8, BLOCK.BLOSSOM_LEAVES);
  b.lamp(16, -13); b.lamp(21, -13);
  b.set(16, -12, BLOCK.SOFT_BED); b.set(18, -12, BLOCK.RUG); b.set(20, -12, BLOCK.CHEST);
  b.set(20, -13, BLOCK.PICTURE);
  const P = BLOCK.BLOSSOM_LEAVES;
  b.clump(12, -22, 7, 4.5, P);
  b.clump(5, -16, 6, 4, P);
  b.clump(21, -19, 5.5, 4, P);
  b.clump(1, -11, 2, 2.5, P);
  b.clump(24, -15, 2, 2.5, P);
  b.clump(10, -17, 3, 2.5, P);
  b.clump(17, -23, 3.5, 2.5, P);
  b.clump(12, -15, 2.5, 2, P);
  b.flowers(2, 9, -1, [BLOCK.DAISY, BLOCK.DAISY, BLOCK.BLUEBELL]);
  b.flowers(16, 22, -1, [BLOCK.DAISY, BLOCK.POPPY]);
  b.set(-2, -1, BLOCK.STONE_LANTERN);
  b.set(24, -1, BLOCK.STONE_LANTERN);
}

/** A pointed cabin: a great steep roof hanging low over the walls. */
function autumn(b) {
  const floor = -7;
  const P = inWood(BLOCK.PLANKS, 'pine');
  b.trunk(10, 13, floor, BLOCK.WOOD);
  b.shell(6, 17, floor, 3, { side: P, back: WALL.PINE });
  b.hollow(10, 13);
  roots(b, 10, 13);
  deck(b, 1, 5, floor, { wood: 'pine', lamp: 3 });
  deck(b, 18, 22, floor, { wood: 'pine', lamp: 20 });
  b.row(6, 17, floor, P);
  brace(b, 9, floor, -1);
  brace(b, 14, floor, 1);
  b.ladder(1, floor - 1, -1, 'pine');
  b.door(6, floor, 'pine', WALL.PINE);
  b.door(17, floor, 'pine', WALL.PINE);
  b.gable(4, 19, floor - 4, 'brick');
  b.set(11, floor - 7, BLOCK.YELLOW_GLASS); b.set(12, floor - 7, BLOCK.YELLOW_GLASS);
  b.set(11, floor - 6, BLOCK.YELLOW_GLASS); b.set(12, floor - 6, BLOCK.YELLOW_GLASS);
  b.window(9, 10, floor - 3, floor - 2);
  b.set(8, floor - 1, BLOCK.PINE_BED);
  b.set(10, floor - 1, BLOCK.PINE_CHAIR);
  b.set(11, floor - 1, BLOCK.PINE_TABLE);
  b.set(15, floor - 1, BLOCK.PINE_CHEST);
  b.lamp(8, floor - 3);
  b.lamp(15, floor - 3);
  b.set(13, floor - 3, BLOCK.PICTURE);
  const A = BLOCK.AUTUMN_LEAVES;
  const M = BLOCK.MAPLE_LEAVES;
  b.clump(2, -16, 4, 4, A);
  b.clump(21, -16, 4, 4, M);
  b.clump(6, -20, 4.5, 3.5, M);
  b.clump(17, -20, 4.5, 3.5, A);
  b.clump(11.5, -21, 6, 4, A);
  b.clump(3, -13, 2.5, 2, M);
  b.clump(20, -13, 2.5, 2, A);
  b.pot(3, floor - 1, BLOCK.MUSHROOM);
  b.flowers(3, 7, -1, [BLOCK.MUSHROOM, BLOCK.DAISY, BLOCK.POPPY]);
  b.flowers(16, 20, -1, [BLOCK.POPPY, BLOCK.MUSHROOM]);
}

/** One skirt of a spruce: wide at the bottom, stepping in as it rises. */
function tier(b, cx, y, half, rows, leaf) {
  for (let i = 0; i < rows; i++) {
    const h = half - Math.round(i * (half - 1) / rows);
    for (let x = Math.ceil(cx - h); x <= Math.floor(cx + h); x++) b.soft(x, y - i, leaf);
  }
}

function snowy(b) {
  const W = BLOCK.SPRUCE_WOOD;
  const P = BLOCK.SPRUCE_PLANKS;
  b.trunk(12, 14, -13, W);
  b.shell(7, 17, -8, 3, { side: P, back: WALL.SPRUCE });
  b.hollow(12, 14, 3, WALL.SPRUCE);
  roots(b, 12, 14);
  deck(b, 3, 6, -8, { wood: 'spruce', lamp: 4 });
  deck(b, 18, 21, -8, { wood: 'spruce', lamp: 20 });
  brace(b, 11, -8, -1, W);
  brace(b, 15, -8, 1, W);
  b.ladder(3, -9, -1, 'spruce');
  b.door(7, -8, 'spruce', WALL.SPRUCE);
  b.door(17, -8, 'spruce', WALL.SPRUCE);
  b.gable(6, 18, -13, 'slate', 5);
  // stone chimney with a fire in the hearth below
  b.col(9, -17, -14, BLOCK.STONE);
  b.set(9, -18, BLOCK.HALF_STONE);
  b.window(10, 11, -11, -10);
  b.set(15, -11, BLOCK.YELLOW_GLASS);
  b.set(8, -9, BLOCK.CAMPFIRE);
  b.set(10, -9, BLOCK.SPRUCE_CHAIR);
  b.set(11, -9, BLOCK.SPRUCE_TABLE);
  b.set(12, -9, BLOCK.RUG);
  b.set(13, -9, BLOCK.SOFT_BED);
  b.set(15, -9, BLOCK.SPRUCE_CHEST);
  b.set(13, -11, BLOCK.PICTURE);
  b.lamp(16, -11);
  const S = BLOCK.SNOWY_SPRUCE_LEAVES;
  tier(b, 13, -13, 12, 5, S);
  tier(b, 13, -18, 9, 4, S);
  tier(b, 13, -22, 7, 4, S);
  tier(b, 13, -26, 4, 4, S);
  b.col(13, -30, -30, S);
  b.pot(5, -9, BLOCK.SPRUCE_LEAVES);
  b.set(19, -9, BLOCK.SPRUCE_CHAIR);
  b.set(1, -1, BLOCK.HALF_STONE);
  b.post(23, -1);
  b.post(2, -1);
}

export const TREEHOUSES = [
  entry({ id: 'treehouse-tiny', name: 'Tiny Tree House', group: G, size: 'Tiny', icon: '🌳', line: 'A cozy nook with a bed, up a little tree' }, tiny),
  entry({ id: 'treehouse-small', name: 'Small Tree House', group: G, size: 'Small', icon: '🌳', line: 'One room and a porch to sit on' }, small),
  entry({ id: 'treehouse', name: 'Medium Tree House', group: G, size: 'Medium', icon: '🌳', line: 'A red-roofed home with two decks' }, medium),
  entry({ id: 'treehouse-big', name: 'Big Tree House', group: G, size: 'Big', icon: '🌳', line: 'Kitchen, bedroom upstairs and a balcony' }, big),
  entry({ id: 'treehouse-giant', name: 'Giant Tree Village', group: G, size: 'Giant', icon: '🌳', line: 'Three great trees, bridges, rooms and a lookout' }, giant),
  entry({ id: 'treehouse-blossom', name: 'Blossom Tree House', group: G, icon: '🌸', line: 'Two little pavilions among pink flowers' }, blossom),
  entry({ id: 'treehouse-autumn', name: 'Autumn Tree House', group: G, icon: '🍂', line: 'A pointed cabin in orange leaves' }, autumn),
  entry({ id: 'treehouse-spruce', name: 'Snowy Spruce House', group: G, icon: '🌲', line: 'A warm fire high in a snowy spruce' }, snowy),
];

/**
 * The buildings of a Bamboo Forest village: tiled roofs with upswept eaves,
 * plaster and timber houses, one two-tier house, a gate at each end, a garden
 * with a pond and bridge, and a market stall. villages.js lays out the street.
 */
import { BLOCK, footOf } from '../content/blocks.js';
import { WALL } from '../content/walls.js';

export const EAST_END = 7;
export const EAST_GAP = 1;
const FIXED = { field: 7, well: 7, pen: 6, garden: 11, stall: 7 };

const PLANS = {
  2: ['C', 'garden', 'well', 'stall', 'C', 'field', 'pen'],
  3: ['C', 'field', 'C', 'well', 'stall', 'garden', 'C', 'pen'],
  4: ['C', 'field', 'C', 'garden', 'well', 'C', 'stall', 'C', 'pen'],
};

const JADE = { up: BLOCK.JADE_ROOF, down: BLOCK.JADE_ROOF_L, eave: BLOCK.JADE_EAVE, tiles: BLOCK.JADE_TILES };
const SLATE = { up: BLOCK.SLATE_ROOF, down: BLOCK.SLATE_ROOF_L, eave: BLOCK.SLATE_EAVE, tiles: BLOCK.SLATE_TILES };

/** The plots along the street. One cottage is the tall house. */
export function eastPlots(rng, cottages) {
  const plan = PLANS[cottages].slice();
  if (rng() < 0.5) plan.reverse();
  const tall = Math.floor(rng() * cottages);
  let n = 0;
  return plan.map((type) => {
    if (type !== 'C') return { type, w: FIXED[type] };
    const pagoda = n++ === tall;
    const inner = pagoda ? 7 : 5 + Math.floor(rng() * 3);
    return { type, w: inner + 6, inner, high: pagoda || rng() < 0.4 ? 4 : 3, pagoda };
  });
}

/** A row of the roof: eaves or slopes at l and r, tiles between. */
function course(p, y, l, r, left, right, tiles) {
  p.set(l, y, left);
  p.set(r, y, right);
  for (let i = l + 1; i < r; i++) p.set(i, y, tiles);
}
const eaves = (p, y, l, r, c) => course(p, y, l, r, c.eave, c.eave, c.tiles);
const slopes = (p, y, l, r, c) => course(p, y, l, r, c.up, c.down, c.tiles);
const ridge = (p, y, l, r) => { for (let i = l; i <= r; i++) p.set(i, y, BLOCK.ROOF_RIDGE); };

function post(p, x, g, tall) {
  for (let y = g - tall; y < g; y++) p.set(x, y, BLOCK.RED_POST);
}

/** Turn a chair to face left, toward its table. */
export function faceLeft(p, x, y) {
  (p.meta.turned || (p.meta.turned = Object.create(null)))[p.key(x, y)] = 1;
}

/** A bed along the first two columns of a room, its head by the wall. */
export function wideBed(p, col, y, bed, flip) {
  p.set(col(0), y, bed);
  p.set(col(1), y, footOf(bed));
  if (flip) for (const i of [0, 1]) faceLeft(p, col(i), y);
}

/** Returns where its folk may live, as villages.js does. `x` is the left eave column. */
export function eastHouse(p, rng, x, g, plot, roof, pot) {
  const { set, wall } = p;
  const { inner, high, pagoda } = plot;
  const xa = x + 2;
  const xb = xa + inner + 1;
  const ceil = g - high - 1;
  for (let i = xa; i <= xb; i++) {
    set(i, g, BLOCK.SPRUCE_PLANKS);
    set(i, ceil, BLOCK.PLASTER);
  }
  // a low stone base showing either side
  set(xa - 1, g, BLOCK.STONE);
  set(xb + 1, g, BLOCK.STONE);
  for (const side of [xa, xb]) {
    for (let y = ceil + 1; y < g - 2; y++) set(side, y, y === g - 3 && high >= 4 ? BLOCK.PAPER_SCREEN : BLOCK.PLASTER);
    set(side, g - 1, BLOCK.SPRUCE_DOOR);
    set(side, g - 2, BLOCK.SPRUCE_DOOR_TOP);
    p.meta.openDoors[p.key(side, g - 1)] = true;
  }

  // Back walls: timber posts, plaster, and paper screens or round windows.
  const mid = xa + Math.ceil(inner / 2);
  const round = !pagoda && rng() < 0.5;
  for (let i = xa + 1; i < xb; i++) {
    const post_ = i === xa + 1 || i === xb - 1;
    const window_ = inner >= 7 ? Math.abs(i - mid) === 2 : i === mid;
    for (let y = ceil + 1; y < g; y++) {
      let kind = post_ ? WALL.TIMBER : WALL.PLASTER;
      if (window_ && !post_) {
        if (round ? y === g - 2 : y === g - 2 || y === g - 3) kind = round ? WALL.MOON : WALL.SCREEN;
      }
      wall(i, y, kind);
    }
  }

  if (pagoda) {
    eaves(p, ceil, xa - 2, xb + 2, roof);
    course(p, ceil - 1, xa - 1, xb + 1, roof.up, roof.down, roof.tiles);
    // the upper storey: a little room of screens with its own lantern
    for (let y = ceil - 2; y <= ceil - 1; y++) {
      set(xa + 1, y, BLOCK.PLASTER);
      set(xb - 1, y, BLOCK.PLASTER);
      for (let i = xa + 2; i < xb - 1; i++) wall(i, y, (i - xa - 1) % 3 ? WALL.SCREEN : WALL.TIMBER);
    }
    set(mid, ceil - 2, BLOCK.PAPER_LANTERN);
    pot(p, xa + 2, ceil, BLOCK.LEAVES);
    eaves(p, ceil - 3, xa - 1, xb + 1, roof);
    for (let i = xa + 1; i < xb; i++) set(i, ceil - 3, BLOCK.PLASTER);
    slopes(p, ceil - 4, xa, xb, roof);
    slopes(p, ceil - 5, xa + 1, xb - 1, roof);
    ridge(p, ceil - 6, xa + 2, xb - 2);
    for (const i of [xa - 1, xb + 1]) set(i, ceil - 2, BLOCK.PAPER_LANTERN);
  } else {
    eaves(p, ceil, xa - 2, xb + 2, roof);
    slopes(p, ceil - 1, xa - 1, xb + 1, roof);
    slopes(p, ceil - 2, xa, xb, roof);
    ridge(p, ceil - 3, xa + 1, xb - 1);
  }
  // lanterns under the eaves, outside each door
  for (const i of [xa - 1, xb + 1]) set(i, ceil + 1, BLOCK.PAPER_LANTERN);

  // Furniture, from a bed at one end; mirrored half the time.
  const flip = rng() < 0.5;
  const col = (i) => (flip ? xb - 1 - i : xa + 1 + i);
  wideBed(p, col, g - 1, rng() < 0.6 ? BLOCK.BED : BLOCK.SOFT_BED, flip);
  if (inner >= 7) set(col(5), g - 1, BLOCK.RUG);
  set(col(2), g - 1, BLOCK.SPRUCE_TABLE);
  set(col(3), g - 1, BLOCK.SPRUCE_CHAIR);
  if (!flip) faceLeft(p, col(3), g - 1);
  if (inner >= 6) pot(p, col(inner - 1), g, rng() < 0.5 ? 'seed_berry' : BLOCK.LEAVES);
  set(col(1), g - high, BLOCK.PAPER_LANTERN);
  set(col(0), g - 2, BLOCK.SPRUCE_SHELF);
  if (inner >= 6) set(col(4), g - 2, rng() < 0.5 ? BLOCK.PICTURE : BLOCK.BANNER);
  return { home: { x: mid, y: g - high }, chest: { x: col(4), y: g - 1 } };
}

/** A tiled gate over the street, six columns from `x`; the name stands under it. */
export function eastGate(p, x, g, roof) {
  post(p, x + 1, g, 3);
  post(p, x + 4, g, 3);
  eaves(p, g - 4, x, x + 5, roof);
  ridge(p, g - 5, x + 1, x + 4);
  for (const i of [2, 3]) p.set(x + i, g - 3, BLOCK.PAPER_LANTERN);
}

/** The stone well under its own little roof, seven columns from `x`. */
export function eastWell(p, x, g, roof) {
  const { set } = p;
  set(x + 3, g, BLOCK.WATER);
  set(x + 2, g, BLOCK.STONE);
  set(x + 4, g, BLOCK.STONE);
  set(x + 3, g + 1, BLOCK.STONE);
  set(x + 2, g - 1, BLOCK.HALF_STONE);
  set(x + 3, g - 1, BLOCK.PLATFORM);
  set(x + 4, g - 1, BLOCK.HALF_STONE);
  post(p, x + 1, g, 3);
  post(p, x + 5, g, 3);
  set(x + 3, g - 3, BLOCK.PAPER_LANTERN);
  eaves(p, g - 4, x, x + 6, roof);
  ridge(p, g - 5, x + 1, x + 5);
}

/** A market stall: a long counter under a tiled awning, hung with red cloth. Seven columns. */
export function eastStall(p, rng, x, g, roof, pot) {
  const goods = ['pumpkin', 'apple', 'carrot', 'berries', 'wheat'];
  const pick = () => goods[Math.floor(rng() * goods.length)];
  post(p, x + 1, g, 2);
  post(p, x + 5, g, 2);
  eaves(p, g - 3, x, x + 6, roof);
  for (const i of [2, 4]) p.set(x + i, g - 2, BLOCK.BANNER);
  p.set(x + 3, g - 2, BLOCK.PAPER_LANTERN);
  for (const i of [2, 3, 4]) p.set(x + i, g - 1, BLOCK.SPRUCE_TABLE);
  pot(p, x, g, pick());
  pot(p, x + 6, g, pick());
}

/**
 * A pond with an arched bridge over it, a stone lantern, a blossom tree and
 * bamboo, eleven columns from `x`.
 */
export function eastGarden(p, x, g) {
  const { set } = p;
  const cane = (i, tall) => { for (let y = g - tall; y < g; y++) set(x + i, y, BLOCK.BAMBOO); };
  // a mossy lawn either side of the water
  for (const i of [0, 1, 7, 8, 9, 10]) set(x + i, g, BLOCK.MOSS);
  set(x, g - 1, BLOCK.STONE_LANTERN);
  for (let i = 2; i <= 6; i++) {
    set(x + i, g, BLOCK.WATER);
    set(x + i, g + 1, BLOCK.WATER);
    set(x + i, g + 2, BLOCK.STONE);
  }
  // the bridge starts on each bank; by each bank is a plank instead, which a
  // swimmer can jump up through from the bottom, so nobody is shut in underneath
  for (const i of [1, 3, 4, 5, 7]) set(x + i, g - 1, BLOCK.RED_BRIDGE);
  for (const i of [2, 6]) set(x + i, g - 1, BLOCK.MAPLE_PLATFORM);
  for (const i of [1, 7]) set(x + i, g + 1, BLOCK.STONE);
  for (let y = g - 3; y < g; y++) set(x + 8, y, BLOCK.GARDEN_TREE);
  for (const [y, l, r] of [[g - 4, 6, 10], [g - 5, 6, 10], [g - 6, 7, 9]]) {
    for (let i = l; i <= r; i++) set(x + i, y, BLOCK.BLOSSOM_LEAVES);
  }
  set(x + 9, g - 1, BLOCK.DAISY);
  cane(10, 3);
}

/** The clearing's edges grow back as bamboo, so the gates stand in the forest. */
export function eastGroves(p, rng, surface, x0, built, reach) {
  for (let i = 1; i <= reach; i++) {
    for (const col of [x0 - i, x0 + built - 1 + i]) {
      const g = surface[p.wrap(col)] + 1;
      const tall = 2 + Math.floor(rng() * 4);
      if (rng() < 0.3) continue;
      for (let y = g - 1; y >= g - tall && p.at(col, y) === BLOCK.AIR; y--) p.set(col, y, BLOCK.BAMBOO);
    }
  }
}

/** Between two plots: a stone lantern or a clump of bamboo. */
export function eastBetween(p, x, g, k) {
  if (k % 2) p.set(x, g - 1, BLOCK.STONE_LANTERN);
  else for (let y = g - 3; y < g; y++) p.set(x, y, BLOCK.BAMBOO);
}

export const eastRoofs = (rng) => (rng() < 0.5 ? [JADE, SLATE] : [SLATE, JADE]);

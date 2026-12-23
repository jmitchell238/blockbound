/**
 * The drawing kit for instant builds. Pure: no DOM, no world.
 *
 * x counts columns from any origin. y is measured from the ground: 0 is the turf
 * row itself, -1 the first row standing on it, +1 the first row under it. A build
 * with nothing at y >= 0 stands ON the ground; a house floor is at y = 0.
 */
import { BLOCK, WOODS, LOG_OF, inWood, isLog, isBed, isBedFoot, footOf, oakOf, woodOfLeaves } from '../blocks.js';
import { WALL } from '../walls.js';

/** The log of the tree that wears these leaves; oak under any other. */
export const logUnder = (leaf) => LOG_OF[woodOfLeaves(leaf) || 'oak'];

export { BLOCK, WALL, inWood };

/** Roof materials: rising slope, falling slope, solid middle, half block. */
export const ROOFS = {
  oak: [BLOCK.SLOPE_WOOD, BLOCK.SLOPE_WOOD_L, BLOCK.PLANKS, BLOCK.HALF_WOOD],
  pine: [BLOCK.PINE_SLOPE, BLOCK.PINE_SLOPE_L, BLOCK.PINE_PLANKS, BLOCK.PINE_HALF],
  spruce: [BLOCK.SPRUCE_SLOPE, BLOCK.SPRUCE_SLOPE_L, BLOCK.SPRUCE_PLANKS, BLOCK.SPRUCE_HALF],
  stone: [BLOCK.SLOPE_STONE, BLOCK.SLOPE_STONE_L, BLOCK.STONE, BLOCK.HALF_STONE],
  brick: [BLOCK.SLOPE_BRICK, BLOCK.SLOPE_BRICK_L, BLOCK.BRICK, BLOCK.HALF_BRICK],
  sand: [BLOCK.SLOPE_SANDSTONE, BLOCK.SLOPE_SANDSTONE_L, BLOCK.SANDSTONE, BLOCK.HALF_SANDSTONE],
  jade: [BLOCK.JADE_ROOF, BLOCK.JADE_ROOF_L, BLOCK.JADE_TILES, BLOCK.JADE_EAVE],
  slate: [BLOCK.SLATE_ROOF, BLOCK.SLATE_ROOF_L, BLOCK.SLATE_TILES, BLOCK.SLATE_EAVE],
};

const k = (x, y) => x + ',' + y;

export class Build {
  constructor() {
    this.cells = new Map();
    this.rooms = [];
    this.meta = [];
    this.pens = [];
    /** Where the way a chair or bed faces was said outright: true is left. */
    this.facing = new Map();
  }

  at(x, y) { return this.cells.get(k(x, y)); }
  id(x, y) { const c = this.at(x, y); return c ? c.id : null; }

  /** Write a block; the back wall already there stays. */
  set(x, y, id) {
    const c = this.at(x, y);
    if (c) c.id = id; else this.cells.set(k(x, y), { x, y, id, wall: 0 });
  }

  air(x, y) { this.set(x, y, BLOCK.AIR); }

  /**
   * Face the chair or bed at (x, y) left, or right. A chair needs this only
   * where no table beside it says which way (see done).
   */
  turn(x, y, left = true) { this.facing.set(k(x, y), left); }

  wall(x, y, kind) {
    const c = this.at(x, y);
    if (c) c.wall = kind; else this.cells.set(k(x, y), { x, y, id: BLOCK.AIR, wall: kind });
  }

  fill(x0, x1, y0, y1, id) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, id);
  }

  walls(x0, x1, y0, y1, kind) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.wall(x, y, kind);
  }

  /** A row of one block. */
  row(x0, x1, y, id) { this.fill(x0, x1, y, y, id); }
  /** A column of one block. */
  col(x, y0, y1, id) { this.fill(x, x, y0, y1, id); }

  /** Only where nothing was drawn yet (leaves, garden). */
  soft(x, y, id) { if (!this.at(x, y)) this.set(x, y, id); }

  /**
   * An indoor space: `h` rows of air above the floor row `floor`, back walls
   * behind, and remembered so the tests can walk into it.
   */
  room(x0, x1, floor, h, wall = WALL.WOOD) {
    for (let y = floor - h; y < floor; y++) {
      for (let x = x0; x <= x1; x++) { this.set(x, y, BLOCK.AIR); this.wall(x, y, wall); }
    }
    this.rooms.push({ x0, x1, y0: floor - h, y1: floor - 1 });
  }

  /**
   * Four walls round a room: interior columns x0+1..x1-1. `floor` is the floor
   * row, the ceiling row is floor-h-1.
   */
  shell(x0, x1, floor, h, { side = BLOCK.PLANKS, base = side, top = side, back = WALL.WOOD } = {}) {
    this.row(x0, x1, floor, base);
    this.row(x0, x1, floor - h - 1, top);
    this.col(x0, floor - h, floor - 1, side);
    this.col(x1, floor - h, floor - 1, side);
    this.room(x0 + 1, x1 - 1, floor, h, back);
  }

  /** A bed with its head at (x, y): the foot to its right, or to its left when turned. */
  bed(x, y, kind = BLOCK.BED, turned = false) {
    const fx = x + (turned ? -1 : 1);
    this.set(x, y, kind);
    this.set(fx, y, footOf(kind));
    if (turned) { this.turn(x, y); this.turn(fx, y); }
  }

  /** A two tall door standing on `floor`. In a wall with a back wall behind it, so no gap shows. */
  door(x, floor, wood = 'oak', back = null) {
    this.set(x, floor - 1, inWood(BLOCK.DOOR, wood));
    this.set(x, floor - 2, inWood(BLOCK.DOOR_TOP, wood));
    if (back != null) { this.wall(x, floor - 1, back); this.wall(x, floor - 2, back); }
  }

  /** A door left standing open, so the way through looks like a way through. */
  openDoor(x, floor, wood = 'oak', back = null) {
    this.door(x, floor, wood, back);
    this.meta.push({ map: 'openDoors', x, y: floor - 1, value: true });
  }

  /**
   * Columns x0..x1, standing on row `floor`, where animals are kept. The tests
   * put real ones in and shut the gates.
   */
  pen(x0, x1, floor = 0) { this.pens.push({ x0, x1, floor }); }

  /** A wall across a room with a doorway through it. */
  divide(x, floor, h, side, back = WALL.WOOD, wood = 'oak') {
    this.col(x, floor - h, floor - 1, side);
    this.door(x, floor, wood, back);
  }

  /** A chimney through a roof, from row y1 up to y0. */
  chimney(x, y0, y1, id = BLOCK.BRICK, cap = BLOCK.HALF_BRICK) {
    this.col(x, y0, y1, id);
    this.set(x, y0 - 1, cap);
  }

  /** A stack of equal rooms, three tall, on each of `floors`. Returns the top ceiling row. */
  storeys(x0, x1, floors, o) {
    for (const f of floors) this.shell(x0, x1, f, 3, o);
    return floors[floors.length - 1] - 4;
  }

  /** Battlements jutting out round the top of a tower or wall: a lip with teeth on it. */
  crown(x0, x1, y, id = BLOCK.STONE) {
    this.row(x0, x1, y, id);
    this.teeth(x0, x1, y - 1, id);
  }

  /** Window panes in a wall: clear glass, or a stained colour. */
  pane(x, y0, y1 = y0, id = BLOCK.GLASS) { this.col(x, y0, y1, id); }

  /** A window in the back wall of a room. */
  window(x0, x1, y0, y1, kind = WALL.GLASS) { this.walls(x0, x1, y0, y1, kind); }

  /** A ladder from row y0 (top) down to y1. */
  ladder(x, y0, y1, wood = 'oak') { this.col(x, y0, y1, inWood(BLOCK.LADDER, wood)); }

  /**
   * A pointed roof over columns x0..x1 whose lowest course is row `y`. Rises one
   * row a column; `rows` cuts it off with a flat cap.
   */
  gable(x0, x1, y, style, rows = 99) {
    const [up, down, mid, half] = ROOFS[style];
    let top = y;
    for (let i = 0; i < rows && x0 + i <= x1 - i; i++) {
      const l = x0 + i;
      const r = x1 - i;
      top = y - i;
      if (l === r) { this.set(l, top, half); break; }
      this.set(l, top, up);
      this.set(r, top, down);
      // A trunk or a ceiling passes behind the roof, windows stay.
      for (let x = l + 1; x < r; x++) {
        const c = this.at(x, top);
        if (!c || isLog(c.id)) this.set(x, top, mid);
      }
    }
    return top;
  }

  /**
   * A barn roof over `width` columns from x0, lowest at row `eaves`: steep at
   * the sides, gentle on top. `tops` is the roof's row for each column in from a
   * side, `peak` the row past the end of it. `skin` covers the top of `fill`.
   */
  gambrel(x0, width, eaves, tops, peak, { fill, up, down, half, skin }) {
    const mid = (width - 1) / 2;
    for (let i = 0; i < width; i++) {
      const j = Math.min(i, width - 1 - i);
      const top = j >= tops.length ? peak : tops[j];
      this.col(x0 + i, top, eaves, fill);
      const before = j === 0 ? eaves + 1 : tops[Math.min(j - 1, tops.length - 1)];
      if (skin != null) this.col(x0 + i, top, Math.max(top, Math.min(eaves, before - 1)), skin);
      if (top < before) this.set(x0 + i, top, i < mid ? up : down);
    }
    this.set(x0 + mid, peak, half);
  }

  /** A stepped roof of colored blocks: each row one in from the row under it. */
  steps(x0, x1, y, id, rows = 99, inset = 1) {
    let top = y;
    for (let i = 0; i < rows && x0 + i * inset <= x1 - i * inset; i++) {
      top = y - i;
      this.row(x0 + i * inset, x1 - i * inset, top, id);
    }
    return top;
  }

  /** A striped shop awning: two colors taking turns, two columns each. */
  awning(x0, x1, y, a, b = BLOCK.WHITE_WOOL) {
    for (let x = x0; x <= x1; x++) this.set(x, y, ((x - x0) >> 1) % 2 ? b : a);
  }

  /** A picture made of blocks: one string a row, one letter a block, '.' for nothing. */
  stamp(x, y, rows, key) {
    rows.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) if (line[c] !== '.') this.set(x + c, y + r, key[line[c]]);
    });
  }

  /** A picture that is the same both sides: each string is its left half and the middle column. */
  mirrored(x, y, rows, key) {
    this.stamp(x, y, rows.map(r => r + [...r.slice(0, -1)].reverse().join('')), key);
  }

  /** Every cell of a box that `inside(x, y)` says is part of the shape. */
  shape(x0, x1, y0, y1, inside, id) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x, y)) this.set(x, y, typeof id === 'function' ? id(x, y) : id);
  }

  /** A steep pointed cap for a tower: two rows for every column it closes in. */
  spire(x0, x1, y, style) {
    const [up, down, mid, half] = ROOFS[style];
    let l = x0;
    let r = x1;
    let row = y;
    while (l < r) {
      this.set(l, row, up);
      this.set(r, row, down);
      for (let x = l + 1; x < r; x++) this.set(x, row, mid);
      row--;
      if (l + 1 < r - 1 || r - l === 2) {
        this.row(l + 1, r - 1, row, mid);
        row--;
      }
      l++;
      r--;
    }
    if (l === r) { this.set(l, row, mid); row--; this.set(l, row, half); }
    return row;
  }

  /** Battlements: teeth on every other column of row y. */
  teeth(x0, x1, y, id = BLOCK.STONE) {
    for (let x = x0; x <= x1; x += 2) this.set(x, y, id);
    this.set(x1, y, id);
  }

  /** A flag on a pole standing on row `y`+1: two cells of pole, cloth at the top. */
  flag(x, y, color = BLOCK.RED_WOOL, dir = 1) {
    this.set(x, y, BLOCK.PILLAR);
    this.set(x, y - 1, BLOCK.PILLAR);
    this.set(x, y - 2, BLOCK.PILLAR);
    this.set(x + dir, y - 2, color);
    this.set(x + dir * 2, y - 2, color);
    this.set(x + dir, y - 1, color);
  }

  lamp(x, y) { this.set(x, y, BLOCK.WALL_LAMP); }
  lantern(x, y) { this.set(x, y, BLOCK.LANTERN); }
  /** The two tile lamp post, standing on row y+1. */
  post(x, y) { this.set(x, y, BLOCK.LAMP_POST); this.set(x, y - 1, BLOCK.LAMP_TOP); }

  /** A plant pot with something showing in it: a leaf, a flower or a seed. */
  pot(x, y, item = BLOCK.LEAVES) {
    this.set(x, y, BLOCK.PLANT_POT);
    this.meta.push({ map: 'pots', x, y, value: item });
  }

  /** A sign with words on it. */
  sign(x, y, text, wood = 'oak') {
    this.set(x, y, inWood(BLOCK.SIGN, wood));
    this.meta.push({ map: 'signText', x, y, value: text });
  }

  /** A fully grown crop on the soil below. */
  crop(x, y, id) {
    this.set(x, y, id);
    this.meta.push({ map: 'crops', x, y, value: 1e6 });
  }

  /** Flowers in a row, taking turns. */
  flowers(x0, x1, y, kinds = [BLOCK.DAISY, BLOCK.POPPY, BLOCK.BLUEBELL]) {
    for (let x = x0; x <= x1; x++) this.soft(x, y, kinds[(x - x0) % kinds.length]);
  }

  /** A small tree of its own beside a house: round crown, or a pointed one. */
  tree(x, high, leaf = BLOCK.LEAVES, log = logUnder(leaf), pointed = false) {
    // Over six tall it would not count as a tree, and would stand in his way.
    high = Math.min(high, 6);
    this.col(x, -high, -1, log);
    if (pointed) {
      for (let i = 0; i <= high; i++) {
        const half = Math.min(3, Math.floor((i + 1) / 2));
        for (let dx = -half; dx <= half; dx++) this.soft(x + dx, -high - 2 + i, leaf);
      }
    } else {
      this.clump(x, -high - 1, 2.4, 1.4, leaf);
      this.clump(x, -high - 2, 1.6, 1.8, leaf);
    }
  }

  /** Soil with a ripe crop on it, along columns x0..x1. */
  garden(x0, x1, kinds) {
    for (let x = x0; x <= x1; x++) {
      this.set(x, 0, BLOCK.DIRT);
      this.crop(x, -1, kinds[(x - x0) % kinds.length]);
    }
  }

  /** A garden fence. */
  fence(x0, x1, y, wood = 'oak') { for (let x = x0; x <= x1; x++) this.soft(x, y, inWood(BLOCK.FENCE, wood)); }

  /**
   * A clump of leaves: an ellipse with a ragged rim. Only fills cells nothing
   * else was drawn in, so a house sits inside its tree.
   */
  clump(cx, cy, rx, ry, leaf = BLOCK.LEAVES, ground = -1) {
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      if (y > ground) continue;
      for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x++) {
        const d = ((x - cx) / (rx + 0.25)) ** 2 + ((y - cy) / (ry + 0.25)) ** 2;
        if (d <= 1) this.soft(x, y, leaf);
      }
    }
  }

  /**
   * Trunk logs from `top` down to the ground, each with a plank wall behind, so
   * that digging one is just digging one and the tree never falls.
   */
  trunk(x0, x1, top, log = BLOCK.WOOD, bottom = -1) {
    for (let y = top; y <= bottom; y++) {
      for (let x = x0; x <= x1; x++) {
        this.set(x, y, log);
        const wood = WOODS.find(w => LOG_OF[w] === log) || 'oak';
        this.wall(x, y, wood === 'oak' ? WALL.WOOD : WALL[wood.toUpperCase()]);
      }
    }
  }

  /** A walk-through hollow in a trunk, so he can pass and get at a ladder inside, with a lamp in it. */
  hollow(x0, x1, h = 3, wall = WALL.WOOD) {
    for (let y = -h; y <= -1; y++) for (let x = x0; x <= x1; x++) { this.air(x, y); this.wall(x, y, wall); }
    this.lamp(Math.floor((x0 + x1) / 2), -h);
  }

  /** The finished drawing, counted from its top left corner. */
  done() {
    // A chair faces the table beside it. With a table both sides, as drawn.
    const table = (x, y) => oakOf(this.id(x, y)) === BLOCK.TABLE;
    const turned = [...this.cells.values()].filter((c) => {
      const chair = oakOf(c.id) === BLOCK.CHAIR;
      if (!chair && !isBed(c.id) && !isBedFoot(c.id)) return false;
      return this.facing.get(k(c.x, c.y)) ?? (chair && table(c.x - 1, c.y) && !table(c.x + 1, c.y));
    });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of this.cells.values()) {
      x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x);
      y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y);
    }
    const bottom = Math.max(y1, -1);
    const cells = [...this.cells.values()]
      .map(c => ({ c: c.x - x0, r: c.y - y0, id: c.id, wall: c.wall }))
      .sort((a, b) => b.r - a.r || a.c - b.c);
    const at = new Map(cells.map(c => [c.c + ',' + c.r, c.id]));
    return {
      idAt: (c, r) => at.get(c + ',' + r),
      w: x1 - x0 + 1,
      h: bottom - y0 + 1,
      /** Row of the drawing that is y = 0 (one past the last row when it stands on the ground). */
      ground: -y0,
      cells,
      rooms: this.rooms.map(q => ({ x0: q.x0 - x0, x1: q.x1 - x0, y0: q.y0 - y0, y1: q.y1 - y0 })),
      meta: this.meta.concat(turned.map(c => ({ map: 'turned', x: c.x, y: c.y, value: 1 })))
        .map(m => ({ map: m.map, c: m.x - x0, r: m.y - y0, value: m.value })),
      pens: this.pens.map(q => ({ x0: q.x0 - x0, x1: q.x1 - x0, floor: q.floor - y0 })),
    };
  }
}

/** A catalog entry whose drawing is only made when somebody asks for it. */
export function entry(info, draw) {
  let made = null;
  return { ...info, get grid() { if (!made) { const b = new Build(); draw(b); made = b.done(); } return made; } };
}

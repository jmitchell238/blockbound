/**
 * The very tall mountains of a 320-row world (bb-li0). A mountain is gentle
 * slopes and cliffs on BOTH sides, and it can always be walked from either foot
 * to the top and back: at each cliff a lit ramp goes in at its foot, climbs
 * through the rock one row a column and comes out on the flat ground above. The
 * cliff itself is steps three high and three wide, so no fall down it hurts.
 *
 * Planned with the land (which is held level beneath), and built after the
 * caves, so that nothing is ever dug out of it. A 128 world has none. It draws
 * from its own random streams.
 *
 * Heights here are "levels": rows above the flat ground the mountain stands on.
 */
import { BLOCK } from '../content/blocks.js';
import { WALL } from '../content/walls.js';
import { addRare, rollLoot, RARE } from '../content/loot.js';
import { TOOLS } from '../content/tools.js';
import { tileKey } from '../content/items.js';
import { ROW_DROP, SURFACE_Y } from '../core/worldSize.js';
import { hash2, makeRng } from '../core/rng.js';
import { BEACH } from './ocean.js';

/** Tests turn this off to compare a tall world's land with a 128 one's. */
export const mountainSwitch = { on: true };

export const mountainTarget = (w) => (w < 2048 ? 1 : Math.max(1, Math.round(w / 4096)));

/** Rows of rock a cliff rises in one step, and the columns of each step. */
const RISER = 3;
const TREAD = 3;
/** How high the first step stands, so that the ramp's mouth is under it. */
const LIP = 2 * RISER;
/** Air over the ramp, and over the cave halfway up. */
const RAMP_AIR = 4;
const CAVE_AIR = 6;
/** Flat floor inside the mouth: short, or long enough to be the cave. */
const PORCH = 2;
const CAVE = 11;
/** Level ground before a cliff, under its ledge. */
const APPROACH = 7;
const LEDGE = 3;
const SUMMIT = 16;
/** The flag: pole and cloth, in levels above the summit. */
const FLAG = { pole: 9, clothFrom: 5, cloth: 5 };
/** Flat ground kept round each foot. */
const APRON = 6;

const SIZES = {
  tour: { rise: 90, cliffs: 1, high: [15, 18], rate: [0.72, 0.85], walk: 60 },
  wide: { rise: 200, cliffs: 3, high: [18, 24], rate: [0.6, 0.75], walk: 150 },
};

const wrap = (w, x) => ((x % w) + w) % w;
const gap = (w, a, b) => Math.min(wrap(w, a - b), wrap(w, b - a));

/**
 * One side, from its foot up to just short of the summit. Each column is
 * { top, floor, air, part, k }: `top` the level of the ground on it, and for a
 * column the ramp runs under, the level of the ramp's floor and the air there.
 */
function makeSide(rng, size, withCave) {
  const between = ([lo, hi]) => lo + rng() * (hi - lo);
  const highs = [];
  for (let n = 0; n < size.cliffs; n++) {
    highs.push(RISER * Math.round(between(size.high) / RISER));
  }
  const slopes = size.cliffs + 1;
  let left = size.rise - highs.reduce((a, b) => a + b, 0);
  const cave = withCave ? size.cliffs >> 1 : -1;
  const cols = [];
  let level = 0;
  const flat = (n, part) => { for (let i = 0; i < n; i++) cols.push({ top: level, part }); };
  flat(APRON, 'foot');
  for (let s = 0; s < slopes; s++) {
    const share = s === slopes - 1 ? left : Math.round((left / (slopes - s)) * (0.8 + 0.4 * rng()));
    left -= share;
    const rate = between(size.rate);
    let i = 0;
    for (const end = level + share, from = level; level < end;) {
      level = Math.min(end, from + Math.floor(++i * rate));
      cols.push({ top: level, part: 'slope' });
    }
    if (s === size.cliffs) break;
    const high = highs[s];
    const porch = s === cave ? CAVE : PORCH;
    flat(APPROACH, 'foot');
    // The ledge over the way in, reached from the first step and a step up from the ground.
    for (let i = cols.length - LEDGE; i < cols.length; i++) cols[i].ledge = true;
    const base = level;
    for (let k = 0; k <= porch + high + 4; k++) {
      const top = base + Math.min(high, LIP + RISER * Math.floor(k / TREAD));
      const floor = base + Math.max(0, Math.min(high, k - porch));
      const room = s === cave && k <= porch ? CAVE_AIR : RAMP_AIR;
      // Too little rock left for a roof: the ramp is open to the sky there.
      if (top - floor <= RISER) cols.push({ top: floor, part: 'ramp', k });
      else cols.push({ top, floor, air: Math.min(room, top - floor - 1), part: 'cliff', k, cave: s === cave });
    }
    level = base + high;
  }
  flat(4, 'slope');
  return cols;
}

/** A whole mountain, columns from its left foot to its right. */
function design(seed, size) {
  const rng = makeRng(seed >>> 0);
  const caveLeft = rng() < 0.5;
  const left = makeSide(rng, size, caveLeft);
  const right = makeSide(rng, size, !caveLeft);
  const cols = left.map(c => ({ ...c, side: -1 }));
  for (let i = 0; i < SUMMIT; i++) cols.push({ top: size.rise, part: 'summit', side: 0, i });
  for (let i = right.length - 1; i >= 0; i--) cols.push({ ...right[i], side: 1 });
  return { cols, rise: size.rise, summit: left.length };
}

/**
 * Where this world's mountains stand: clear of the start, the Bamboo Forests,
 * the seas and each other. None in a 128 world.
 */
export function planMountains(world, regions, oceans) {
  if (!ROW_DROP || !mountainSwitch.on) return [];
  const { w, seed } = world;
  const spawn = w >> 1;
  const size = w < 2048 ? SIZES.tour : SIZES.wide;
  const count = mountainTarget(w);
  const rng = makeRng((seed ^ 0x6d0c71a3) >>> 0);
  // Away from the side the first Bamboo Forest is on.
  const side = regions.length && wrap(w, regions[0].x - spawn) < w / 2 ? -1 : 1;
  const out = [];
  for (let n = 0; n < count; n++) {
    let m = design((seed ^ 0x2e51b9 ^ (n * 0x9e3779b9)) >>> 0, size);
    const first = out.length ? out[0].x : wrap(w, spawn + side * (size.walk + 60 + (m.cols.length >> 1)));
    const ideal = wrap(w, first + Math.round((n * w) / count) * side);
    const fits = (c, half, walk, room) => gap(w, c, spawn) - half >= walk
      && !regions.some(r => gap(w, r.x, c) < r.half + half + room)
      && !oceans.some(o => gap(w, o.x, c) < o.half + BEACH + half + room)
      && !out.some(o => gap(w, o.x, c) < o.half + half + 60);
    const look = (walk, room) => {
      const half = (m.cols.length + 1) >> 1;
      for (let k = 0; k < w / 2; k += 2) {
        for (const c of [wrap(w, ideal + side * k), wrap(w, ideal - side * k)]) if (fits(c, half, walk, room)) return c;
      }
      return null;
    };
    let x = look(size.walk, 16);
    // A crowded little world: a narrower mountain, and a shorter walk to it.
    if (x === null) {
      m = design((seed ^ 0x2e51b9) >>> 0, { ...size, rate: [0.95, 1] });
      x = look(size.walk, 10) ?? look(40, 4);
    }
    if (x === null) continue;
    const half = (m.cols.length + 1) >> 1;
    out.push({ ...m, x, half, x0: wrap(w, x - (m.cols.length >> 1)), high: rng() });
  }
  return out;
}

/** Is column x on a mountain, or within `pad` columns of one? */
export function onMountain(world, x, pad = 0) {
  const list = world.land && world.land.mountains;
  if (!list) return false;
  for (const m of list) if (gap(world.w, m.x, x) <= m.half + pad) return true;
  return false;
}

/** Forest low down, then bare rock, then snow: 0, 1 or 2 for a level. */
const band = (level, rise, jitter) => (level + jitter < rise * 0.34 ? 0 : level + jitter < rise * 0.68 ? 1 : 2);

/** Columns of a mountain that no tree or flower may grow on. */
export function bareColumns(world) {
  const out = new Uint8Array(world.w);
  for (const m of (world.land && world.land.mountains) || []) {
    m.cols.forEach((c, i) => {
      const wood = c.part === 'slope' && band(c.top, m.rise, 0) === 0;
      if (!wood && c.part !== 'foot') out[wrap(world.w, m.x0 + i)] = 1;
    });
  }
  return out;
}

/** Raise every planned mountain out of the ground, with its ramps, cave, chests and flag. */
export function buildMountains(world) {
  const list = (world.land && world.land.mountains) || [];
  if (!list.length) return;
  const { w, tiles, walls, surface, meta, seed } = world;
  const loot = makeRng((seed ^ 0x51c7a90b) >>> 0);
  list.forEach((m) => {
    const ground = SURFACE_Y;
    const set = (x, level, id) => { tiles[wrap(w, x) + (ground - level) * w] = id; };
    const chest = (x, level, depth, best) => {
      set(x, level, BLOCK.CHEST);
      const key = tileKey(wrap(w, x), ground - level);
      const slots = meta.chests[key] = rollLoot(loot, depth);
      if (best) {
        // The top one always holds a gadget and gold.
        const free = () => slots.findIndex(s => !s);
        const id = RARE[Math.floor(loot() * RARE.length)];
        slots[free()] = { id, count: 1, durability: TOOLS[id].durability };
        slots[free()] = { id: 'gold_ingot', count: 3 };
      } else addRare(loot, slots, depth);
      meta.treasure[key] = 1;
    };
    let lit = 0;
    m.cols.forEach((c, i) => {
      const x = wrap(w, m.x0 + i);
      const jitter = Math.round((hash2(Math.floor(i / 5), 11, seed) - 0.5) * 8);
      const skin = band(c.top, m.rise, jitter);
      const sheer = c.part === 'cliff' || c.part === 'ramp';
      // `level` L is the block whose top is L rows up, in row ground - L + 1.
      for (let level = 0; level <= c.top; level++) {
        const deep = c.top - level;
        let id = BLOCK.STONE;
        if (!sheer) {
          if (skin === 0 && deep < 4) id = deep ? BLOCK.DIRT : BLOCK.GRASS;
          else if (skin === 2 && !deep) id = BLOCK.SNOW;
        }
        tiles[x + (ground - level + 1) * w] = id;
      }
      surface[x] = ground - c.top;
      if (c.ledge) set(x, c.top + RISER - 1, BLOCK.STONE);
      if (c.part === 'cliff') {
        for (let up = 0; up < c.air; up++) {
          set(x, c.floor + up, BLOCK.AIR);
          walls[x + (ground - c.floor - up) * w] = WALL.STONE;
        }
        if (c.k === 0 || ++lit % 5 === 0) set(x, c.floor + c.air - 1, BLOCK.LANTERN);
        if (c.cave && c.k === CAVE - 2) chest(x, c.floor, 30, false);
      }
      if (c.part === 'summit') {
        if (c.i === 4) chest(x, c.top, 60, true);
        if (c.i === 8) {
          for (let up = 0; up < FLAG.pole; up++) walls[x + (ground - c.top - up) * w] = WALL.FENCE;
          set(x, c.top + FLAG.pole, BLOCK.LANTERN);
        }
        if (c.i > 8 && c.i <= 8 + FLAG.cloth) {
          // A swallow tail at the free end.
          for (let up = FLAG.clothFrom; up < FLAG.pole; up++) {
            if (c.i === 8 + FLAG.cloth && (up === FLAG.clothFrom + 1 || up === FLAG.clothFrom + 2)) continue;
            set(x, c.top + up, BLOCK.RED_WOOL);
          }
        }
      }
    });
    m.top = ground - m.rise;
  });
}

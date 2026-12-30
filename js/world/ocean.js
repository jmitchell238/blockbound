/**
 * The shape of a sea: where it lies, how its bed falls away and where its
 * islands stand. Pure, so that new land can be planned round it.
 */
import { SURFACE_Y } from '../core/constants.js';

/** Dry sand on each side, level with the water. */
export const BEACH = 10;
/** The sea's top row: two rows under ordinary ground. */
export const SEA_TOP = SURFACE_Y + 3;
/** Columns a beach falls one row in two before it falls one in one. */
const SHALLOWS = 12;
/** Room beyond a beach for the land to come down to it. */
const EASE = 30;
/** Land between one sea and the next. */
const BETWEEN = 200;
/** Columns of full depth kept clear of islands. */
const TRENCH = 22;

const TOUR = { width: [130, 170], shore: [130, 220], deep: [30, 32], islands: [1, 1], isle: [4, 6] };
const WIDE = { width: [270, 330], shore: [300, 500], deep: [30, 40], islands: [2, 3], isle: [5, 9] };

export const oceanCount = (w) => (w < 2048 ? 1 : Math.max(1, Math.round(w / 4096)));

const wrap = (w, x) => ((x % w) + w) % w;
const gap = (w, a, b) => Math.min(wrap(w, a - b), wrap(w, b - a));
const between = (rng, [lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));

/**
 * One or more islands, all to one side of a stretch of full depth. Their sides
 * fall one row a column, so each needs that much room to reach the bed again.
 */
function islandsFor(w, o, rng, size) {
  const count = between(rng, size.islands);
  const mirror = rng() < 0.5;
  // Columns from the near water's edge: where the bed is within 2 of its deepest.
  const full = o.deep + 3;
  const out = [];
  for (let k = 0; k < count; k++) {
    const half = between(rng, size.isle);
    const first = full + TRENCH + half + o.deep - 2;
    const last = 2 * o.half - half - 20;
    const slot = (last - first) / count;
    const u = Math.round(first + slot * (k + 0.35 + 0.3 * rng()));
    const at = (mirror ? 2 * o.half - u : u) - o.half;
    out.push({ x: wrap(w, o.x + at), half, at });
  }
  return out;
}

/**
 * The seas of a world `w` wide, none of them over a column `blocked` says is
 * taken. The first is a fair walk from the start; the rest share the way round.
 */
export function planOceans(w, rng, blocked) {
  const size = w < 2048 ? TOUR : WIDE;
  const spawn = w >> 1;
  const count = oceanCount(w);
  const [narrow, broad] = size.width;
  const out = [];
  const clear = (x, half) => {
    const reach = half + BEACH + EASE;
    if (out.some(o => gap(w, o.x, x) <= o.half + half + 2 * BEACH + BETWEEN)) return false;
    for (let d = -reach; d <= reach; d++) if (blocked(wrap(w, x + d))) return false;
    return true;
  };
  for (let n = 0; n < count; n++) {
    const half = between(rng, [Math.ceil((narrow - 1) / 2), Math.floor((broad - 1) / 2)]);
    const deep = between(rng, size.deep);
    let x = null;
    if (!n) {
      const spots = [];
      for (let shore = size.shore[0]; shore <= size.shore[1]; shore++) {
        for (const side of [-1, 1]) {
          const c = wrap(w, spawn + side * (shore + half));
          if (clear(c, half)) spots.push(c);
        }
      }
      if (spots.length) x = spots[Math.floor(rng() * spots.length)];
    } else {
      const at = out[0].x + Math.round((n * w) / count);
      for (let k = 0; k < w / 2 && x === null; k++) {
        for (const c of [wrap(w, at + k), wrap(w, at - k)]) {
          if (gap(w, c, spawn) - half >= size.shore[0] && clear(c, half)) { x = c; break; }
        }
      }
    }
    if (x === null) continue;
    const o = { x, half, top: SEA_TOP, deep, islands: [] };
    o.islands = islandsFor(w, o, rng, size);
    out.push(o);
  }
  return out;
}

/**
 * The last open row (as `surface`) `d` columns from the sea's middle. Above
 * `o.top` it is dry: a beach or an island.
 */
export function oceanBed(o, d) {
  const e = o.half - Math.abs(d);
  if (e < 0) return o.top - 1;
  const down = e < SHALLOWS ? (e >> 1) + 1 : e - SHALLOWS / 2 + 1;
  let bed = o.top - 1 + Math.min(o.deep, down);
  for (const isle of o.islands) {
    const a = Math.abs(d - isle.at);
    bed = Math.min(bed, a <= isle.half ? o.top - 1 - Math.min(3, isle.half - a) : o.top - 1 + (a - isle.half));
  }
  return bed;
}

/** Cut the seas into the ground, and bring the land round them down to meet them. */
export function layOceans(world, oceans, water) {
  const { w, surface } = world;
  for (const o of oceans) {
    const reach = o.half + BEACH;
    for (let d = -reach; d <= reach; d++) {
      const x = wrap(w, o.x + d);
      surface[x] = oceanBed(o, d);
      water[x] = Math.abs(d) <= o.half && surface[x] >= o.top ? o.top : 0;
    }
    for (const side of [-1, 1]) {
      let near = o.top - 1;
      for (let k = reach + 1; k < w >> 1; k++) {
        const x = wrap(w, o.x + side * k);
        const next = Math.max(near - 1, Math.min(near + 1, surface[x]));
        if (next === surface[x]) break;
        surface[x] = near = next;
      }
    }
  }
}

/** Is column x within a sea's water or its islands, or `pad` columns of them? */
export function inOcean(world, x, pad = 0) {
  const list = world.land && world.land.oceans;
  return !!list && list.some(o => gap(world.w, o.x, Math.floor(x)) <= o.half + pad);
}

/**
 * The shape of new land: which country each column is, how high the ground
 * stands, and where the seas and lakes lie. Pure: fills world.surface and world.biome and
 * answers where water goes.
 *
 * Everything can be walked: the ground never changes by more than one row from
 * one column to the next.
 */
import { ROW_DROP, SURFACE_Y, SNOW_LINE, ROCK_LINE, HIGHEST, LOWEST } from '../core/worldSize.js';
import { BAMBOO_BIOME } from '../content/blocks.js';
import { hash2, makeRng } from '../core/rng.js';
import { BEACH, layOceans, planOceans } from './ocean.js';
import { planMountains } from './mountains.js';

export { SNOW_LINE, ROCK_LINE };
/** Columns round the start that are never lake, mountain or desert. */
const DRY = 90;

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const gap = (w, a, b) => {
  const d = Math.abs(a - b) % w;
  return Math.min(d, w - d);
};

/** Smooth noise about `scale` columns wide that joins up round the world. */
export function loopNoise(w, scale, seed) {
  const n = Math.max(2, Math.round(w / scale));
  const lattice = new Float64Array(n);
  for (let i = 0; i < n; i++) lattice[i] = hash2(i, 3, seed);
  return (x) => {
    const s = (x / w) * n;
    const i = Math.floor(s);
    const u = ease(s - i);
    return lattice[i % n] * (1 - u) + lattice[(i + 1) % n] * u;
  };
}

/** Is this column part of a Bamboo Forest? */
export const isBambooForest = (world, x) => !!world.biome
  && world.biome[((Math.floor(x) % world.w) + world.w) % world.w] === BAMBOO_BIOME;

/**
 * Where the Bamboo Forests go: one a fair walk from the start, and more on the
 * widest worlds. Each has a level clearing in it where a village fits.
 */
function bambooRegions(world, rng) {
  const { w } = world;
  const spawn = w >> 1;
  const small = w < 2048;
  const side = rng() < 0.5 ? -1 : 1;
  const out = [];
  const add = (middle, wide, flat, half) => {
    out.push({ x: ((middle % w) + w) % w, half: wide >> 1, flat: ((flat % w) + w) % w, level: SURFACE_Y + 1, room: half });
  };
  if (small) add(spawn + side * 175, 200, spawn + side * 172, 48);
  else add(spawn + side * 255, 290, spawn + side * 245, 62);
  for (let n = 1; n < Math.round(w / 6000); n++) {
    const middle = out[0].x + Math.round((n * w) / Math.round(w / 6000));
    add(middle, 220 + Math.floor(rng() * 90), middle, 50);
  }
  return out;
}

/** Marks the columns of every sea and its beaches. */
function seaColumns(world, oceans) {
  const { w } = world;
  const out = new Uint8Array(w);
  for (const o of oceans) {
    for (let d = -o.half - BEACH; d <= o.half + BEACH; d++) out[(o.x + d + w) % w] = 1;
  }
  return out;
}

/** 0 forest, 1 desert, 2 snow, 3 plains, 4 meadow, 5 autumn forest, 6 bamboo forest. */
function paintBiomes(world, regions, sea) {
  const { w, biome, seed } = world;
  const heat = loopNoise(w, 170, seed + 99);
  const kind = loopNoise(w, 105, seed + 131);
  const rough = loopNoise(w, 9, seed + 132);
  for (let x = 0; x < w; x++) {
    const t = heat(x);
    const v = kind(x) + (rough(x) - 0.5) * 0.03;
    let b = t < 0.24 ? 1 : t > 0.76 ? 2
      : v < 0.28 ? 5 : v < 0.48 ? 0 : v < 0.64 ? 3 : v < 0.78 ? 4 : 0;
    if ((b === 1 || b === 2) && gap(w, x, w >> 1) < 60) b = 0;
    // Sea and sand are under open plains weather: no snow, no cactus.
    biome[x] = sea[x] ? 3 : b;
  }
  for (const r of regions) {
    for (let d = -r.half; d <= r.half; d++) biome[(r.x + d + w) % w] = BAMBOO_BIOME;
  }
}

/** Mountains and deep valleys: a few places, well away from the start. */
function features(world, rng, regions, oceans, mountains) {
  const { w } = world;
  const spawn = w >> 1;
  const out = [];
  const fits = (f) => gap(w, f.x, spawn) >= 190 + f.half
    && !out.some(o => gap(w, o.x, f.x) < o.half + f.half + 20)
    && !regions.some(r => gap(w, r.x, f.x) < r.half + f.half)
    && !oceans.some(o => gap(w, o.x, f.x) < o.half + BEACH + f.half)
    && !mountains.some(m => gap(w, m.x, f.x) < m.half + f.half);
  const add = (count, make) => {
    const had = out.length;
    for (let n = 0; n < count; n++) {
      for (let tries = 0; tries < 40; tries++) {
        const f = make();
        f.x = Math.floor(((n + rng()) * w) / count) % w;
        if (!fits(f)) continue;
        out.push(f);
        break;
      }
    }
    // A sea takes much of a small world: still one of each.
    if (out.length === had) {
      const f = make();
      const from = Math.floor(rng() * w);
      for (let i = 0; i < w; i++) {
        f.x = (from + i) % w;
        if (fits(f)) { out.push(f); break; }
      }
    }
  };
  add(Math.max(1, Math.round(w / 1100)), () => ({ rise: 18 + rng() * 6, half: 36 + Math.floor(rng() * 20) }));
  add(Math.max(1, Math.round(w / 1300)), () => ({ rise: -(10 + rng() * 6), half: 30 + Math.floor(rng() * 16) }));
  return out;
}

function shapeGround(world, list, regions, mountains) {
  const { w, surface, seed } = world;
  const spawn = w >> 1;
  const wild = loopNoise(w, 190, seed + 5);
  const lie = loopNoise(w, 320, seed + 6);
  const roll = loopNoise(w, 38, seed + 7);
  const bumps = loopNoise(w, 13, seed + 13);
  const crag = loopNoise(w, 8, seed + 17);
  const height = new Float64Array(w);
  // Worked out on the rows of a 128 world and dropped at the end, so that a
  // taller world rounds to the very same shape.
  const level = SURFACE_Y - ROW_DROP;
  for (let x = 0; x < w; x++) {
    const calm = ease((gap(w, x, spawn) - 50) / 160);
    const rough = ease((wild(x) - 0.38) / 0.34) * (0.3 + 0.7 * calm);
    height[x] = level
      + (lie(x) - 0.5) * 8 * calm
      + (roll(x) - 0.5) * 2 * (1.5 + 9 * rough)
      + (bumps(x) - 0.5) * (1 + 3 * rough);
  }
  for (const f of list) {
    for (let d = -f.half; d <= f.half; d++) {
      const x = ((f.x + d) % w + w) % w;
      const t = 1 - Math.abs(d) / f.half;
      // A mountain comes to a peak; a valley has a floor wide enough for water.
      const k = f.rise > 0 ? Math.pow(t, 1.25) : ease(t * 1.5);
      height[x] -= f.rise * k + (f.rise > 0 ? (crag(x) - 0.5) * 5 * t : 0);
    }
  }
  // The Bamboo Forest is all steep little mountains.
  const steep = loopNoise(w, 27, seed + 19);
  for (const r of regions) {
    for (let d = -r.half; d <= r.half; d++) {
      const x = (r.x + d + w) % w;
      const in_ = ease((r.half - Math.abs(d)) / 30);
      height[x] += (level - 1 + (steep(x) - 0.5) * 26 - height[x]) * in_;
    }
  }
  for (let x = 0; x < w; x++) surface[x] = Math.max(HIGHEST, Math.min(LOWEST, Math.round(height[x]) + ROW_DROP));
  // One row a column at the most, all the way round.
  // Held level: where he starts, and each forest's clearing.
  const held = [{ x: spawn, half: 3, level: surface[spawn] }, ...regions.map(r => ({ x: r.flat, half: r.room, level: r.level }))];
  const hold = () => {
    for (const f of held) for (let d = -f.half; d <= f.half; d++) surface[(f.x + d + w) % w] = f.level;
  };
  // Twice round each way, so it settles across the seam too.
  for (let pass = 0; pass < 2; pass++) {
    hold();
    for (let i = 1; i <= w * 2; i++) {
      const x = i % w;
      const a = surface[(i - 1) % w];
      surface[x] = Math.max(a - 1, Math.min(a + 1, surface[x]));
    }
    for (let i = w * 2 - 1; i >= 0; i--) {
      const x = i % w;
      const a = surface[(i + 1) % w];
      surface[x] = Math.max(a - 1, Math.min(a + 1, surface[x]));
    }
  }
  // A mountain stands on flat ground, and the land round it comes to meet it.
  for (const m of mountains) {
    const reach = m.half + 2;
    for (let d = -reach; d <= reach; d++) surface[(m.x + d + w) % w] = SURFACE_Y;
    for (const side of [-1, 1]) {
      let near = SURFACE_Y;
      for (let k = reach + 1; k < w >> 1; k++) {
        const x = (m.x + side * k + w) % w;
        const next = Math.max(near - 1, Math.min(near + 1, surface[x]));
        if (next === surface[x]) break;
        surface[x] = near = next;
      }
    }
  }
}

/**
 * Dig one bowl at `c`, `half` columns to each bank, `deep` rows at the most.
 * Its banks are level, so the water has nowhere to go.
 */
function lake(world, water, taken, c, half, deep) {
  const { w, surface } = world;
  const wrap = (x) => ((x % w) + w) % w;
  if (gap(w, c, w >> 1) < DRY + half) return null;
  for (let d = -half - 8; d <= half + 8; d++) if (taken[wrap(c + d)]) return null;
  const a = surface[wrap(c - half)];
  const b = surface[wrap(c + half)];
  if (Math.abs(a - b) > 3) return null;
  const top = Math.max(a, b) + 1;
  // Ground much higher in the middle would leave the lake in a slot.
  for (let d = -half; d <= half; d++) if (surface[wrap(c + d)] < top - 6) return null;
  if (top + deep > LOWEST + 4 || top <= ROCK_LINE) return null;
  // Ease the land outside to meet the banks, one row a column. A clearing or
  // another lake in the way of that means no lake here.
  const eased = [];
  for (const side of [-1, 1]) {
    let near = top - 1;
    for (let d = half + 1; d < w >> 1; d++) {
      const x = wrap(c + side * d);
      const next = Math.max(near - 1, Math.min(near + 1, surface[x]));
      if (next === surface[x]) break;
      if (taken[x]) return null;
      eased.push([x, next]);
      near = next;
    }
  }
  for (const [x, row] of eased) surface[x] = row;
  for (let d = -half; d <= half; d++) {
    const x = wrap(c + d);
    const down = Math.min(half - Math.abs(d), deep);
    surface[x] = top - 1 + down;
    if (down) water[x] = top;
    taken[x] = 1;
  }
  return { x: c, half, top, deep };
}

function placeLakes(world, list, rng, regions, sea, mountains) {
  const { w, surface, biome } = world;
  const water = new Int16Array(w);
  const taken = new Uint8Array(w);
  const lakes = [];
  const add = (c, half, deep) => {
    const l = lake(world, water, taken, c, half, deep);
    if (l) lakes.push(l);
    return l;
  };
  // Lakes keep off the seas and their beaches.
  for (let x = 0; x < w; x++) if (sea[x]) taken[x] = 1;
  // Nor under a mountain.
  for (const m of mountains) for (let d = -m.half - 4; d <= m.half + 4; d++) taken[(m.x + d + w) % w] = 1;
  // No water on a clearing; a few small ponds in the hills round it.
  for (const r of regions) for (let d = -r.room; d <= r.room; d++) taken[(r.flat + d + w) % w] = 1;
  for (const r of regions) {
    let ponds = 0;
    const from = Math.floor(rng() * r.half);
    for (let i = 0; i < r.half * 2 && ponds < 3; i += 7) {
      const c = (r.x - r.half + ((from + i) % (r.half * 2)) + w) % w;
      if (add(c, 3 + (i % 3), 2)) ponds++;
    }
  }
  // Every deep valley holds one.
  for (const f of list) {
    if (f.rise > 0) continue;
    for (const half of [16, 12, 9, 6]) if (add(f.x, half, 5)) break;
  }
  const stretch = 170;
  for (let x0 = 0; x0 + stretch <= w; x0 += stretch) {
    // The lowest ground of the stretch, looked for from a random place in it.
    const from = Math.floor(rng() * stretch);
    let best = x0 + from;
    for (let i = 0; i < stretch; i++) {
      const x = x0 + ((from + i) % stretch);
      if (!sea[x % w] && (sea[best % w] || surface[x] > surface[best])) best = x;
    }
    // Deserts keep their water for the odd oasis.
    if (biome[best % w] === 1 && rng() < 0.4) continue;
    const big = rng() < 0.55;
    const half = big ? 10 + Math.floor(rng() * 9) : 4 + Math.floor(rng() * 4);
    const deep = big ? 3 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 2);
    if (!add(best, half, deep) && !add(best, 8, 3)) add(best, 5, 2);
  }
  return { water, lakes };
}

/**
 * Lay out the land. Returns what later steps need to know:
 * water[x] is the top row of the water in column x, or 0. The seas are placed
 * first, so that everything else keeps off them.
 */
export function planLand(world) {
  const rng = makeRng((world.seed ^ 0x1a4d5eed) >>> 0);
  const regions = bambooRegions(world, rng);
  const oceans = planOceans(world.w, makeRng((world.seed ^ 0x3b1d9a47) >>> 0),
    (x) => regions.some(r => gap(world.w, r.x, x) <= r.half));
  const sea = seaColumns(world, oceans);
  paintBiomes(world, regions, sea);
  const mountains = planMountains(world, regions, oceans);
  // Forest country under and on them: no desert sand or snow field.
  for (const m of mountains) for (let d = -m.half; d <= m.half; d++) world.biome[(m.x + d + world.w) % world.w] = 0;
  const list = features(world, rng, regions, oceans, mountains);
  shapeGround(world, list, regions, mountains);
  const { water, lakes } = placeLakes(world, list, rng, regions, sea, mountains);
  layOceans(world, oceans, water);
  return { water, lakes, oceans, features: list, regions, mountains, mouths: [], caverns: [], pools: [] };
}

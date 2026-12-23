/**
 * The shape of new land: which country each column is, how high the ground
 * stands, and where the lakes lie. Pure: fills world.surface and world.biome and
 * answers where water goes.
 *
 * Everything can be walked: the ground never changes by more than one row from
 * one column to the next.
 */
import { SURFACE_Y } from '../core/constants.js';
import { hash2, makeRng } from '../core/rng.js';

/** Ground at this row or higher up wears snow (not in the desert). */
export const SNOW_LINE = 22;
/** Ground at this row or higher up shows patches of bare rock. */
export const ROCK_LINE = 27;
const HIGHEST = 13;
const LOWEST = 58;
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

/** 0 forest, 1 desert, 2 snow, 3 plains, 4 meadow, 5 autumn forest. */
function paintBiomes(world) {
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
    biome[x] = b;
  }
}

/** Mountains and deep valleys: a few places, well away from the start. */
function features(world, rng) {
  const { w } = world;
  const spawn = w >> 1;
  const out = [];
  const add = (count, make) => {
    for (let n = 0; n < count; n++) {
      for (let tries = 0; tries < 40; tries++) {
        const f = make();
        f.x = Math.floor(((n + rng()) * w) / count) % w;
        if (gap(w, f.x, spawn) < 190 + f.half) continue;
        if (out.some(o => gap(w, o.x, f.x) < o.half + f.half + 20)) continue;
        out.push(f);
        break;
      }
    }
  };
  add(Math.max(1, Math.round(w / 1100)), () => ({ rise: 18 + rng() * 6, half: 36 + Math.floor(rng() * 20) }));
  add(Math.max(1, Math.round(w / 1300)), () => ({ rise: -(10 + rng() * 6), half: 30 + Math.floor(rng() * 16) }));
  return out;
}

function shapeGround(world, list) {
  const { w, surface, seed } = world;
  const spawn = w >> 1;
  const wild = loopNoise(w, 190, seed + 5);
  const lie = loopNoise(w, 320, seed + 6);
  const roll = loopNoise(w, 38, seed + 7);
  const bumps = loopNoise(w, 13, seed + 13);
  const crag = loopNoise(w, 8, seed + 17);
  const height = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    const calm = ease((gap(w, x, spawn) - 50) / 160);
    const rough = ease((wild(x) - 0.38) / 0.34) * (0.3 + 0.7 * calm);
    height[x] = SURFACE_Y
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
  for (let x = 0; x < w; x++) surface[x] = Math.max(HIGHEST, Math.min(LOWEST, Math.round(height[x])));
  // Flat where he starts.
  for (let d = -3; d <= 3; d++) surface[spawn + d] = surface[spawn];
  // One row a column at the most, all the way round.
  const level = surface[spawn];
  for (let pass = 0; pass < 3; pass++) {
    for (let d = -3; d <= 3; d++) surface[spawn + d] = level;
    for (let i = 1; i <= w; i++) {
      const x = i % w;
      const a = surface[i - 1];
      surface[x] = Math.max(a - 1, Math.min(a + 1, surface[x]));
    }
    for (let i = w - 1; i >= 0; i--) {
      const a = surface[(i + 1) % w];
      surface[i] = Math.max(a - 1, Math.min(a + 1, surface[i]));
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
  for (let d = -half; d <= half; d++) {
    const x = wrap(c + d);
    const down = Math.min(half - Math.abs(d), deep);
    surface[x] = top - 1 + down;
    if (down) water[x] = top;
    taken[x] = 1;
  }
  // Ease the land outside back to one row a column.
  for (const side of [-1, 1]) {
    for (let d = half + 1; d < half + 30; d++) {
      const x = wrap(c + side * d);
      const near = surface[wrap(c + side * (d - 1))];
      const eased = Math.max(near - 1, Math.min(near + 1, surface[x]));
      if (eased === surface[x] || taken[x]) break;
      surface[x] = eased;
    }
  }
  return { x: c, half, top, deep };
}

function placeLakes(world, list, rng) {
  const { w, surface, biome } = world;
  const water = new Int16Array(w);
  const taken = new Uint8Array(w);
  const lakes = [];
  const add = (c, half, deep) => {
    const l = lake(world, water, taken, c, half, deep);
    if (l) lakes.push(l);
    return l;
  };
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
      if (surface[x] > surface[best]) best = x;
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
 * water[x] is the top row of the water in column x, or 0.
 */
export function planLand(world) {
  const rng = makeRng((world.seed ^ 0x1a4d5eed) >>> 0);
  paintBiomes(world);
  const list = features(world, rng);
  shapeGround(world, list);
  return { ...placeLakes(world, list, rng), features: list, mouths: [], caverns: [], pools: [] };
}

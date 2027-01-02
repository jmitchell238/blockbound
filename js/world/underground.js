/**
 * The bigger things under new land: caverns, cave mouths to walk in at, the
 * tunnels that join them, and pools. Carved after the small caves.
 */
import { BLOCK, BLOCK_META } from '../content/blocks.js';
import { MAGMA_Y, ROW_DROP, SURFACE_Y } from '../core/worldSize.js';
import { makeRng, valueNoise2D } from '../core/rng.js';
import { BEACH, inOcean } from './ocean.js';
import { onMountain } from './mountains.js';

/** No mouth this close to where the player starts. */
const MOUTH_CLEAR = 35;

export function carveUnderground(world) {
  const { w, tiles, surface, land, seed } = world;
  /** No tunnel or cavern goes lower, so none of them opens on the lava. */
  const FLOOR_MAX = MAGMA_Y - 14;
  const rng = makeRng((world.seed ^ 0x4c1f7a35) >>> 0);
  const wrap = (x) => ((x % w) + w) % w;
  const gap = (a, b) => Math.min(wrap(a - b), wrap(b - a));
  const open = new Uint8Array(tiles.length); // tunnel air: no later floor is laid across it
  const solid = (i) => !!BLOCK_META[tiles[i]].solid;
  const air = (x, y) => { tiles[wrap(x) + y * w] = BLOCK.AIR; };
  const floorAt = (x, y) => {
    const i = wrap(x) + y * w;
    if (!solid(i) && !open[i]) tiles[i] = y - surface[wrap(x)] < 5 ? BLOCK.DIRT : BLOCK.STONE;
  };

  // Nothing large is hollowed out under a sea or its beaches.
  // Sea columns counted twice round, so that any stretch is asked about at once.
  const sea = new Int32Array(2 * w + 1);
  for (let x = 0; x < 2 * w; x++) sea[x + 1] = sea[x] + (inOcean(world, x % w, BEACH) ? 1 : 0);
  const underSea = (x, dir, length) => {
    const from = wrap(dir > 0 ? x : x - length);
    return sea[from + length + 1] > sea[from];
  };

  // —— Caverns: a flat floor under a ragged dome ——
  const cavern = (cx, cy, rx, ry) => {
    const floor = Math.min(FLOOR_MAX, cy + Math.round(ry * 0.55));
    cy = floor - Math.round(ry * 0.55);
    for (let dx = -rx - 3; dx <= rx + 3; dx++) {
      const x = wrap(cx + dx);
      let carved = false;
      for (let y = Math.max(surface[x] + 8, cy - ry - 3); y < floor; y++) {
        const r = (dx * dx) / (rx * rx) + ((y - cy) * (y - cy)) / (ry * ry);
        if (r > 1 + (valueNoise2D(cx + dx, y - ROW_DROP, seed + 410, 4) - 0.5) * 0.9) continue;
        air(x, y);
        carved = true;
      }
      if (!carved) continue;
      floorAt(x, floor);
      // A stone tooth on the floor here and there.
      if (rng() < 0.08 && tiles[x + (floor - 1) * w] === BLOCK.AIR && !open[x + (floor - 1) * w]) tiles[x + (floor - 1) * w] = BLOCK.STONE;
    }
    return { x: wrap(cx), floor, rx, ry };
  };
  const caverns = land.caverns;
  const count = Math.max(2, Math.round(w / 380));
  for (let n = 0; n < count; n++) {
    let x = Math.floor(((n + 0.2 + rng() * 0.6) * w) / count);
    const rx = 16 + Math.floor(rng() * 13);
    const ry = 8 + Math.floor(rng() * 4);
    // Over to the nearest dry land, when it would lie under a sea.
    const dry = (c) => !underSea(c - rx - 4, 1, 2 * rx + 8);
    for (let k = 1; k < w >> 1 && !dry(x); k++) {
      if (dry(x + k)) x += k;
      else if (dry(x - k)) x -= k;
    }
    const y = surface[wrap(x)] + 26 + Math.floor(rng() * 30);
    caverns.push(cavern(x, y, rx, ry));
  }

  /**
   * Walk a tunnel three tall from column x with its floor at `floor`, one row up
   * or down a column at most, toward `goal` for `length` columns.
   */
  const tunnel = (x, floor, dir, goal, length, from) => {
    for (let k = 1; k <= length; k++) {
      const col = wrap(x + dir * k);
      const at = from ? k : 99;
      // In at the mouth: down one, down two, level, then on down. The second
      // step is what lets his head under the turf.
      if (at <= 8) floor += at === 2 ? 2 : at === 3 ? 0 : 1;
      else {
        const left = length - k;
        // It rises and falls on the way, and comes level with the far end.
        const sway = left > 24 ? Math.round((valueNoise2D(k, x, seed + 430, 22) - 0.5) * 18) : 0;
        const need = goal + sway - floor;
        if (need && (Math.abs(goal - floor) >= left || valueNoise2D(k, x, seed + 420, 5) > 0.45)) floor += Math.sign(need);
      }
      // Keep a roof overhead, except at the mouth itself.
      if (at > 4) floor = Math.max(floor, surface[col] + 5);
      floor = Math.min(floor, FLOOR_MAX);
      const lowest = at <= 2 ? from.ground : surface[col] + 2;
      for (let y = Math.max(lowest, floor - 3); y < floor; y++) {
        const i = col + y * w;
        if (tiles[i] === BLOCK.WATER || tiles[i] === BLOCK.BEDROCK) continue;
        tiles[i] = BLOCK.AIR;
        open[i] = 1;
      }
      floorAt(col, floor);
      // Sand or snow left over the passage would fall in at the first knock.
      const roof = col + (Math.max(lowest, floor - 3) - 1) * w;
      if (BLOCK_META[tiles[roof]].gravity && tiles[roof + w] === BLOCK.AIR) {
        tiles[roof] = tiles[roof] === BLOCK.SAND ? BLOCK.SANDSTONE : BLOCK.DIRT;
      }
    }
    return floor;
  };

  // —— Longer tunnels from one cavern to the next ——
  for (let n = 0; n < caverns.length; n++) {
    const a = caverns[n];
    const b = caverns[(n + 1) % caverns.length];
    const far = wrap(b.x - a.x);
    if (far && far <= 460 && !underSea(a.x, 1, far)) tunnel(a.x, a.floor, 1, b.floor, far, null);
  }

  // —— Mouths: a dip in level ground that leads in under the turf ——
  const wet = new Uint8Array(w);
  for (let x = 0; x < w; x++) if (land.water[x]) for (let d = -14; d <= 14; d++) wet[wrap(x + d)] = 1;
  const fits = (c, dir) => {
    const s = surface[c];
    // Most ground is not level enough, which is quickest to see.
    if (surface[wrap(c + dir)] > s || surface[wrap(c + 4 * dir)] > s || s > SURFACE_Y + 10 || wet[c]) return false;
    if (gap(c, w >> 1) < MOUTH_CLEAR) return false;
    // As far as its own tunnel and cave would reach.
    if (underSea(c, dir, 72)) return false;
    // Nor into the foot of a mountain.
    if (onMountain(world, c, 12)) return false;
    // Nothing opens under a clearing where a village is to stand.
    if (land.regions.some(r => gap(c, r.flat) < r.room + 40)) return false;
    for (let k = -2; k <= 0; k++) if (Math.abs(surface[wrap(c + dir * k)] - s) > 1) return false;
    for (let k = 1; k <= 4; k++) {
      const h = surface[wrap(c + dir * k)];
      if (h > s || h < s - (k > 2 ? 1 : 0)) return false;
    }
    return true;
  };
  const mouths = Math.max(3, Math.round(w / 230));
  // A sea can fill a whole share of a small world, so up to three are then
  // looked for anywhere, apart from the others.
  for (let n = 0; n < mouths + 3; n++) {
    const extra = n >= mouths;
    if (extra && land.mouths.length >= 3) break;
    const x0 = extra ? 0 : Math.floor((n * w) / mouths);
    const span = extra ? w : Math.floor(w / mouths);
    const spots = [];
    for (let i = 0; i < span; i++) {
      for (const dir of [1, -1]) {
        const c = wrap(x0 + i);
        if (!fits(c, dir) || (extra && land.mouths.some(m => gap(m.x, c) < 80))) continue;
        // A hill rising behind the mouth is where one is looked for.
        const hill = surface[c] - surface[wrap(c + dir * 12)];
        spots.push({ c, dir, weight: hill > 2 ? 4 : 1 });
      }
    }
    if (!spots.length) continue;
    let pick = rng() * spots.reduce((s, p) => s + p.weight, 0);
    const { c, dir } = spots.find(p => (pick -= p.weight) <= 0) || spots[0];
    // To the nearest cavern ahead, or else to a small one of its own.
    let to = null;
    for (const cave of caverns) {
      const far = wrap((cave.x - c) * dir);
      if (far >= 30 && far <= 220 && cave.floor >= surface[c] + 18 && (!to || far < to.far)
        && !underSea(c, dir, far)) to = { far, floor: cave.floor };
    }
    const length = to ? to.far : 30 + Math.floor(rng() * 25);
    const ground = surface[c] + 1;
    const goal = to ? to.floor : Math.min(FLOOR_MAX, ground + 18 + Math.floor(rng() * 14));
    const floor = tunnel(c, ground, dir, goal, length, { ground });
    if (!to) caverns.push(cavern(c + dir * (length + 4), floor - 2, 9, 5));
    land.mouths.push({ x: c, dir });
  }

  // —— Pools on the floors of some caverns ——
  for (let n = 0; n < caverns.length; n++) {
    const { x, floor, rx } = caverns[n];
    if (rng() < 0.4) continue;
    const half = 4 + Math.floor(rng() * Math.max(1, rx - 9));
    let clear = floor + 5 < MAGMA_Y - 4;
    for (let d = -half - 1; d <= half + 1 && clear; d++) {
      for (let y = floor; y < floor + 5; y++) if (open[wrap(x + d) + y * w]) clear = false;
    }
    if (!clear) continue;
    const cells = [];
    for (let d = -half; d <= half; d++) {
      const col = wrap(x + d);
      const down = Math.min(half - Math.abs(d), 3);
      for (let y = floor; y < floor + down; y++) {
        tiles[col + y * w] = BLOCK.WATER;
        cells.push([x + d, y]);
      }
      if (down && tiles[col + (floor - 1) * w] === BLOCK.STONE) air(col, floor - 1);
    }
    // Walled in on both sides and underneath, so it stays put.
    for (const [cx, y] of cells) {
      for (const [nx, ny] of [[cx - 1, y], [cx + 1, y], [cx, y + 1]]) {
        const i = wrap(nx) + ny * w;
        if (tiles[i] !== BLOCK.WATER && !solid(i)) tiles[i] = BLOCK.STONE;
      }
    }
    land.pools.push({ x, floor, half });
  }
}

/**
 * Which cells in a view have water drawn in them, and how deep each one is.
 * Pure: no drawing, so tests can ask it.
 */
import { SEA_TOP, inOcean } from '../world/ocean.js';
import { BLOCK } from '../content/blocks.js';

/** Columns looked past each side, so deeper water just off screen still counts. */
const PAD = 16;

const AIR = 0, WET = 1, OPEN = 2, FULL = 3;

/**
 * Cells of the tile box [x0, x1) by [y0, y1) with water in them or behind them.
 * `full(id)` says a block fills its cell; `look` is how many rows of depth show.
 *
 * A block that leaves gaps (a chest, a ladder) has water behind it when water is
 * beside it or over it. A full block beside such a one has it too, for its
 * rounded corners.
 *
 * Returns a Map from "x,y" to { depth, surface, flooded, edge }.
 */
export function waterCells(get, x0, y0, x1, y1, full, look) {
  const left = x0 - PAD;
  const top = Math.max(0, y0 - look - 1);
  const w = x1 - x0 + 2 * PAD;
  const h = y1 + 1 - top;
  const out = new Map();
  if (w <= 0 || h <= 0) return out;
  const kind = new Uint8Array(w * h);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const id = get(left + i, top + j);
      kind[k] = id === BLOCK.AIR ? AIR : id === BLOCK.WATER ? WET : id === BLOCK.LAVA || full(id) ? FULL : OPEN;
    }
  }
  const wet = new Uint8Array(w * h);
  // The row where the water over each wet cell starts, and whether something
  // other than the air lies on it there.
  const from = new Int32Array(w * h);
  const capped = new Uint8Array(w * h);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      if (kind[k] === WET) wet[k] = 1;
      else if (kind[k] === OPEN && j && wet[k - w] && i && i < w - 1 && kind[k - 1] !== AIR && kind[k + 1] !== AIR) wet[k] = 1;
    }
    const row = j * w;
    const spread = (k, n) => { if (!wet[k] && kind[k] === OPEN && wet[n]) wet[k] = 1; };
    for (let i = 1; i < w; i++) spread(row + i, row + i - 1);
    for (let i = w - 2; i >= 0; i--) spread(row + i, row + i + 1);
    for (let i = 0; i < w; i++) {
      const c = row + i;
      if (!wet[c]) continue;
      if (j && wet[c - w]) {
        from[c] = from[c - w];
        capped[c] = capped[c - w];
      } else {
        from[c] = top + j;
        capped[c] = j && kind[c - w] !== AIR ? 1 : 0;
      }
    }
    // Under a deck or a ledge the water is as deep as the water beside it.
    const level = (c, n) => { if (wet[c] && capped[c] && wet[n] && from[n] < from[c]) from[c] = from[n]; };
    for (let i = 1; i < w; i++) level(row + i, row + i - 1);
    for (let i = w - 2; i >= 0; i--) level(row + i, row + i + 1);
  }
  const depthAt = (k, ty) => Math.min(look, ty - from[k]);
  for (let ty = Math.max(y0, top); ty < y1; ty++) {
    const j = ty - top;
    for (let tx = x0; tx < x1; tx++) {
      const i = tx - left;
      const k = j * w + i;
      if (wet[k]) {
        const over = j ? k - w : -1;
        const surface = from[k] === ty && (over < 0 || (!wet[over] && kind[over] !== FULL));
        out.set(tx + ',' + ty, { depth: depthAt(k, ty), surface, flooded: kind[k] === OPEN, edge: false });
        continue;
      }
      if (kind[k] !== FULL) continue;
      const near = [k - 1, k + 1, k - w, k + w].filter(n => n >= 0 && n < w * h);
      if (near.some(n => kind[n] === AIR && !wet[n])) continue;
      const by = near.find(n => wet[n] && kind[n] === OPEN);
      if (by !== undefined) out.set(tx + ',' + ty, { depth: depthAt(by, ty), surface: false, flooded: false, edge: true });
    }
  }
  return out;
}

/** The least light drawn in a sea's own water, a little under its open bed. */
export const SEA_SHADE = 4;

/**
 * Is (wx, ty) water, or a block in or near the water, within a sea and above
 * its bed? A deck or the sunken ship is a roof there, but not a cave.
 */
export function inSeaWater(world, get, wx, ty) {
  if (ty < SEA_TOP || ty > world.surface[wx] || !inOcean(world, wx)) return false;
  const here = get(wx, ty);
  if (here === BLOCK.WATER) return true;
  // Air under a roof is a room somebody built.
  if (here === BLOCK.AIR) return false;
  // Two cells out, so the middle of a thick hull is not shaded like rock.
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) if (get(wx + dx, ty + dy) === BLOCK.WATER) return true;
  }
  return false;
}

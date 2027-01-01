/**
 * Pure parts of the render speed-up: spotting changes under a cache, and
 * choosing the resolution. No DOM, so tests can drive it.
 */

/**
 * Remembers a rectangle of a flat world array and says whether it changed.
 * Comparing beats dirty marks: gravity and world gen write tiles directly, and
 * a missed mark would leave a stale picture on screen.
 *
 * After a change in the same place, `changed.soft` says every altered cell
 * passed `isSoft(was, is)`, and `changed.box` is [i0, j0, i1, j1] round them,
 * counted from x0 and from row 0.
 */
export function makeRegionWatch(isSoft) {
  let last = null;
  let src = null;
  let key = '';
  return function changed(data, worldW, x0, y0, w, h) {
    changed.soft = false;
    changed.box = null;
    const top = Math.max(0, y0);
    const rows = Math.max(0, Math.min(Math.floor(data.length / worldW), y0 + h) - top);
    const k = x0 + ',' + top + ',' + w + ',' + rows + ',' + worldW;
    let same = k === key && data === src;
    if (!last || last.length < w * rows) {
      last = new Uint16Array(w * rows); // wide enough for block ids
      same = false;
    }
    const col = ((x0 % worldW) + worldW) % worldW;
    let soft = same && !!isSoft;
    let i0 = w, j0 = Infinity, i1 = -1, j1 = -1;
    // Row by row, as the array lies in memory. Down the columns, each step
    // jumps a whole world width, which cost milliseconds in a tall world.
    for (let j = 0, q = 0; j < rows; j++) {
      const row = (top + j) * worldW;
      for (let i = 0, x = col; i < w; i++, q++, x = x + 1 === worldW ? 0 : x + 1) {
        const v = data[row + x];
        if (last[q] !== v) {
          if (soft && !isSoft(last[q], v)) soft = false;
          if (i < i0) i0 = i;
          if (i > i1) i1 = i;
          if (j + top < j0) j0 = j + top;
          if (j + top > j1) j1 = j + top;
          last[q] = v;
          same = false;
        }
      }
    }
    src = data;
    key = k;
    if (soft && i1 >= 0) {
      changed.soft = true;
      changed.box = [i0, j0, i1, j1];
    }
    return !same;
  };
}

/** Frames slower than this on average (ms) cost a step of sharpness. */
export const SLOW_MS = 24;
/** Frames at least this quick count as headroom (a 60 Hz screen is 16.7). */
export const FAST_MS = 18;
const WINDOW_MS = 2000;
const HEADROOM_MS = 30000;
/** Backing pixels per CSS pixel that Auto may fall through. */
const STEPS = [1.5, 1.25, 1];

/**
 * Picks the pixel-ratio cap from how long frames are taking. It steps down as
 * often as needed but back up only once, so it cannot swing to and fro. A step
 * that did not make frames quicker is undone for good: the processor or a 30 Hz
 * limit is the cause, and a blurry picture would buy nothing.
 */
export function makeQualityGovernor() {
  let cap = Infinity;
  let sum = 0;
  let n = 0;
  let calm = 0;
  let roseOnce = false;
  let before = 0;       // average that caused the last step down, until judged
  let gaveUp = false;
  const above = [];
  const reset = () => { sum = 0; n = 0; };
  return {
    get cap() { return cap; },
    /** Forget the running average: after a pause, a menu or a resize. */
    reset() { reset(); calm = 0; },
    /**
     * @param {number} ms time since the previous frame
     * @param {number} dpr pixel ratio now in use
     * @returns {boolean} true when the cap changed and the canvas needs sizing
     */
    frame(ms, dpr) {
      // A long gap is a hidden tab or a world loading, not a slow device.
      if (!(ms > 0) || ms > 250) { reset(); return false; }
      sum += ms;
      n++;
      if (sum < WINDOW_MS) return false;
      const avg = sum / n;
      const span = sum;
      reset();
      if (gaveUp) return false;
      const was = before;
      before = 0;
      if (was && avg > was * 0.9) {
        gaveUp = true;
        cap = above.pop();
        return true;
      }
      if (avg > SLOW_MS) {
        calm = 0;
        const next = STEPS.find(s => s < dpr - 0.01);
        if (next === undefined) return false;
        above.push(cap);
        cap = next;
        before = avg;
        return true;
      }
      calm = avg <= FAST_MS ? calm + span : 0;
      if (calm < HEADROOM_MS || roseOnce || !above.length) return false;
      roseOnce = true;
      cap = above.pop();
      calm = 0;
      return true;
    },
  };
}

/**
 * The tile rectangles of a moved cache that must be painted again, as
 * [x0, y0, x1, y1] with the far edges outside. `from` and `to` are the old and
 * new top left corners. `keep` is how many old edge tiles are painted again,
 * because a neighbour's grass or leaves hang over them.
 */
export function scrollRegions(from, to, cols, rows, keep = 2) {
  const out = [];
  const dx = to.ox - from.ox;
  const dy = to.oy - from.oy;
  const { ox, oy } = to;
  if (dx > 0) out.push([ox + cols - dx - keep, oy, ox + cols, oy + rows], [ox, oy, ox + keep, oy + rows]);
  if (dx < 0) out.push([ox, oy, ox - dx + keep, oy + rows], [ox + cols - keep, oy, ox + cols, oy + rows]);
  if (dy > 0) out.push([ox, oy + rows - dy - keep, ox + cols, oy + rows], [ox, oy, ox + cols, oy + keep]);
  if (dy < 0) out.push([ox, oy, ox + cols, oy - dy + keep], [ox, oy + rows - keep, ox + cols, oy + rows]);
  return out;
}

/** Rows the ground cache may keep above what is needed, so hills do not resize it. */
const CROP_KEEP = 8;
/** Rows of headroom taken when it must be sized again. */
const CROP_ROOM = 4;

/**
 * Where to cut the empty sky off the top of the ground cache. `needed` is the
 * first pixel row with anything in it, `had` the cut now in use (or null).
 * A new cut means a new canvas, and that means painting all of it.
 */
export function cropFor(needed, had, rowPx) {
  if (had != null && had <= needed && needed - had <= CROP_KEEP * rowPx) return had;
  return Math.max(0, needed - CROP_ROOM * rowPx);
}

/**
 * The cells in `ring` rings round a cache, last to be wanted first: take them
 * from the end. (dx, dy) is how the cache last moved; that side comes first.
 */
export function warmCells(ox, oy, cols, rows, ring, dx = 0, dy = 0) {
  const out = [];
  for (let ty = oy - ring; ty < oy + rows + ring; ty++) {
    for (let tx = ox - ring; tx < ox + cols + ring; tx++) {
      if (tx >= ox && tx < ox + cols && ty >= oy && ty < oy + rows) continue;
      out.push([tx, ty]);
    }
  }
  const ahead = ([tx, ty]) => Math.sign(dx) * (tx - ox - cols / 2) / cols + Math.sign(dy) * (ty - oy - rows / 2) / rows;
  return out.sort((a, b) => ahead(a) - ahead(b));
}

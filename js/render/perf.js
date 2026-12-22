/**
 * Pure parts of the render speed-up: spotting changes under a cache, and
 * choosing the resolution. No DOM, so tests can drive it.
 */

/**
 * Remembers a rectangle of a flat world array and says whether it changed.
 * Comparing beats dirty marks: gravity and world gen write tiles directly, and
 * a missed mark would leave a stale picture on screen.
 */
export function makeRegionWatch() {
  let last = null;
  let src = null;
  let key = '';
  return function changed(data, worldW, x0, y0, w, h) {
    const top = Math.max(0, y0);
    const rows = Math.max(0, Math.min(Math.floor(data.length / worldW), y0 + h) - top);
    const k = x0 + ',' + top + ',' + w + ',' + rows + ',' + worldW;
    let same = k === key && data === src;
    if (!last || last.length < w * rows) {
      last = new Uint8Array(w * rows);
      same = false;
    }
    let col = ((x0 % worldW) + worldW) % worldW;
    for (let i = 0; i < w; i++) {
      for (let j = 0, p = top * worldW + col, q = i; j < rows; j++, p += worldW, q += w) {
        const v = data[p];
        if (last[q] !== v) {
          last[q] = v;
          same = false;
        }
      }
      if (++col === worldW) col = 0;
    }
    src = data;
    key = k;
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

/**
 * Device-pixel resolution. Game code keeps drawing in logical W × H; the canvas
 * backing store is sized to the screen and scaled up to match, so nothing is
 * ever stretched by CSS (which is what made the old art look grainy).
 */

export const MAX_DPR = 2;
/** Fill-rate ceiling: past this an iPad drops frames for detail nobody sees. */
export const MAX_PIXELS = 2560 * 1440;

/** Device pixels per logical pixel, per axis. Live bindings. */
export let SX = 1;
export let SY = 1;

export function setRenderScale(sx, sy) {
  SX = Number.isFinite(sx) && sx > 0 ? sx : 1;
  SY = Number.isFinite(sy) && sy > 0 ? sy : SX;
}

/** Backing store size for a canvas shown at cssW × cssH CSS pixels. */
export function computeBacking(cssW, cssH, dpr) {
  let d = Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, MAX_DPR) : 1;
  const area = cssW * cssH * d * d;
  if (area > MAX_PIXELS) d *= Math.sqrt(MAX_PIXELS / area);
  return {
    width: Math.max(1, Math.floor(cssW * d + 1e-6)),
    height: Math.max(1, Math.floor(cssH * d + 1e-6)),
    dpr: d,
  };
}

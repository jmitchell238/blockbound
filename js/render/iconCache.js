/**
 * Rasterised item icons at the true device-pixel size, so nothing is ever
 * scaled up from a small bitmap. The cache is bounded because zoom changes
 * would otherwise keep adding sizes.
 */
import { drawItemArt, hasItemArt } from './items.js';

const MAX_ENTRIES = 160;
const MAX_PX = 320;
const cache = new Map();

/** The dark line round every icon, as a fraction of its size. */
const RIM = 0.015;
const RIM_COLOR = '#3a2418';

/** Device pixels per drawing unit under the current transform. */
export function deviceScale(ctx) {
  if (!ctx || typeof ctx.getTransform !== 'function') return 1;
  const m = ctx.getTransform();
  const k = m ? Math.hypot(m.a, m.b) : 1;
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/** Canvas holding item `id` at px x px, or null without art or a DOM. */
export function getItemCanvas(id, px) {
  if (!hasItemArt(id) || typeof document === 'undefined') return null;
  px = Math.max(8, Math.min(MAX_PX, Math.round(px) || 8));
  // Held things grow through a swing: in steps of 4 px, not a new picture each frame.
  if (px > 48) px = Math.min(MAX_PX, Math.ceil(px / 4) * 4);
  const key = id + '|' + px;
  let c = cache.get(key);
  if (c) {
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const g = c.getContext('2d');
  if (!g) return null;
  rimmed(g, id, px);
  cache.set(key, c);
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return c;
}

/**
 * The art with one even dark line round its whole outline, stamped from its own
 * shadow, so every icon reads alike whatever shapes it is built from.
 */
function rimmed(g, id, px) {
  const art = document.createElement('canvas');
  art.width = art.height = px;
  const a = art.getContext('2d');
  const r = px * RIM;
  drawItemArt(a, id, r, r, px - r * 2);
  const shadow = document.createElement('canvas');
  shadow.width = shadow.height = px;
  const s = shadow.getContext('2d');
  s.drawImage(art, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = RIM_COLOR;
  s.fillRect(0, 0, px, px);
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2;
    g.drawImage(shadow, Math.cos(turn) * r, Math.sin(turn) * r);
  }
  g.drawImage(art, 0, 0);
  art.width = shadow.width = 0;
}

/** Draw a cached icon into (x, y, s, s). False when there is no art for `id`. */
export function drawItemCached(ctx, id, x, y, s) {
  if (!hasItemArt(id)) return false;
  const c = getItemCanvas(id, s * deviceScale(ctx));
  if (!c) return drawItemArt(ctx, id, x, y, s);
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(c, x, y, s, s);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}

export function iconCacheSize() {
  return cache.size;
}

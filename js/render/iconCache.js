/**
 * Rasterised item icons at the true device-pixel size, so nothing is ever
 * scaled up from a small bitmap. The cache is bounded because zoom changes
 * would otherwise keep adding sizes.
 */
import { drawItemArt, hasItemArt } from './items.js';

const MAX_ENTRIES = 160;
const MAX_PX = 320;
const cache = new Map();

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
  drawItemArt(g, id, 0, 0, px);
  cache.set(key, c);
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return c;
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

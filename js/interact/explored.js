/**
 * Where he has been, for the big map: one bit for each 8x8 block of tiles.
 * A column of bits is one 16-bit number (the world is 128 tall). Pure: no DOM.
 *
 * meta.explored holds { w, cols } in play, or the packed string just after
 * loading, until exploredOf() is given the world's width.
 */
import { WORLD_H } from '../core/constants.js';

export const CELL = 8;
const ROWS = Math.ceil(WORLD_H / CELL);
/** Longest packed string: keeps the widest world near 2 KB however it was dug. */
export const PACK_LIMIT = 1900;

export function makeExplored(worldW) {
  return { w: worldW, cols: new Uint16Array(Math.ceil(worldW / CELL)) };
}

const mod = (n, m) => ((n % m) + m) % m;

export function isExplored(exp, tx, ty) {
  if (ty < 0 || ty >= WORLD_H) return false;
  return (exp.cols[mod(Math.floor(tx), exp.w) >> 3] >> (ty >> 3) & 1) === 1;
}

/** Mark every block the tile rect touches. x goes round the world, y does not. */
export function markRect(exp, x0, y0, x1, y1) {
  const top = Math.max(0, Math.floor(y0 / CELL));
  const bottom = Math.min(ROWS - 1, Math.floor(y1 / CELL));
  if (bottom < top) return;
  const bits = ((1 << (bottom - top + 1)) - 1) << top;
  const n = exp.cols.length;
  const first = Math.floor(x0 / CELL);
  const last = Math.min(Math.floor(x1 / CELL), first + n - 1);
  for (let c = first; c <= last; c++) exp.cols[mod(c, n)] |= bits;
}

/**
 * How far round him counts as seen: what fits the screen (halfW x halfH tiles),
 * but never far. Below ground the dark hides most of it, so less again.
 */
export function seenReach(halfW, halfH, underground) {
  const [mx, my] = underground ? [14, 9] : [32, 14];
  return { x: Math.round(Math.min(mx, halfW)), y: Math.round(Math.min(my, halfH)) };
}

export function isUnderground(world, x, y) {
  const s = world.surface;
  return !!s && y > s[mod(Math.floor(x), s.length)] + 7;
}

/**
 * Mark what is around him. Cheap to call every frame: it only works when he
 * crosses into another block or the reach changes. `state` remembers where.
 */
export function explore(exp, state, x, y, reach) {
  const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL) + ',' + reach.x + ',' + reach.y;
  if (state.key === key) return false;
  state.key = key;
  markRect(exp, x - reach.x, y - reach.y, x + reach.x, y + reach.y);
  return true;
}

/** What an older save starts with: him, home, his portals and the villages he found. */
export function seedExplored(exp, world, player) {
  const around = (x, y, rx = 16, ry = 12) => markRect(exp, x - rx, y - ry, x + rx, y + ry);
  const meta = world.meta || {};
  if (player) {
    around(player.x, player.y, 24, 14);
    if (player.spawnX != null) around(player.spawnX, player.spawnY);
  }
  const mid = Math.floor(exp.w / 2);
  if (world.surface) around(mid, world.surface[mid]);
  for (const key in meta.portals || {}) {
    const [x, y] = key.split(',').map(Number);
    around(x + 1, y);
  }
  for (const v of meta.villages || []) {
    if (v.found) around(v.cx, v.g, v.half + 8, 12);
  }
  for (const r of (meta.villagers && meta.villagers.list) || []) around(r.sx, r.sy);
}

/** The explored blocks of this world, unpacked or made (and seeded) as needed. */
export function exploredOf(world, player) {
  const meta = world.meta;
  let e = meta.explored;
  if (e && typeof e !== 'string' && e.w === world.w) return e;
  const read = typeof e === 'string' ? unpackExplored(e, world.w) : null;
  e = read || makeExplored(world.w);
  if (!read) seedExplored(e, world, player);
  meta.explored = e;
  return e;
}

// ------------------------------------------------------------------ save

/**
 * "shift.base64": runs of equal columns as [count, low byte, high byte]. A map
 * too ragged to fit is saved with columns joined in pairs (then fours...), which
 * shows a little more when loaded and never less.
 */
export function packExplored(exp) {
  if (!exp) return undefined;
  if (typeof exp === 'string') return exp;
  for (let shift = 0; ; shift++) {
    const bytes = [];
    const n = exp.cols.length >> shift;
    let run = 0;
    let prev = -1;
    for (let i = 0; i <= n; i++) {
      let v = -1;
      if (i < n) {
        v = 0;
        for (let k = 0; k < (1 << shift); k++) v |= exp.cols[(i << shift) + k];
      }
      if (v === prev && run < 255) { run++; continue; }
      if (run) bytes.push(run, prev & 255, prev >> 8);
      prev = v;
      run = 1;
    }
    const out = shift + '.' + btoa(String.fromCharCode(...bytes));
    if (out.length <= PACK_LIMIT) return out;
  }
}

/** Null for anything that does not read as a map of this world. */
export function unpackExplored(text, worldW) {
  try {
    const dot = text.indexOf('.');
    const shift = Number(text.slice(0, dot));
    const raw = atob(text.slice(dot + 1));
    const exp = makeExplored(worldW);
    let col = 0;
    for (let o = 0; o + 2 < raw.length; o += 3) {
      const v = raw.charCodeAt(o + 1) | (raw.charCodeAt(o + 2) << 8);
      for (let k = raw.charCodeAt(o) << shift; k > 0; k--) exp.cols[col++] = v;
    }
    return dot > 0 && col === exp.cols.length ? exp : null;
  } catch (_) {
    return null;
  }
}

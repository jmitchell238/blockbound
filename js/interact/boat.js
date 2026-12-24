/**
 * Where the boat would go from where he is. Pure.
 *
 * He can launch onto the water he is in, or water on either side with at most
 * one block between, its surface level with his feet or a step or two down.
 */
import { BLOCK } from '../content/blocks.js';
import { getTile, waterTop, wrapX, wrapDeltaX } from '../world/index.js';
import { bodySolid, blocksWay } from '../world/trees.js';
import { bodyFits } from '../world/shapes.js';
import { BOAT_DRAFT } from '../player/index.js';

export const NEED_WATER = 'Get next to water to launch the boat';
export const GET_CLOSER = 'Get closer to launch the boat there';
export const SMALL_WATER = 'That water is too small for the boat';
export const NO_ROOM = 'No room for the boat there';

/** Columns away: one block may lie between him and the water. */
const REACH_COLS = 2;
/** How far under his feet the surface may be, and how far over (on a half block). */
const DOWN = 2.05;
const UP = 0.55;
/** The hull is wider than a tile, so he sits this far out from a bank. */
const SHIFT = 0.4;

const isWater = (world, x, y) => getTile(world, x, y) === BLOCK.WATER;

/** The surface row of the water a tap on (x, y) means, or null. */
export function tappedWater(world, x, y) {
  return waterTop(world, x, y) ?? (getTile(world, x, y) === BLOCK.AIR ? waterTop(world, x, y + 1) : null);
}

/** Two surfaces in one row with nothing but water between. */
function joined(world, a, b, top) {
  const d = Math.round(wrapDeltaX(a + 0.5, b + 0.5));
  if (Math.abs(d) > 200) return false;
  for (let i = 0; i <= Math.abs(d); i++) if (!isWater(world, a + Math.sign(d) * i, top)) return false;
  return true;
}

/** The boat on the surface of column tx: { x, y }, or { why } it cannot sit there. */
function berth(world, player, tx, top) {
  const y = top + BOAT_DRAFT;
  const fits = (x) => {
    if (!bodyFits(world, x, y, player.w, player.h)) return false;
    for (let j = Math.floor(y - player.h + 0.01); j < top; j++) {
      const id = getTile(world, Math.floor(x), j);
      if (id === BLOCK.WATER || id === BLOCK.LAVA) return false;
    }
    return true;
  };
  if (!fits(tx + 0.5)) return { why: NO_ROOM };
  const wide = (d) => isWater(world, tx + d, top) && !bodySolid(world, tx + d, top - 1);
  const l = wide(-1);
  const r = wide(1);
  if (!l && !r) return { why: SMALL_WATER };
  let x = tx + 0.5 + (l === r ? 0 : r ? SHIFT : -SHIFT);
  if (!fits(x)) x = tx + 0.5;
  return { x: wrapX(tx) + (x - tx), y };
}

/** The surface under open air in column x, looking down from his feet. */
function surfaceBelow(world, x, feet) {
  const from = Math.floor(feet - 0.05);
  for (let y = from; y <= Math.floor(feet + DOWN); y++) {
    if (isWater(world, x, y)) return waterTop(world, x, y);
    if (bodySolid(world, x, y)) break;
  }
  return null;
}

/** No wall in the gap before column col + dir * d. A roof over the water itself is berth's to say. */
function openWay(world, player, col, dir, d) {
  for (let i = 1; i < d; i++) {
    for (let y = Math.floor(player.y - player.h + 0.01); y <= Math.floor(player.y - UP); y++) {
      if (blocksWay(world, col + dir * i, y)) return false;
    }
  }
  return true;
}

/**
 * @param {object} [want]
 * @param {number} [want.side] -1 / 1, tried first; else the way he faces
 * @param {{x:number, top:number}} [want.water] only the water that was tapped
 * @returns {{ok:true, x:number, y:number, tx:number, top:number}|{ok:false, why:string}}
 */
export function boatSpot(world, player, { side, water } = {}) {
  const col = Math.floor(player.x);
  const first = side || (player.facing < 0 ? -1 : 1);
  let why = null;
  const attempt = (tx, top) => {
    if (water && (water.top !== top || !joined(world, tx, water.x, top))) return null;
    const b = berth(world, player, tx, top);
    if (b.why) {
      why = why || b.why;
      return null;
    }
    return { ok: true, x: b.x, y: b.y, tx: wrapX(tx), top };
  };

  // The water he stands or swims in, however deep.
  const rows = [player.y - 0.05, player.y - player.h * 0.5];
  if (!player.onGround) rows.push(player.y + 0.05);
  const at = rows.find((y) => isWater(world, col, y));
  if (at !== undefined) {
    const top = waterTop(world, col, at);
    for (const tx of [col, col + first, col - first]) {
      const found = (tx === col || joined(world, col, tx, top)) && attempt(tx, top);
      if (found) return found;
    }
  }

  const tries = [[first, 0], [first, 1], [first, 2], [-first, 1], [-first, 2]];
  // The very tile tapped, when it is near enough.
  if (water) {
    const off = Math.round(wrapDeltaX(col + 0.5, water.x + 0.5));
    if (off && Math.abs(off) <= REACH_COLS) tries.unshift([Math.sign(off), Math.abs(off)]);
  }
  for (const [dir, d] of tries) {
    const tx = col + dir * d;
    const top = surfaceBelow(world, tx, player.y);
    if (top == null || top < player.y - UP || top > player.y + DOWN) continue;
    if (!openWay(world, player, col, dir, d)) continue;
    const found = attempt(tx, top);
    if (found) return found;
  }
  return { ok: false, why: why || NEED_WATER };
}

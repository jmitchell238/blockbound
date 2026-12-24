/**
 * Half blocks and slopes: how high the floor is inside a tile, and the few
 * body tests built on it. They are solid to light, rain and water like any
 * block; only movement treats the space above their surface as open.
 * With none of them nearby, every mover takes its old path unchanged.
 */
import { BLOCK, BLOCK_META, isPlatform, isFence, isLeaves, isWalkThrough, oakOf } from '../content/blocks.js';
import { getTile, getWall } from './index.js';
import { isFenceWall } from '../content/walls.js';
import { blocksWay } from './trees.js';

/** The tallest rise walked up, and the deepest drop followed down, without a jump. */
export const STEP = 0.55;

/** Height of the floor in a tile at fx (0 left edge, 1 right), 0 to 1. */
export function floorAt(id, fx) {
  const m = BLOCK_META[id];
  if (!m) return 0;
  const f = fx < 0 ? 0 : fx > 1 ? 1 : fx;
  if (m.shape === 'half') return 0.5;
  // Two treads: the riser is exactly halfway, and standing on it is standing low.
  if (m.steps) return (m.shape === 'up' ? f > 0.5 + 1e-9 : f < 0.5 - 1e-9) ? 1 : 0.5;
  if (m.shape === 'up') return f;
  if (m.shape === 'down') return 1 - f;
  return m.solid ? 1 : 0;
}

/** A tile with a floor partway up it (an arch is only a picture). */
export const isShaped = (id) => {
  const s = BLOCK_META[id] && BLOCK_META[id].shape;
  return s === 'half' || s === 'up' || s === 'down';
};

/** Whether the fence at (x, y) has something to reach to on side -1 (left) or 1. */
function fenceMeets(world, x, y, side) {
  const id = getTile(world, x + side, y);
  if (isFence(id)) return true;
  // Doors, open or shut.
  if (oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP) return true;
  if (!isBuilt(id)) return false;
  // A slope or half block only where the side it shows the fence is full height.
  return !isShaped(id) || floorAt(id, side < 0 ? 1 : 0) === 1;
}

/** A whole block: something to nail to, on whichever side of it is full. */
function isBuilt(id) {
  const m = BLOCK_META[id];
  // Furniture, platforms, plants and the narrow pillar are not.
  return !!(m && m.solid && !isWalkThrough(id) && !isPlatform(id) && !isLeaves(id) && id !== BLOCK.PILLAR);
}

/** The post carries on out of the top of its tile: to a fence, or to a block it holds up. */
const postUp = (id) => isFence(id) || isBuilt(id);

/** And out of the bottom: to a fence, or down to a half block or slope. */
const postDown = (id) => isFence(id) || (isBuilt(id) && isShaped(id));

/** Which way a fence is joined: 1 left, 2 right, 4 the post goes on up, 8 on down. */
export function fenceMask(world, x, y) {
  return (fenceMeets(world, x, y, -1) ? 1 : 0) | (fenceMeets(world, x, y, 1) ? 2 : 0)
    | (postUp(getTile(world, x, y - 1)) ? 4 : 0) | (postDown(getTile(world, x, y + 1)) ? 8 : 0);
}

/** The same for a background fence: it also runs on to more of itself. */
export function backFenceMask(world, x, y) {
  const more = (dx, dy) => isFenceWall(getWall(world, x + dx, y + dy));
  return (more(-1, 0) || fenceMeets(world, x, y, -1) ? 1 : 0) | (more(1, 0) || fenceMeets(world, x, y, 1) ? 2 : 0)
    | (more(0, -1) ? 4 : 0) | (more(0, 1) || postDown(getTile(world, x, y + 1)) ? 8 : 0);
}

/**
 * How far below a fence's tile its post has to reach to stand on a half block
 * or slope, at the left and right edges of the tile; null when it need not.
 */
export function footDrop(world, x, y) {
  const id = getTile(world, x, y + 1);
  // A fence stands in the middle of its tile, which on steps is the low tread.
  if (BLOCK_META[id]?.steps) return [0.5, 0.5];
  return isShaped(id) ? [1 - floorAt(id, 0), 1 - floorAt(id, 1)] : null;
}

/** Highest surface of shaped tile (rx, ty) under the span, or null if the span misses it. */
export function shapeTop(id, rx, ty, left, right) {
  if (right <= rx + 1e-9 || left >= rx + 1 - 1e-9) return null;
  return ty + 1 - Math.max(floorAt(id, left - rx), floorAt(id, right - rx));
}

export function shapedNear(world, left, right, top, bottom) {
  for (let ty = Math.floor(top); ty <= Math.floor(bottom); ty++) {
    for (let tx = Math.floor(left); tx <= Math.floor(right); tx++) {
      if (isShaped(getTile(world, tx, ty))) return true;
    }
  }
  return false;
}

/**
 * The highest thing to stand on under the span with its top between `from`
 * and `to`, or null. `fulls` counts whole blocks and platforms too.
 */
export function surfaceIn(world, left, right, from, to, fulls = true, full = blocksWay) {
  let best = null;
  for (let ty = Math.floor(from) - 1; ty <= Math.floor(to); ty++) {
    for (let tx = Math.floor(left + 1e-9); tx <= Math.floor(right - 1e-9); tx++) {
      const id = getTile(world, tx, ty);
      let s = null;
      if (isShaped(id)) s = shapeTop(id, tx, ty, left, right);
      else if (fulls && (isPlatform(id) || full(world, tx, ty))) s = ty;
      if (s != null && s >= from - 1e-9 && s <= to + 1e-9 && (best == null || s < best)) best = s;
    }
  }
  return best;
}

/**
 * A sudden half step is drawn as a quick rise or fall: `lift` is added to where
 * a body is drawn and runs out in a few frames. `before` is its old feet.
 */
export function easeStep(e, before, dt) {
  const jumped = before - e.y;
  if (Math.abs(jumped) > 0.3 && Math.abs(jumped) <= 0.6) e.lift = (e.lift || 0) + jumped;
  // More than one half step behind (steps run up come one on another) is made up quicker.
  const left = Math.min(1.1, Math.abs(e.lift || 0));
  if (e.lift) e.lift = Math.sign(e.lift) * Math.max(0, left - (4 + 20 * Math.max(0, left - 0.5)) * dt);
}

/** Whole blocks stop a body; a platform over his head does not. */
const wallTo = (world, x, y) => blocksWay(world, x, y) && !isPlatform(getTile(world, x, y));

/** Room for a body with its feet at feetY; a shaped tile counts only below its surface. */
export function bodyFits(world, x, feetY, w, h, stop = wallTo) {
  const left = x - w / 2;
  const right = x + w / 2;
  for (let ty = Math.floor(feetY - h + 0.01); ty <= Math.floor(feetY - 0.002); ty++) {
    for (let tx = Math.floor(left + 0.01); tx <= Math.floor(right - 0.01); tx++) {
      const id = getTile(world, tx, ty);
      if (isShaped(id)) {
        const s = shapeTop(id, tx, ty, left, right);
        if (s != null && s < feetY - 0.002) return false;
      } else if (stop(world, tx, ty)) return false;
    }
  }
  return true;
}

/** Feet inside tile (x, row) are inside its solid part. */
export function feetInside(world, x, row, feetY) {
  const id = getTile(world, Math.floor(x), row);
  return !isShaped(id) || feetY > row + 1 - floorAt(id, x - Math.floor(x)) + 0.05;
}

/**
 * One walking step along shaped ground, from x to nx. The new feet height, or
 * null when the way is shut or nothing is there to stand on.
 */
export function walkShaped(world, y, nx, w, h, stop = wallTo, drop = STEP) {
  const full = stop === wallTo ? blocksWay : stop;
  const s = surfaceIn(world, nx - w / 2, nx + w / 2, y - STEP, y + drop, true, full);
  // Something must be under the middle, not just under a toe. A body wider than a
  // tile may reach two treads past its middle, so it looks a little wider.
  const mid = Math.max(0.01, w / 2 - 0.49);
  return s != null && surfaceIn(world, nx - mid, nx + mid, s - 0.001, s + 0.6, true, full) != null
    && bodyFits(world, nx, s, w, h, stop) ? s : null;
}

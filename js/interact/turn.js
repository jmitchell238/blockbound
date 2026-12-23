/**
 * Turning things to face left or right: chairs, beds and slopes. Pure.
 * A chair or bed facing left is an entry in meta.turned; a slope facing the
 * other way is simply its twin block.
 */
import { BLOCK, BLOCK_META, isBed, isBedFoot, footOf, oakOf, faced } from '../content/blocks.js';
import { getTile, setTile, wrapX, wrapDeltaX, bedPair } from '../world/index.js';
import { shapeTop } from '../world/shapes.js';
import { getTurned, setTurned } from './meta.js';

const isSeat = (id) => oakOf(id) === BLOCK.CHAIR;
export const isFurnitureTurnable = (id) => isSeat(id) || isBed(id) || isBedFoot(id);
const shapeOf = (id) => (BLOCK_META[id] ? BLOCK_META[id].shape : null);
export const isSlopeKind = (id) => shapeOf(id) === 'up' || shapeOf(id) === 'down';
export const isTurnable = (id) => isFurnitureTurnable(id) || isSlopeKind(id);

/** The slope facing the other way. */
const twinOf = (id) => (shapeOf(id) === 'up' ? faced(id, -1) : BLOCK_META[id].drops);

/** The block that goes down for a held slope facing left or right. */
export const slopeFacing = (id, left) => ((shapeOf(id) === 'down') === left ? id : twinOf(id));

/**
 * Which way it goes down when he has not pressed Turn: a slope by the way he
 * faces, a chair toward a table beside it, everything else as drawn.
 */
export function autoLeft(world, id, x, y, facing) {
  if (isSlopeKind(id)) return shapeOf(id) === 'down' || facing < 0;
  // A bed's foot goes the way he faces.
  if (isBed(id)) return facing < 0;
  if (!isSeat(id) || x == null) return false;
  const table = (dx) => oakOf(getTile(world, x + dx, y)) === BLOCK.TABLE;
  return table(-1) && !table(1);
}

export const isFacingLeft = (world, x, y) => {
  const id = getTile(world, x, y);
  if (isSlopeKind(id)) return shapeOf(id) === 'down';
  return !!world.meta && getTurned(world.meta, wrapX(x), y);
};

/** A body {x (middle), y (feet), w, h} would be inside slope `id` at (tx, ty). */
function caught(id, tx, ty, b) {
  const x = tx + 0.5 + wrapDeltaX(tx + 0.5, b.x);
  const top = shapeTop(id, tx, ty, x - b.w / 2, x + b.w / 2);
  return top != null && b.y > top + 0.02 && b.y - b.h < ty + 1 - 0.02;
}

/**
 * Flip the placed thing at (x, y) where it stands: nothing is dug or spent.
 * @returns {'turned'|'blocked'|null} blocked when the slope would trap a body
 */
export function turnPlaced(world, x, y, bodies = []) {
  x = wrapX(x);
  const id = getTile(world, x, y);
  const bed = (isBed(id) || isBedFoot(id)) && bedPair(world, x, y);
  if (bed) {
    // Head and foot change places within the same two tiles.
    setTile(world, bed.x, y, footOf(bed.id), { keepPair: true });
    setTile(world, bed.fx, y, bed.id, { keepPair: true });
    setTurned(world.meta, bed.x, y, !bed.left);
    setTurned(world.meta, bed.fx, y, !bed.left);
  } else if (isFurnitureTurnable(id) && !isBedFoot(id)) {
    setTurned(world.meta, x, y, !getTurned(world.meta, x, y));
  } else if (isSlopeKind(id)) {
    const next = twinOf(id);
    if (bodies.some((b) => caught(next, x, y, b))) return 'blocked';
    setTile(world, x, y, next);
  } else return null;
  // The ground picture is kept, and a turned chair changes no tile.
  world.decorRev = (world.decorRev || 0) + 1;
  return 'turned';
}

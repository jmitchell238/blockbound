/**
 * Tree felling.
 *
 * Chopping the base of a tree should bring the whole thing down. Leaving a
 * floating trunk reads, to a child, like the game ignored them — and a trunk
 * you can walk into but not walk past reads as being stuck.
 *
 * The hard part is telling a *tree* from a *wooden house*. A house made of
 * planks-in-the-rough is the same block id, and demolishing one because a kid
 * mined a corner would be heartbreaking. So felling only fires when the
 * connected wood looks like a trunk: narrow, small, and wearing leaves.
 */
import { BLOCK, isLeaves, isLog } from '../content/blocks.js';
import { roomWall } from '../content/walls.js';
import { getTile, getWall, setTile, markLightDirty, wrapX, wrapDeltaX } from './index.js';
import { collectWood, isTrunkWidth, NEIGHBOURS, key } from './trees.js';

/** How far canopy leaves may sit from the wood they hang on. */
const CANOPY_REACH = 4;
const MAX_CANOPY_TILES = 320;

/**
 * Decide whether the wood above a freshly-mined tile is a tree, and if so
 * remove the trunk and its canopy.
 *
 * Call this *after* the mined tile itself has been cleared, passing the tile
 * that was mined. Nothing below the cut is touched, so chopping halfway up a
 * trunk fells only the top half.
 *
 * @param {any} world
 * @param {number} tx tile x of the block that was mined
 * @param {number} ty tile y of the block that was mined
 * @returns {{tx:number, ty:number, id:number}[]} tiles removed (empty if not a tree)
 */
export function fellTree(world, tx, ty) {
  tx = wrapX(Math.floor(tx));
  ty = Math.floor(ty);
  if (!isLog(getTile(world, tx, ty - 1))) return [];

  const trunk = collectTrunk(world, tx, ty - 1, ty);
  // Wood with a wall behind it was built, not grown (a tree house's trunk).
  if (!trunk || trunk.some(t => roomWall(getWall(world, t.tx, t.ty)))) return [];

  const canopy = collectCanopy(world, trunk);
  if (!canopy.length) return []; // no leaves — a wooden pillar someone built

  const removed = [];
  const cols = new Set();
  for (const t of trunk.concat(canopy)) {
    const id = getTile(world, t.tx, t.ty);
    if (!isLog(id) && !isLeaves(id)) continue;
    setTile(world, t.tx, t.ty, BLOCK.AIR, { silent: true });
    removed.push({ tx: t.tx, ty: t.ty, id });
    cols.add(t.tx);
  }
  // One light pass per column instead of one per tile: markLightDirty already
  // fans out sideways, so per-tile calls would be the same work many times.
  for (const cx of cols) markLightDirty(world, cx, ty);
  return removed;
}

/** Trunk above the cut, or null when the shape fails the "this is a tree" test. */
function collectTrunk(world, sx, sy, floorY) {
  const { tiles, over } = collectWood(world, sx, sy, floorY);
  return !over && isTrunkWidth(tiles) ? tiles : null;
}

/** Leaves connected to the trunk, within CANOPY_REACH of some felled wood. */
function collectCanopy(world, trunk) {
  const near = (x, y) => trunk.some(
    (t) => Math.abs(wrapDeltaX(t.tx, x)) <= CANOPY_REACH && Math.abs(t.ty - y) <= CANOPY_REACH,
  );

  const seen = new Set();
  const out = [];
  const queue = [];
  for (const t of trunk) {
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = wrapX(t.tx + dx);
      const ny = t.ty + dy;
      const k = key(nx, ny);
      if (seen.has(k) || !isLeaves(getTile(world, nx, ny))) continue;
      seen.add(k);
      queue.push({ tx: nx, ty: ny });
    }
  }

  while (queue.length) {
    const cur = queue.shift();
    out.push(cur);
    if (out.length >= MAX_CANOPY_TILES) break;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = wrapX(cur.tx + dx);
      const ny = cur.ty + dy;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      if (!isLeaves(getTile(world, nx, ny))) continue;
      if (!near(nx, ny)) continue;
      seen.add(k);
      queue.push({ tx: nx, ty: ny });
    }
  }
  return out;
}

/**
 * Which wood is a tree, and which wood stops a body.
 *
 * A tree trunk is scenery: he, animals and enemies pass in front of it. All
 * other wood is a build and stays solid. felling.js shares the shape test.
 * When in doubt the answer is "build", so a house never leaks.
 */
import { BLOCK, LOG_OF, isLeaves, isWalkThrough, isLog, woodOfLeaves } from '../content/blocks.js';
import { tileKey } from '../content/items.js';
import { WORLD_H } from '../core/constants.js';
import { getTile, getWall, isSolid, wrapX, wrapDeltaX } from './index.js';
import { roomWall } from '../content/walls.js';

/** A trunk wider than this is a wall, not a tree. */
const MAX_TRUNK_COLS = 3;
/** A wood blob bigger than this is a build, not a tree. */
const MAX_TRUNK_TILES = 96;
/** Trees grow 3 to 5 tall; a taller column is something somebody built. */
const MAX_TRUNK_HEIGHT = 6;

export const NEIGHBOURS = [
  [0, -1], [0, 1], [-1, 0], [1, 0],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

export const key = (x, y) => `${wrapX(x)},${y}`;

/** Connected wood from a seed, above `floorY`. `over` when it is too big. */
export function collectWood(world, sx, sy, floorY = WORLD_H) {
  const seen = new Set([key(sx, sy)]);
  const out = [{ tx: wrapX(sx), ty: sy }];
  for (let n = 0; n < out.length; n++) {
    if (out.length > MAX_TRUNK_TILES) return { tiles: out, over: true };
    const cur = out[n];
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = wrapX(cur.tx + dx);
      const ny = cur.ty + dy;
      if (ny >= floorY) continue; // never chase wood at or below the cut
      const k = key(nx, ny);
      if (seen.has(k) || !isLog(getTile(world, nx, ny))) continue;
      seen.add(k);
      out.push({ tx: nx, ty: ny });
    }
  }
  return { tiles: out, over: false };
}

/** Width test, on the wrapped axis so the world seam is not a map-wide trunk. */
export function isTrunkWidth(tiles) {
  const base = tiles[0].tx;
  let lo = 0;
  let hi = 0;
  for (const t of tiles) {
    const d = wrapDeltaX(base, t.tx);
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return hi - lo + 1 <= MAX_TRUNK_COLS;
}

/**
 * Stricter than felling on purpose: every column must be one short run with
 * open canopy on top. A log wall under a roof or with a back wall fails. Wider
 * than a trunk passes only as a row of trees, every column two tall or more.
 */
function looksLikeTree(world, tiles) {
  const cols = new Map();
  for (const t of tiles) {
    if (roomWall(getWall(world, t.tx, t.ty))) return false;
    const c = cols.get(t.tx) || { top: t.ty, bottom: t.ty, n: 0 };
    c.top = Math.min(c.top, t.ty);
    c.bottom = Math.max(c.bottom, t.ty);
    c.n++;
    cols.set(t.tx, c);
  }
  const grove = !isTrunkWidth(tiles);
  const leaf = (x, y) => isLeaves(getTile(world, x, y));
  for (const [x, c] of cols) {
    if (c.n !== c.bottom - c.top + 1 || c.n > MAX_TRUNK_HEIGHT) return false;
    if (grove && c.n < 2) return false;
    const above = getTile(world, x, c.top - 1);
    if (above !== BLOCK.AIR && !isLeaves(above)) return false;
    if (!(isLeaves(above) || leaf(x - 1, c.top - 1) || leaf(x + 1, c.top - 1)
        || leaf(x - 1, c.top) || leaf(x + 1, c.top))) return false;
  }
  return true;
}

/** Answers per world, dropped whenever something near wood changes. */
const cache = new WeakMap();
const barks = new WeakMap();

/** An oak log he put down himself: it is only ever what it looks like. */
export const isPlacedLog = (world, x, y) => !!world.meta?.placedLogs?.[tileKey(wrapX(x), y)];

export function notePlacedLog(world, x, y) {
  if (world.meta) (world.meta.placedLogs ||= Object.create(null))[tileKey(wrapX(x), y)] = 1;
}

export function forgetPlacedLog(world, x, y) {
  if (world.meta?.placedLogs) delete world.meta.placedLogs[tileKey(wrapX(x), y)];
}

/**
 * The wood of the crown over these logs. Old worlds grew every tree with an oak
 * trunk, so only the leaves say which tree it was. The leaves close over a
 * trunk are its own, those further out may be a neighbor's; it takes more than
 * half of them to be another wood, else it is oak.
 */
function crownWood(world, trunk) {
  const tops = new Map();
  for (const t of trunk) if (!(tops.get(t.tx) <= t.ty)) tops.set(t.tx, t.ty);
  // Only if he has stripped it that close, look as far out as a crown reaches.
  for (const reach of [1, 3]) {
    const near = new Map();
    for (const [x, top] of tops) {
      for (let dy = -4; dy <= 1; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const id = getTile(world, wrapX(x + dx), top + dy);
          if (!isLeaves(id)) continue;
          const k = key(x + dx, top + dy);
          const w = (dx ? 2 : 3) * (dy < 0 ? 2 : 1);
          if (!(near.get(k)?.w >= w)) near.set(k, { w, wood: woodOfLeaves(id) });
        }
      }
    }
    if (!near.size) continue;
    const sum = {};
    let all = 0;
    for (const { w, wood } of near.values()) {
      all += w;
      if (wood) sum[wood] = (sum[wood] || 0) + w;
    }
    return Object.keys(sum).find(wood => sum[wood] * 2 > all) || 'oak';
  }
  return 'oak';
}

/**
 * The log that the oak logs of the tree at (x, y) stand for. Oak for anything
 * built: behind a wall, or neither narrow like a trunk nor a standing tree.
 */
export function trunkGives(world, x, y) {
  const { tiles, over } = collectWood(world, x, y);
  if (over || tiles.some(t => roomWall(getWall(world, t.tx, t.ty)))) return BLOCK.WOOD;
  if (!isTrunkWidth(tiles) && !isTreeTrunk(world, x, y)) return BLOCK.WOOD;
  return LOG_OF[crownWood(world, tiles)];
}

/** Whose bark to draw on this log: an old tree's oak trunk shows its own. */
export function barkOf(world, x, y) {
  const id = getTile(world, x, y);
  if (id !== BLOCK.WOOD || isPlacedLog(world, x, y) || !isTreeTrunk(world, x, y)) return id;
  let known = barks.get(world);
  if (!known) barks.set(world, (known = new Map()));
  const at = key(x, y);
  if (!known.has(at)) known.set(at, trunkGives(world, wrapX(x), y));
  return known.get(at);
}

export function isTreeTrunk(world, x, y) {
  if (!isLog(getTile(world, x, y))) return false;
  x = wrapX(Math.floor(x));
  y = Math.floor(y);
  let known = cache.get(world);
  if (!known) cache.set(world, (known = new Map()));
  const hit = known.get(key(x, y));
  if (hit !== undefined) return hit;
  const { tiles, over } = collectWood(world, x, y);
  const tree = !over && looksLikeTree(world, tiles);
  for (const t of tiles) known.set(key(t.tx, t.ty), tree);
  return tree;
}

/** A tile or back wall changed at (x, y). */
export function forgetTrees(world, x, y) {
  const known = cache.get(world);
  if (!known || !known.size) return;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      // The changed cell itself may have just stopped being wood.
      if (isLog(getTile(world, x + dx, y + dy)) || known.has(key(x, y))) {
        known.clear();
        barks.get(world)?.clear();
        return;
      }
    }
  }
}

/** Solid to a body: isSolid, minus tree trunks. */
export function bodySolid(world, x, y) {
  return isSolid(world, x, y) && !isTreeTrunk(world, x, y);
}

/**
 * Stops someone walking. Furniture is solid only from above: he walks in front
 * of it, so nothing that steers him should treat it as a wall or a step.
 */
export function blocksWay(world, x, y) {
  return bodySolid(world, x, y) && !isWalkThrough(getTile(world, x, y));
}

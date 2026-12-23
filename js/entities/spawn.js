/**
 * Hatching a spawn egg. Finds a sound place near the tapped tile and puts the
 * creature there, marked `egg`. Pure.
 */
import { WORLD_H, SKY_LIMIT } from '../core/constants.js';
import { BLOCK, isFence } from '../content/blocks.js';
import { SPAWN_EGGS } from '../content/spawneggs.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { blocksWay } from '../world/trees.js';
import { isShaped, surfaceIn, bodyFits } from '../world/shapes.js';
import { ANIMALS, makeAnimal } from './animals.js';
import { MOB, makeMob } from './mobs.js';
import { FISH, fits, makeFish } from './fish.js';

/** Hatched animals (not yet friends) a world keeps, and hatched mobs about at once. */
export const HATCH_LIMIT = 40;
export const MOB_EGG_LIMIT = 12;

const eggs = (list) => (list || []).filter(e => e.egg).length;
export const hatchedAnimals = (ents) => eggs(ents.animals) + eggs(ents.critters) + eggs(ents.fish);
export const hatchedMobs = (ents) => eggs(ents.hostiles);

export function sizeOf(egg) {
  const d = egg.family === 'animal' ? ANIMALS[egg.kind] : MOB[egg.kind];
  return { w: d.w, h: d.h };
}

/** Nothing is hatched into a wall, a platform, a fence, water or lava. */
const closed = (world, x, y) => {
  const t = getTile(world, x, y);
  return t === BLOCK.WATER || t === BLOCK.LAVA || isFence(t) || blocksWay(world, x, y);
};
/** Can the egg's puff travel through this cell? Never through a wall or a floor. */
const passes = (world, x, y) => isShaped(getTile(world, x, y))
  || !(blocksWay(world, x, y) || isFence(getTile(world, x, y)));

/** Cells joined to (tx, ty) without crossing anything solid. */
function reachable(world, tx, ty, inside) {
  const seen = new Map();
  const queue = [[0, ty]];
  seen.set('0,' + ty, [0, ty]);
  while (queue.length) {
    const [dx, y] = queue.shift();
    for (const [nx, ny] of [[dx, y + 1], [dx - 1, y], [dx + 1, y], [dx, y - 1]]) {
      const key = nx + ',' + ny;
      if (seen.has(key) || Math.abs(nx) > 2 || ny < ty - 2 || ny > ty + 6) continue;
      if (ny < SKY_LIMIT || ny >= WORLD_H - 1 || !inside(world, wrapX(tx + nx), ny)) continue;
      seen.set(key, [nx, ny]);
      queue.push([nx, ny]);
    }
  }
  return [...seen.values()];
}

/** How much a spot is crowded: an egg tapped on an animal goes beside it. */
function crowd(ents, x, y) {
  let n = 0;
  for (const list of [ents.animals, ents.critters, ents.hostiles]) {
    for (const a of list || []) if (Math.abs(wrapDeltaX(x, a.x)) < 0.7 && Math.abs(y - a.y) < 0.8) n++;
  }
  return n;
}

/** Feet position for a w by h land creature near the tapped tile, or null. */
export function landSpot(ents, world, tx, ty, w, h) {
  tx = wrapX(Math.floor(tx));
  ty = Math.floor(ty);
  // A tap on the ground means on top of it.
  let start = ty;
  while (start > ty - 3 && !passes(world, tx, start)) start--;
  if (!passes(world, tx, start)) return null;
  let best = null;
  for (const [dx, row] of reachable(world, tx, start, passes)) {
    // Wide ones may stand astride two columns.
    for (const fx of [0.5, 0, 1]) {
      const x = wrapX(tx + dx) + fx;
      const l = x - w / 2;
      const y = surfaceIn(world, l, l + w, row + 0.001, row + 1);
      // The column it stands on is the one under its middle, where it will settle.
      if (y == null || surfaceIn(world, x, x + 0.001, y - 0.001, y + 0.6) == null) continue;
      const under = Math.floor(y + 0.001);
      if (isFence(getTile(world, Math.floor(x), under)) || !bodyFits(world, x, y, w, h, closed)) continue;
      const cost = Math.abs(dx + fx - 0.5) + 0.6 * Math.abs(y - (ty + 1)) + 1.5 * crowd(ents, x, y);
      if (!best || cost < best.cost) best = { x: wrapX(x), y, cost };
    }
  }
  return best;
}

const water = (world, x, y) => getTile(world, x, y) === BLOCK.WATER;

/** A place in the water for a fish: `{x, y}`, or `{why}`. `down` looks that far below the tap. */
export function waterSpot(world, kind, tx, ty, down = 1) {
  tx = wrapX(Math.floor(tx));
  ty = Math.floor(ty);
  let start = ty;
  while (start < ty + down && !water(world, tx, start) && passes(world, tx, start)) start++;
  if (!water(world, tx, start)) return { why: 'Fish need water. Tap in a pond.' };
  let best = null;
  for (const [dx, y] of reachable(world, tx, start, water)) {
    const x = wrapX(tx + dx) + 0.5;
    const cost = Math.abs(dx) + Math.abs(y - start);
    if (fits(world, kind, x, y + 0.5) && (!best || cost < best.cost)) best = { x, y: y + 0.5, cost };
  }
  return best || { why: 'Fish need deeper water' };
}

/**
 * Hatch egg `id` at tile (tx, ty). `{ok, msg, x, y}`; the caller uses up the egg.
 */
export function hatch(ents, world, id, tx, ty, down) {
  const egg = SPAWN_EGGS[id];
  if (!egg) return { ok: false, msg: null };
  if (egg.family === 'mob') {
    if (hatchedMobs(ents) >= MOB_EGG_LIMIT) {
      return { ok: false, msg: MOB_EGG_LIMIT + ' mobs are about. That is plenty!' };
    }
  } else if (hatchedAnimals(ents) >= HATCH_LIMIT) {
    return { ok: false, msg: HATCH_LIMIT + ' hatched animals. That is plenty!' };
  }
  let spot;
  if (egg.family === 'fish') {
    spot = waterSpot(world, egg.kind, tx, ty, down);
    if (spot.why) return { ok: false, msg: spot.why };
    (ents.fish || (ents.fish = [])).push(makeFish(egg.kind, spot.x, spot.y));
  } else {
    const { w, h } = sizeOf(egg);
    spot = landSpot(ents, world, tx, ty, w, h);
    if (!spot) return { ok: false, msg: 'No room for a ' + egg.called.toLowerCase() + ' there' };
    let m;
    if (egg.family === 'animal') {
      m = makeAnimal(egg.kind, spot.x, spot.y);
      ents.animals.push(m);
    } else {
      m = makeMob(egg.kind, spot.x - 0.5, spot.y);
      m.x = spot.x;
      m.homeX = spot.x;
      (egg.family === 'mob' ? ents.hostiles : ents.critters).push(m);
    }
    m.egg = true;
  }
  return { ok: true, msg: egg.said, x: spot.x, y: spot.y };
}

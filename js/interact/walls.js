/** Putting up and taking down back walls. Pure; every path keeps the item total. */
import { BLOCK, BLOCK_META, isPlatform, isWalkThrough, oakOf } from '../content/blocks.js';
import { WALL_TYPES, wallKind } from '../content/walls.js';
import { SKY_LIMIT, MAGMA_Y, REACH } from '../core/constants.js';
import { getTile, getWall, setWall, isSolid, wrapDeltaX } from '../world/index.js';
import { addItem, countItem, consumePlaced } from '../inventory/inventory.js';

const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function supported(world, x, y) {
  return SIDES.some(([dx, dy]) => getWall(world, x + dx, y + dy)
    || isSolid(world, x + dx, y + dy) || isPlatform(getTile(world, x + dx, y + dy)));
}

/**
 * What tapping (tx, ty) with wall item `itemId` would do. Null means the tap is
 * not about walls (a solid block is there, or something that should be used).
 * @returns {null|{action:'place'|'take'|'swap'|'none'}}
 */
export function planWallTap(world, tx, ty, itemId) {
  const kind = wallKind(itemId);
  ty = Math.floor(ty);
  if (!kind || ty < SKY_LIMIT || ty >= MAGMA_Y) return null;
  tx = Math.floor(tx);
  const id = getTile(world, tx, ty);
  const meta = BLOCK_META[id];
  const behind = isWalkThrough(id) || isPlatform(id) || oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP
    || id === BLOCK.PILLAR
    || !!(meta && (meta.shape || meta.trap));
  if (meta && meta.solid && !behind) return null;
  const usable = !!(meta && meta.interact);
  const cur = getWall(world, tx, ty);
  if (cur) {
    if (usable) return null;
    if (cur !== kind) return { action: 'swap' };
    return id === BLOCK.AIR || id === BLOCK.WATER ? { action: 'take' } : null;
  }
  // Furniture already stands on something, so the wall behind it is supported.
  if (usable || supported(world, tx, ty)) return { action: 'place' };
  return { action: 'none' };
}

export function wallInReach(p, tx, ty) {
  return Math.hypot(wrapDeltaX(p.x, Math.floor(tx) + 0.5), (p.y - p.h * 0.5) - (Math.floor(ty) + 0.5)) <= (p.reach || REACH);
}

const copy = (arr) => arr.map(s => (s ? { ...s } : null));

/**
 * Do it. `free` is creative: nothing is used up and nothing handed back.
 * @returns {{ok:boolean, action?:string, why?:string}}
 */
export function applyWall(inv, world, tx, ty, itemId, free) {
  const plan = planWallTap(world, tx, ty, itemId);
  if (!plan) return { ok: false, why: 'Can’t build there' };
  if (plan.action === 'none') return { ok: false, why: 'Walls go next to a block or another wall' };
  const { action } = plan;
  if (!free) {
    // Work on a copy so a full bag leaves everything as it was.
    const trial = { ...inv, hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
    if (action !== 'take') {
      if (countItem(trial, itemId) < 1) return { ok: false, why: 'Need more walls' };
      consumePlaced(trial, itemId);
    }
    const old = action === 'place' ? null : WALL_TYPES[getWall(world, tx, ty)].item;
    if (old && addItem(trial, old, 1) !== 0) return { ok: false, why: 'Your bag is full' };
    inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
    inv.bag.splice(0, inv.bag.length, ...trial.bag);
  }
  setWall(world, tx, ty, action === 'take' ? 0 : wallKind(itemId));
  return { ok: true, action };
}

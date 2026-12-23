/**
 * Riding a donkey. While he rides, the player is the pair of them: player.x/y
 * are the donkey's feet, player.ride is the donkey, and one body box covers both.
 */
import { BLOCK, isPlatform, isFence, isGate, isWalkThrough } from '../content/blocks.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { bodySolid, blocksWay } from '../world/trees.js';
import { STEP, isShaped, shapeTop, surfaceIn } from '../world/shapes.js';

export const RIDE_W = 0.9;
/** Over two tiles, so a doorway stops them. */
export const RIDE_H = 2.1;
export const RIDE_SPEED = 1.6;

/** Fences stop a donkey; other furniture it walks past, as he does. */
export const stopsRider = (world, x, y) => bodySolid(world, x, y)
  && (!isWalkThrough(getTile(world, x, y)) || isFence(getTile(world, x, y)));

function clear(world, x, y, w, h, stop) {
  for (let ty = Math.floor(y - h + 0.01); ty <= Math.floor(y - 0.011); ty++) {
    for (let tx = Math.floor(x - w / 2 + 0.01); tx <= Math.floor(x + w / 2 - 0.01); tx++) {
      const id = getTile(world, wrapX(tx), ty);
      if (isShaped(id)) {
        const top = shapeTop(id, tx, ty, x - w / 2, x + w / 2);
        if (top != null && top < y - 0.02) return false;
      } else if (stop(world, wrapX(tx), ty)) return false;
    }
  }
  return true;
}
export const rideFits = (world, x, y) => clear(world, x, y, RIDE_W, RIDE_H, stopsRider);

/** Water two or more deep in this column, at or below the feet. */
export function deepWater(world, x, y) {
  const col = wrapX(Math.floor(x));
  const feet = Math.floor(y - 0.5);
  for (let r = feet; r < feet + 12; r++) {
    const t = getTile(world, col, r);
    if (t === BLOCK.WATER) {
      return getTile(world, col, r + 1) === BLOCK.WATER || getTile(world, col, r - 1) === BLOCK.WATER;
    }
    if (t === BLOCK.LAVA || bodySolid(world, col, r) || isPlatform(t)) return false;
  }
  return false;
}

const wetAt = (world, x, y) => {
  const t = getTile(world, wrapX(Math.floor(x)), Math.floor(y));
  return t === BLOCK.WATER || t === BLOCK.LAVA;
};

/** Dry ground right under the middle, fit to leave a donkey on. */
function firm(world, x, y) {
  const col = wrapX(Math.floor(x));
  const row = Math.round(y);
  return (blocksWay(world, col, row) || isPlatform(getTile(world, col, row))
    || isFence(getTile(world, col, row))) && !wetAt(world, x, row - 0.5);
}

/** Is there a step one tall ahead that the donkey can simply climb? */
export function rideStep(world, p, dir) {
  const ax = wrapX(Math.floor(p.x + dir * (RIDE_W / 2 + 0.2)));
  const row = Math.floor(p.y - 0.02);
  if (p.onShape || isShaped(getTile(world, ax, row))) {
    // Half blocks and slopes are walked; only a real wall is hopped.
    const edge = p.x + dir * (RIDE_W / 2 + 0.2);
    const top = surfaceIn(world, edge - 0.05, edge + 0.05, p.y - 1.05, p.y);
    return top != null && p.y - top > STEP && rideFits(world, p.x, top) && rideFits(world, p.x + dir * 0.5, top);
  }
  return blocksWay(world, ax, row) && !isFence(getTile(world, ax, row)) && !isGate(getTile(world, ax, row))
    && rideFits(world, p.x, row) && rideFits(world, p.x + dir * 0.5, row);
}

/** An opening he could walk through alone, but not on the donkey. */
export function tooSmall(world, p, dir) {
  const ax = wrapX(Math.floor(p.x + dir * (RIDE_W / 2 + 0.2)));
  const row = Math.floor(p.y - 0.02);
  return !blocksWay(world, ax, row) && !blocksWay(world, ax, row - 1) && stopsRider(world, ax, row - 2);
}

/** Get on. False when there is no room for the two of them there. */
export function mount(world, player, a) {
  const y = a.y - 0.01;
  const headRow = Math.floor(player.y - 1);
  for (const dx of [0, -0.25, 0.25, -0.55, 0.55]) {
    const x = wrapX(a.x + dx);
    if (!rideFits(world, x, y) || deepWater(world, x, y)) continue;
    // Never through a wall to reach the saddle.
    const gap = wrapDeltaX(player.x, x);
    let open = true;
    for (let t = 0; t <= Math.abs(gap); t += 0.5) {
      if (blocksWay(world, wrapX(Math.floor(player.x + Math.sign(gap) * t)), headRow)) open = false;
    }
    if (!open) continue;
    Object.assign(player, { x, y, vx: 0, vy: 0, fallDist: 0, fallVy: 0, flying: false, climbing: false, crouching: false });
    player.ride = a;
    a.ridden = true;
    a.follow = false;
    a.safe = { x, y: a.y };
    return true;
  }
  return false;
}

/** Leave the donkey somewhere it can stand, and him on his feet beside it. */
export function getOff(world, player) {
  const a = player.ride;
  if (!a) return false;
  player.ride = null;
  a.ridden = false;
  const feet = player.onShape ? player.y : Math.round(player.y);
  const here = player.onGround && (player.onShape || firm(world, player.x, player.y));
  const at = here ? { x: player.x, y: feet } : a.safe || { x: player.x, y: feet };
  a.x = at.x;
  a.y = at.y;
  a.homeX = at.x;
  a.state = 'idle';
  a.moving = false;
  a.timer = 3;
  // On a half block or slope he just stays where he is.
  if (!player.onGround || player.onShape || wetAt(world, player.x, player.y - 0.05)) return true;
  for (const side of [-player.facing, player.facing]) {
    for (const up of [0, 1, -1]) {
      const x = wrapX(player.x + side * 0.85);
      const y = Math.round(player.y) + up;
      const under = getTile(world, wrapX(Math.floor(x)), y);
      if (!clear(world, x, y, player.w, player.h, blocksWay)) continue;
      if (!blocksWay(world, wrapX(Math.floor(x)), y) && !isPlatform(under) && !isWalkThrough(under)) continue;
      if (wetAt(world, x, y - 0.05)) continue;
      player.x = x;
      player.y = y - 0.01;
      player.vx = 0;
      return true;
    }
  }
  return true;
}

/**
 * Once a frame while riding: the donkey goes where he goes. Returns a line to
 * say if he had to get off.
 */
export function rideTick(world, player, dt) {
  const a = player.ride;
  if (!rideFits(world, player.x, player.y)) {
    getOff(world, player);
    return 'The donkey does not fit';
  }
  if (wetAt(world, player.x, player.y - 0.5) && deepWater(world, player.x, player.y)) {
    player.onGround = false;
    getOff(world, player);
    return 'The water is too deep for the donkey';
  }
  const speed = Math.abs(player.vx);
  a.x = player.x;
  a.y = player.y + 0.01;
  a.homeX = a.x;
  a.facing = player.facing;
  a.moving = speed > 0.3;
  a.state = speed > 6 ? 'run' : a.moving ? 'walk' : 'idle';
  a.anim += dt * (a.moving ? 2 + speed * 1.6 : 2);
  a.loveT = Math.max(0, a.loveT - dt);
  a.hopT = 0;
  a.lift = player.lift;
  if (player.onGround && player.onShape) a.safe = { x: a.x, y: player.y };
  else if (player.onGround && firm(world, player.x, player.y)) a.safe = { x: a.x, y: Math.round(a.y) };
  return null;
}

/** Somewhere beside a portal with room for the two of them, or null. */
export function rideSpot(world, bx, by) {
  for (const up of [0, 1, -1, 2, -2]) {
    const row = by + up;
    for (const off of [1, 0.5, 1.5, -0.5, 2.5, -1.5, 3.5]) {
      const x = wrapX(bx + off);
      const y = row + 1 - 0.01;
      const under = getTile(world, wrapX(Math.floor(x)), row + 1);
      if (!blocksWay(world, wrapX(Math.floor(x)), row + 1) && !isPlatform(under)) continue;
      if (rideFits(world, x, y) && !wetAt(world, x, y - 0.05)) return { x, y };
    }
  }
  return null;
}

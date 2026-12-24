/**
 * Sitting on chairs. Pure.
 *
 * A seated player never moves from where he would stand: player.x/y are his
 * feet on the floor in the chair's tile, and `player.sit` (never saved) only
 * says to draw him sitting. So getting up, saving and reopening can never
 * leave him inside anything.
 */
import { BLOCK, isPlatform, oakOf } from '../content/blocks.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { bodySolid } from '../world/trees.js';
import { bodyFits, isShaped } from '../world/shapes.js';
import { getTurned } from './meta.js';

/** This near the chair he simply settles onto it; further, he walks first. */
export const SIT_NEAR = 0.8;
export const NO_SEAT_ROOM = 'No room to sit here';
export const NO_SEAT_FLOOR = 'That chair needs a floor under it';

export const isChair = (id) => oakOf(id) === BLOCK.CHAIR;
export const chairLeft = (world, x, y) => !!world.meta && getTurned(world.meta, wrapX(x), y);

/** Why nobody can sit on the chair at (x, y), or null when he can. */
export function seatProblem(world, player, x, y) {
  const below = getTile(world, x, y + 1);
  if (isShaped(below) || !(bodySolid(world, x, y + 1) || isPlatform(below))) return NO_SEAT_FLOOR;
  const above = getTile(world, x, y - 1);
  if (above === BLOCK.WATER || above === BLOCK.LAVA || !bodyFits(world, x + 0.5, y + 1, player.w, player.h)) {
    return NO_SEAT_ROOM;
  }
  return null;
}

/** He stands on the chair's floor, close enough to settle straight down. */
export const atChair = (player, x, y) => !!player.onGround
  && Math.abs(wrapDeltaX(player.x, x + 0.5)) <= SIT_NEAR && Math.abs(player.y - (y + 1)) < 0.12;

/** A flat, open walk from where he stands to the chair. */
export function clearWay(world, player, x, y) {
  if (Math.abs(player.y - (y + 1)) >= 0.12) return false;
  const gap = wrapDeltaX(player.x, x + 0.5);
  for (let t = 0; t < Math.abs(gap); t += 0.25) {
    const at = player.x + Math.sign(gap) * t;
    const under = getTile(world, Math.floor(at), y + 1);
    if (!bodyFits(world, at, y + 1, player.w, player.h)) return false;
    if (!bodySolid(world, Math.floor(at), y + 1) && !isPlatform(under)) return false;
  }
  return true;
}

/** The nearest chair beside him that he could sit on from here. */
export function chairBeside(world, player) {
  const row = Math.floor(player.y - 0.5);
  const col = Math.floor(player.x);
  let best = null;
  let near = 1.5;
  for (let dx = -2; dx <= 2; dx++) {
    const x = wrapX(col + dx);
    const far = Math.abs(wrapDeltaX(player.x, x + 0.5));
    if (far > near || !isChair(getTile(world, x, row)) || seatProblem(world, player, x, row)) continue;
    near = far;
    best = { x, y: row };
  }
  return best;
}

/** Sit him on the chair at (x, y). `dx` is where he is drawn settling from. */
export function sitDown(world, player, x, y) {
  x = wrapX(x);
  const left = chairLeft(world, x, y);
  const dx = wrapDeltaX(x + 0.5, player.x);
  player.x = x + 0.5;
  player.vx = 0;
  player.facing = left ? -1 : 1;
  player.sit = { x, y, left, dx, t: 0, hp: player.hp, invuln: player.invuln || 0 };
}

export function standUp(player) {
  player.sit = null;
}

/** Something has happened to him or his chair, so he cannot stay sitting. */
export function mustRise(world, player) {
  const s = player.sit;
  const hurt = (player.invuln || 0) > s.invuln + 0.01 || player.hp < s.hp - 0.5 || player.burning > 0;
  s.hp = player.hp;
  s.invuln = player.invuln || 0;
  return hurt
    || !isChair(getTile(world, s.x, s.y)) || chairLeft(world, s.x, s.y) !== s.left
    || !!seatProblem(world, player, s.x, s.y)
    // Fallen, carried off, or gone somewhere else.
    || !player.onGround || Math.abs(wrapDeltaX(player.x, s.x + 0.5)) > 0.05 || Math.abs(player.y - (s.y + 1)) > 0.12
    || !!(player.ride || player.inBoat || player.flying || player.swimming || player.grapple)
    || !!player.mining || player.attackT > 0;
}

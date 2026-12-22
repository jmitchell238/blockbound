/** Grappling Hook: what can be hooked, where he ends up, and the pull. Pure. */
import { BLOCK, isPlatform } from '../content/blocks.js';
import { blocksWay } from '../world/trees.js';
import { isShaped, shapeTop } from '../world/shapes.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { WORLD_H, SKY_LIMIT } from '../core/constants.js';

export const HOOK_RANGE = 9.5;              // tiles, chest to block
const PULL_SPEED = 16;                      // tiles a second
const STEP = 0.1;

export const chestY = (p) => p.y - p.h * 0.55;

const bad = (world, x, y) => blocksWay(world, x, y) || getTile(world, x, y) === BLOCK.LAVA;

/** Room for his whole body with his feet at (x, y). x may run past the world seam. */
export function boxClear(world, p, x, y) {
  if (y - p.h < SKY_LIMIT || y > WORLD_H - 1.2) return false;
  for (let ty = Math.floor(y - p.h + 0.002); ty <= Math.floor(y - 0.002); ty++) {
    for (let tx = Math.floor(x - p.w / 2 + 0.002); tx <= Math.floor(x + p.w / 2 - 0.002); tx++) {
      const id = getTile(world, tx, ty);
      if (isShaped(id)) {
        const top = shapeTop(id, tx, ty, x - p.w / 2, x + p.w / 2);
        if (top != null && top < y - 0.002) return false;
      } else if (bad(world, tx, ty)) return false;
    }
  }
  return true;
}

function sweepClear(world, p, path) {
  let ax = p.x;
  let ay = p.y;
  for (const [bx, by] of path) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP));
    for (let i = 1; i <= n; i++) {
      if (!boxClear(world, p, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    }
    ax = bx;
    ay = by;
  }
  return true;
}

/** Where the rope from his chest meets block (tx, ty), with nothing before it. */
function ropeTo(world, p, left, ty) {
  const x0 = p.x;
  const y0 = chestY(p);
  let magma = false;
  for (const [u, v] of [[0.5, 0.5], [0.05, 0.5], [0.95, 0.5], [0.5, 0.95], [0.5, 0.05], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) {
    const x1 = left + u;
    const y1 = ty + v;
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.05) || 1;
    for (let i = 1; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      const y = y0 + (y1 - y0) * i / n;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      if (cx === left && cy === ty) return { x, y };
      if (bad(world, cx, cy)) {
        magma = magma || getTile(world, cx, cy) === BLOCK.LAVA;
        break;
      }
    }
  }
  return { magma };
}

/**
 * Can he hook block (tx, ty) from here? `{ ok, path, hx, hy, tx, ty }`, or
 * `{ ok: false, why }` in words for a child.
 */
export function planGrapple(world, p, tx, ty) {
  const no = (why) => ({ ok: false, why });
  if (p.ride) return no('Get off the donkey first');
  if (p.inBoat) return no('Get out of the boat first');
  if (p.flying) return no('Stop flying first');
  if (!blocksWay(world, tx, ty)) return no('The hook needs a solid block');
  const mid = p.x + wrapDeltaX(p.x, wrapX(tx) + 0.5);
  if (Math.hypot(mid - p.x, ty + 0.5 - chestY(p)) > HOOK_RANGE) return no('Too far for the hook');
  const left = Math.floor(mid);
  const rope = ropeTo(world, p, left, ty);
  if (rope.x == null) return no(rope.magma ? 'Magma is in the way' : 'Something is in the way');

  const side = Math.sign(p.x - mid) || -p.facing || 1;
  const beside = (d) => mid + d * (0.5 + p.w / 2 + 0.01);
  const under = [mid, ty + 1 + p.h + 0.01];
  // On top first (up a cliff), then his side of it, under it, the far side.
  const spots = [
    [mid, ty - 0.001],
    // Beside it he hangs a little low, so the rope shows; higher if there is no room.
    [beside(side), ty + 2.1],
    [beside(side), ty + 0.999],
    under,
    [beside(-side), ty + 2.1],
    [beside(-side), ty + 0.999],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [sx, sy] = spots[i];
    if (!boxClear(world, p, sx, sy)) continue;
    const routes = [
      [[sx, sy]],
      [[p.x, sy], [sx, sy]],
      [[sx, p.y], [sx, sy]],
    ];
    if (i === 0) routes.push([[beside(side), p.y], [beside(side), sy], [sx, sy]], [[beside(side), sy], [sx, sy]]);
    const path = routes.find(r => sweepClear(world, p, r));
    if (!path) continue;
    if (Math.hypot(sx - p.x, sy - p.y) < 0.4) return no('You are already there');
    // Hanging beside it, the claws bite the top corner, or the rope would hide in his hands.
    const flank = Math.abs(sx - mid) > 0.5;
    const hx = flank ? mid + Math.sign(sx - mid) * 0.5 : rope.x;
    return { ok: true, path, hx: wrapX(Math.floor(hx)) + (hx - Math.floor(hx)), hy: flank ? ty + 0.05 : rope.y, tx: wrapX(tx), ty };
  }
  return no('No room to get there');
}

/** The block the big button and F would hook: in front and above. Null when none. */
export function hookTarget(world, p, up) {
  if (p.ride || p.inBoat || p.flying) return null;
  const y0 = chestY(p);
  const face = p.facing < 0 ? -1 : 1;
  for (const deg of up ? [90, 75, 60, 45, 30] : [45, 60, 30, 75, 90]) {
    const dx = Math.cos(deg * Math.PI / 180) * face;
    const dy = -Math.sin(deg * Math.PI / 180);
    for (let d = 0.5; d <= HOOK_RANGE; d += 0.25) {
      const tx = Math.floor(p.x + dx * d);
      const ty = Math.floor(y0 + dy * d);
      if (!blocksWay(world, tx, ty)) continue;
      // Above him, and far enough to be worth a button.
      if (ty < Math.floor(y0) && d >= 2) {
        const plan = planGrapple(world, p, tx, ty);
        if (plan.ok) return plan;
      }
      break;
    }
  }
  return null;
}

/** Throw the hook with a plan from planGrapple. */
export function startGrapple(p, plan) {
  p.grapple = { path: plan.path.map(a => a.slice()), hx: plan.hx, hy: plan.hy, tx: plan.tx, ty: plan.ty, hung: false, armed: false };
  p.mining = null;
  p.vx = 0;
  p.vy = 0;
  const dx = wrapDeltaX(p.x, plan.hx);
  if (Math.abs(dx) > 0.1) p.facing = dx > 0 ? 1 : -1;
}

/** Standing on something: nothing to hang from. */
function supported(world, p) {
  const ty = Math.floor(p.y + 0.02);
  for (let tx = Math.floor(p.x - p.w / 2 + 0.002); tx <= Math.floor(p.x + p.w / 2 - 0.002); tx++) {
    if (blocksWay(world, tx, ty) || isPlatform(getTile(world, tx, ty))) return true;
  }
  return false;
}

/**
 * One frame on the rope. 'held' while it has him, 'jump' when he jumped off it,
 * null when it let go. A key already down when he threw it does not count.
 */
export function stepGrapple(world, p, input, dt) {
  const g = p.grapple;
  const let_go = (how) => { p.grapple = null; return how; };
  if (p.ride || p.inBoat || p.flying || p.hp <= 0 || !blocksWay(world, g.tx, g.ty)) return let_go(null);
  const jump = !!(input.jumpByHand ?? input.jump);
  const down = !!input.down || input.stickY > 0.55;
  const move = !!(input.left || input.right) || Math.abs(input.stickX || 0) > 0.3;
  if (!g.armed) g.armed = !jump && !down && !move;
  else if (jump) return let_go('jump');
  else if (down || move) return let_go(null);

  // The path runs in unwrapped x from where he started, so follow it the short way.
  let left = PULL_SPEED * dt;
  while (g.path.length && left > 0) {
    const [tx, ty] = g.path[0];
    const dx = wrapDeltaX(p.x, tx);
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const s = Math.min(left, d, 0.2);
    const nx = d ? p.x + dx * s / d : p.x;
    const ny = d ? p.y + dy * s / d : p.y;
    if (!boxClear(world, p, nx, ny)) return let_go(null);   // a door shut, sand fell
    p.x = wrapX(nx);
    p.y = ny;
    left -= s;
    if (d - s < 1e-6) g.path.shift();
  }
  if (!g.path.length) {
    if (supported(world, p)) return let_go(null);
    g.hung = true;
  }
  return 'held';
}

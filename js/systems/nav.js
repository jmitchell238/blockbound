/**
 * Kids-mode command queue (Blockheads-style):
 *  - Tap empty space  → walk there
 *  - Tap a solid block → stage dig (character walks over and mines it)
 *  - Tap with a block selected → stage place (walks in range and builds)
 *  - Tap same staged tile again → cancel that order
 *
 * Queue is FIFO; character auto-walks, auto-jumps, then acts when in range.
 */
import { isClimbable, wrapDeltaX, wrapX, getTile, isFixed, isDoorTileOpen } from '../world/index.js';
import { blocksWay, bodySolid } from '../world/trees.js';
import { STEP, shapedNear, surfaceIn, bodyFits } from '../world/shapes.js';
import { BLOCK, BLOCK_META, isGate, isTrapDoor, oakOf } from '../content/blocks.js';
import { REACH } from '../core/constants.js';

/** Clear when this close to a pure go-target (tiles). */
const ARRIVE_GO = 0.5;
/** Close enough to start mining / placing. */
const ARRIVE_ACT = Math.min(REACH - 0.35, 3.4);
/** Clear stuck orders after this long (seconds). */
const STUCK_SEC = 3.2;
/** Clear orders that are moving but getting no nearer after this long. */
const NO_PROGRESS_SEC = 6;
/** Max staged orders so a 4-year-old can't infinite-queue. */
const MAX_QUEUE = 24;

/**
 * @typedef {'go'|'mine'|'place'|'use'} KidsActionKind
 * @typedef {{ kind: KidsActionKind, tx: number, ty: number, x: number, y: number, blockId?: number|string, id?: string }} KidsAction
 */

export function ensureKidsQueue(input) {
  if (!input.kidsQueue) input.kidsQueue = [];
  return input.kidsQueue;
}

export function clearKidsQueue(input) {
  input.kidsQueue = [];
  input.moveTarget = null;
  input._navStuckT = 0;
  input._navLastX = null;
  input._navLastY = null;
  input.mineTx = null;
  input.mineTy = null;
}

export function clearMoveTarget(input) {
  // Legacy helper — clears walk intent but keeps staged dig/build
  input.moveTarget = null;
  input._navStuckT = 0;
  // Drop only pure "go" orders at the front
  const q = ensureKidsQueue(input);
  while (q.length && q[0].kind === 'go') q.shift();
}

function actionKey(kind, tx, ty) {
  return kind + ':' + wrapX(tx) + ',' + (ty | 0);
}

function makeAction(kind, tx, ty, extra) {
  tx = wrapX(Math.floor(tx));
  ty = Math.floor(ty);
  return Object.assign({
    kind,
    tx,
    ty,
    x: tx + 0.5,
    y: ty + 0.5,
    id: actionKey(kind, tx, ty),
  }, extra || {});
}

/** Find index of same kind+tile (for toggle cancel). */
function findQueued(q, kind, tx, ty) {
  const id = actionKey(kind, tx, ty);
  for (let i = 0; i < q.length; i++) {
    if (q[i].id === id) return i;
  }
  // Also match any action on that tile
  tx = wrapX(Math.floor(tx));
  ty = Math.floor(ty);
  for (let i = 0; i < q.length; i++) {
    if (q[i].tx === tx && q[i].ty === ty) return i;
  }
  return -1;
}

/**
 * Stage or toggle a walk-to order.
 * @returns {'set'|'cancel'|'full'}
 */
export function setMoveTarget(input, tx, ty) {
  const q = ensureKidsQueue(input);
  const act = makeAction('go', tx, ty);
  // Tap same go cell again → cancel only that go (or clear go orders)
  const idx = findQueued(q, 'go', tx, ty);
  if (idx >= 0) {
    q.splice(idx, 1);
    syncMoveTargetFromQueue(input);
    return 'cancel';
  }
  // Replace existing pure-go orders (one walk destination at a time)
  for (let i = q.length - 1; i >= 0; i--) {
    if (q[i].kind === 'go') q.splice(i, 1);
  }
  if (q.length >= MAX_QUEUE) return 'full';
  // Walk is highest priority when freshly tapped — put at front
  q.unshift(act);
  input._navStuckT = 0;
  input._navLastX = null;
  input._navLastY = null;
  // New walk order — allow soft camera follow again
  input.camUserPanned = false;
  input.panFreelookT = 0;
  syncMoveTargetFromQueue(input);
  return 'set';
}

/**
 * Stage dig on a solid tile (toggle off if already staged).
 * @returns {'set'|'cancel'|'invalid'|'full'}
 */
export function queueMine(input, world, tx, ty) {
  tx = Math.floor(tx);
  ty = Math.floor(ty);
  const id = getTile(world, tx, ty);
  const meta = BLOCK_META[id];
  if (!meta || meta.mine <= 0 || id === BLOCK.AIR || meta.mine >= 50) {
    // Not mineable — treat as walk-to
    return setMoveTarget(input, tx, ty);
  }
  const q = ensureKidsQueue(input);
  const idx = findQueued(q, 'mine', tx, ty);
  if (idx >= 0) {
    q.splice(idx, 1);
    syncMoveTargetFromQueue(input);
    return 'cancel';
  }
  if (q.length >= MAX_QUEUE) return 'full';
  q.push(makeAction('mine', tx, ty));
  input._navStuckT = 0;
  input.camUserPanned = false;
  input.panFreelookT = 0;
  syncMoveTargetFromQueue(input);
  return 'set';
}

/**
 * Stage place at tile with a specific block id (toggle cancel).
 * @returns {'set'|'cancel'|'full'}
 */
export function queuePlace(input, tx, ty, blockId, left) {
  const q = ensureKidsQueue(input);
  const idx = findQueued(q, 'place', tx, ty);
  if (idx >= 0) {
    q.splice(idx, 1);
    syncMoveTargetFromQueue(input);
    return 'cancel';
  }
  if (q.length >= MAX_QUEUE) return 'full';
  q.push(makeAction('place', tx, ty, { blockId, left }));
  input._navStuckT = 0;
  input.camUserPanned = false;
  input.panFreelookT = 0;
  syncMoveTargetFromQueue(input);
  return 'set';
}

/**
 * Stage interact (door/chest) — walk up and use.
 */
export function queueUse(input, tx, ty) {
  const q = ensureKidsQueue(input);
  const idx = findQueued(q, 'use', tx, ty);
  if (idx >= 0) {
    q.splice(idx, 1);
    syncMoveTargetFromQueue(input);
    return 'cancel';
  }
  if (q.length >= MAX_QUEUE) return 'full';
  q.push(makeAction('use', tx, ty));
  input._navStuckT = 0;
  input.camUserPanned = false;
  input.panFreelookT = 0;
  syncMoveTargetFromQueue(input);
  return 'set';
}

function syncMoveTargetFromQueue(input) {
  const q = ensureKidsQueue(input);
  if (!q.length) {
    input.moveTarget = null;
    return;
  }
  const a = q[0];
  input.moveTarget = { x: a.x, y: a.y, kind: a.kind };
}

/**
 * Approach stand position for mine/place: stand beside the tile, not inside it.
 */
function approachPoint(player, action) {
  if (action.kind === 'go') {
    return { x: action.x, y: action.y };
  }
  // Prefer standing on the side closer to the player
  const dx = wrapDeltaX(player.x, action.x);
  const side = dx >= 0 ? -0.85 : 0.85; // stand left if target is to the right
  return {
    x: action.x + side,
    y: action.y + 0.5,
  };
}

function distToAction(player, action) {
  return Math.hypot(
    wrapDeltaX(player.x, action.x),
    (player.y - player.h * 0.45) - action.y
  );
}

function inActRange(player, action) {
  return distToAction(player, action) <= ARRIVE_ACT;
}

/**
 * Per-frame: steer + set mineTx when digging, return events for place/use completion.
 * @returns {{ placed?: {tx,ty,blockId}, used?: {tx,ty}, minedDone?: boolean, toast?: string }}
 */
export function applyKidsNav(player, world, input, dt) {
  const q = ensureKidsQueue(input);
  const out = {};

  // Manual control cancels the whole queue
  if (input.left || input.right || input.up || input.down
      || Math.abs(input.stickX) > 0.25 || Math.abs(input.stickY) > 0.25) {
    if (q.length) clearKidsQueue(input);
    return out;
  }

  // Drop invalid front actions
  while (q.length) {
    const a = q[0];
    if (a.kind === 'mine') {
      const id = getTile(world, a.tx, a.ty);
      const meta = BLOCK_META[id];
      if (!meta || meta.mine <= 0 || id === BLOCK.AIR || meta.mine >= 50 || isFixed(world, a.tx, a.ty)) {
        q.shift();
        continue;
      }
    }
    if (a.kind === 'place') {
      // Still valid if air/water or attachable solid face — tryPlace decides later
      if (a.blockId == null) {
        q.shift();
        continue;
      }
    }
    break;
  }

  if (!q.length) {
    input.moveTarget = null;
    // Don't clear player-held mine unless we own it
    if (input._kidsMining) {
      input.mineTx = null;
      input.mineTy = null;
      input._kidsMining = false;
    }
    return out;
  }

  const action = q[0];
  const approach = approachPoint(player, action);
  input.moveTarget = { x: approach.x, y: approach.y, kind: action.kind };

  // Stuck detection. Standing still to dig the job's own block is not stuck.
  const digging = action.kind === 'mine' && player.mining
    && player.mining.tx === wrapX(action.tx) && player.mining.ty === action.ty;
  if (digging) input._navStuckT = 0;
  else if (input._navLastX != null) {
    const moved = Math.hypot(wrapDeltaX(input._navLastX, player.x), player.y - input._navLastY);
    if (moved < 0.035) input._navStuckT = (input._navStuckT || 0) + dt;
    else input._navStuckT = 0;
  }
  input._navLastX = player.x;
  input._navLastY = player.y;
  // Bouncing or pacing counts as moving, so also ask whether it is helping.
  const left = distToAction(player, action);
  if (input._navFor !== action.id || left < input._navBest - 0.1 || (action.kind !== 'go' && inActRange(player, action))) {
    input._navFor = action.id;
    input._navBest = left;
    input._navIdleT = 0;
  } else {
    input._navIdleT += dt;
  }
  if ((input._navStuckT || 0) > STUCK_SEC || input._navIdleT > NO_PROGRESS_SEC) {
    q.shift();
    input._navStuckT = 0;
    input._navFor = null;
    out.toast = 'Couldn’t reach — try another spot';
    syncMoveTargetFromQueue(input);
    if (input._kidsMining) {
      input.mineTx = null;
      input.mineTy = null;
      input._kidsMining = false;
    }
    return out;
  }

  const dx = wrapDeltaX(player.x, approach.x);
  // A walk is never taken across an open trap door, only down into one.
  if (!player.flying && !inActRange(player, action) && openHatchAhead(world, player, dx, approach)) {
    q.shift();
    input._navStuckT = 0;
    syncMoveTargetFromQueue(input);
    out.toast = 'The trap door is open';
    return out;
  }
  const bodyY = player.y - player.h * 0.45;
  const dy = approach.y - bodyY;
  const distApproach = Math.hypot(dx, dy);
  const closeEnough = action.kind === 'go'
    ? distApproach < ARRIVE_GO
    : inActRange(player, action);

  // Steer when not yet in range
  if (!closeEnough) {
    if (input._kidsMining) {
      input.mineTx = null;
      input.mineTy = null;
      input._kidsMining = false;
    }
    if (Math.abs(dx) > 0.18) {
      if (dx > 0) input.right = true;
      else input.left = true;
    }
    // Vertical steering only when the player has actually chosen to fly (✈).
    // Auto-engaging flight here turned every tap-to-walk into a half-flight
    // that drifted off and stalled, and it never switched back off.
    // Only per-frame intent here. _touchFlyUp/_touchFlyDown are held-pad flags
    // cleared on pointer release, so setting them from nav latches them on
    // forever and the character rises until it hits the sky.
    if (player.flying) {
      if (dy < -0.25) {
        input.up = true;
        input.jump = true;
      } else if (dy > 0.25) {
        input.down = true;
      }
    } else {
      steerClimbAndJump(player, world, input, dx, dy, approach);
    }
    return out;
  }

  // —— In range: perform action ——
  if (action.kind === 'go') {
    q.shift();
    input._navStuckT = 0;
    syncMoveTargetFromQueue(input);
    return out;
  }

  if (action.kind === 'mine') {
    // Keep mining until tile is gone (updatePlayer does the dig)
    input.mineTx = action.tx;
    input.mineTy = action.ty;
    input._kidsMining = true;
    // Face the block
    const aimDx = wrapDeltaX(player.x, action.x);
    if (Math.abs(aimDx) > 0.1) player.facing = aimDx > 0 ? 1 : -1;
    // Stop horizontal drift while digging
    input.left = false;
    input.right = false;
    // If already air, complete
    const id = getTile(world, action.tx, action.ty);
    if (id === BLOCK.AIR || id === BLOCK.WATER) {
      q.shift();
      input.mineTx = null;
      input.mineTy = null;
      input._kidsMining = false;
      input._navStuckT = 0;
      syncMoveTargetFromQueue(input);
      out.minedDone = true;
    }
    return out;
  }

  if (action.kind === 'place') {
    out.placed = { tx: action.tx, ty: action.ty, blockId: action.blockId, left: action.left };
    q.shift();
    input._navStuckT = 0;
    syncMoveTargetFromQueue(input);
    return out;
  }

  if (action.kind === 'use') {
    out.used = { tx: action.tx, ty: action.ty };
    q.shift();
    input._navStuckT = 0;
    syncMoveTargetFromQueue(input);
    return out;
  }

  return out;
}

function openHatchAhead(world, player, dx, approach) {
  if (Math.abs(dx) <= 0.18) return false;
  const ax = Math.floor(player.x + Math.sign(dx) * 0.55);
  const row = Math.floor(player.y + 0.05);
  if (!isTrapDoor(getTile(world, ax, row)) || !isDoorTileOpen(world, ax, row)) return false;
  return !(wrapX(Math.floor(approach.x)) === wrapX(ax) && approach.y > row);
}

function steerClimbAndJump(player, world, input, dx, dy, approach) {
  const onLadder = isClimbable(world, Math.floor(player.x), Math.floor(player.y - 0.5))
    || isClimbable(world, Math.floor(player.x), Math.floor(player.y - 1.1));

  if (onLadder && Math.abs(dy) > 0.25) {
    if (dy < -0.15) input.up = true;
    else if (dy > 0.15) input.down = true;
  }
  // Stepping off beside a floor. Being roughly level with the target is not
  // enough: feet even slightly below the floor's edge are walled off by it, and
  // letting go there drops him, so he bobbed under the edge forever. Climb
  // until his feet clear it.
  if (onLadder && !input.down && Math.abs(dx) > 0.18) {
    const side = Math.floor(player.x) + Math.sign(dx);
    const row = Math.floor(player.y + 0.08);
    if (blocksWay(world, side, row) && !blocksWay(world, side, row - 1) && !blocksWay(world, side, row - 2)) {
      input.up = true;
    }
  }

  const dir = Math.abs(dx) > 0.12 ? Math.sign(dx) : (player.facing || 1);
  const ax = Math.floor(player.x + dir * 0.55);
  const footY = Math.floor(player.y - 0.02);
  const midY = Math.floor(player.y - player.h * 0.5);

  const wallAtFeet = blocksWay(world, ax, footY - 1) || blocksWay(world, ax, midY);
  const headClear = !blocksWay(world, ax, footY - 2) && !blocksWay(world, ax, footY - 3);
  const stepUp = wallAtFeet && headClear;
  const wantHigher = dy < -0.9 && Math.abs(dx) < 2.2;
  const gapAhead = !blocksWay(world, ax, footY) && !blocksWay(world, ax, footY + 1)
    && blocksWay(world, ax + dir, footY);

  let hop = stepUp || wantHigher || gapAhead;
  if (player.onShape || shapedNear(world, ax - 1, ax + 1, footY - 1, footY + 1)) {
    // Half blocks and slopes are walked: only a real wall or gap is jumped.
    // Can he simply walk a little further? Only if not is there anything to jump.
    const nx = player.x + dir * 0.2;
    const l = nx - player.w / 2;
    const step = surfaceIn(world, l, l + player.w, player.y - STEP, player.y);
    const open = bodyFits(world, nx, step ?? player.y, player.w, player.h);
    const floor = surfaceIn(world, l, l + player.w, player.y - STEP, player.y + 1.1);
    hop = !open || (floor == null && gapAhead) || (wantHigher && !player.onShape);
  }

  // A shut gate is opened, as a door is, not hopped; unless he was sent up high.
  if (!wantHigher && isGate(getTile(world, ax, footY)) && blocksWay(world, ax, footY)) hop = false;

  if (player.onGround && hop) {
    input.jump = true;
  }

  // Swimming up is the same stroke as a jump, but a floating player is never
  // onGround — so tap-to-move could paddle left and right in a pool and never
  // rise, which makes any water deeper than one block a trap.
  if (player.swimming && dy < -0.25) {
    input.jump = true;
    input.up = true;
  }

  // Same again for a boat, which floats just below the top of the bank: hop
  // over a bank up to one block above the water, or he parks against it.
  if (player.inBoat && Math.abs(dx) > 0.18) {
    const row = Math.floor(player.y + 0.1);
    const lip = bodySolid(world, ax, row - 1) ? 1 : 0;
    if ((lip || bodySolid(world, ax, row)) && !bodySolid(world, ax, row - lip - 1) && !bodySolid(world, ax, row - lip - 2)) {
      input.jump = true;
    }
  }

  if (wantHigher && !onLadder) {
    for (let dyL = -2; dyL <= 1; dyL++) {
      for (let dxL = -1; dxL <= 1; dxL++) {
        const lx = Math.floor(player.x) + dxL;
        const ly = Math.floor(player.y) + dyL;
        if (oakOf(getTile(world, lx, ly)) === BLOCK.LADDER || isClimbable(world, lx, ly)) {
          const ldx = wrapDeltaX(player.x, lx + 0.5);
          if (Math.abs(ldx) > 0.15) {
            input.left = ldx < 0;
            input.right = ldx > 0;
          }
          if (dyL < 0) input.up = true;
          return;
        }
      }
    }
  }
}

/** Snapshot for renderer: list of staged markers. */
export function kidsQueueMarkers(input) {
  return ensureKidsQueue(input).slice();
}

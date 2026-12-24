import { BLOCK, BLOCK_META, oakOf, isBedFoot, isTrapDoor } from '../content/blocks.js';
import { FOOD, isFood } from '../content/tools.js';
import {
  selectedSlot, removeItem, addItem, swapItem,
} from '../inventory/inventory.js';
import { getTile, setTile, isSolid, wrapX, wrapDeltaX, bedPair } from '../world/index.js';
import { isDoorOpen } from './meta.js';
import { HEART_HP } from './hearts.js';
import { boatSpot } from './boat.js';

export function isSolidWorld(world, meta, x, y) {
  const t = getTile(world, x, y);
  // Either half of an open door is walk-through; the bottom half holds the state.
  if (oakOf(t) === BLOCK.DOOR && meta && isDoorOpen(meta, x, y)) return false;
  if (oakOf(t) === BLOCK.DOOR_TOP && meta && isDoorOpen(meta, x, y + 1)) return false;
  return isSolid(world, x, y);
}

export function nearBlock(world, px, py, blockId, r) {
  r = r || 2;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (getTile(world, x0 + dx, y0 + dy) === blockId) {
        return { x: wrapX(x0 + dx), y: y0 + dy };
      }
    }
  }
  return null;
}

export function nearInteract(world, meta, px, py) {
  const r = 2;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py - 0.3);
  let best = null;
  let bestD = 99;
  // One row more upward, for a trap door overhead.
  for (let dy = -r - 1; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const tx = x0 + dx;
      const ty = y0 + dy;
      const t = getTile(world, tx, ty);
      const m = BLOCK_META[t];
      // A foot with no head is nothing to sleep in.
      if (!m || !m.interact || (dy < -r && !isTrapDoor(t)) || (isBedFoot(t) && !bedPair(world, tx, ty))) continue;
      const d = Math.hypot(wrapDeltaX(px, tx + 0.5), (py - 0.8) - (ty + 0.5));
      if (d < bestD && d <= (isTrapDoor(t) ? 3 : 2.6)) {
        bestD = d;
        // Reaching for either half of a door works the handle. State lives on
        // the bottom half, so always report that cell.
        const isTop = oakOf(t) === BLOCK.DOOR_TOP;
        // Either half of a wide bed is that one bed, known by its head.
        const bed = isBedFoot(t) ? bedPair(world, tx, ty) : null;
        best = { x: bed ? bed.x : wrapX(tx), y: isTop ? ty + 1 : ty, id: bed ? bed.id : t, kind: m.interact };
      }
    }
  }
  return best;
}

export function tryEat(inv, player) {
  const s = selectedSlot(inv);
  if (!s || !isFood(s.id)) return null;
  return eat(inv, player, s.id);
}

/** Eat the most filling food carried, wherever it is. Null when there is none. */
export function tryEatBest(inv, player) {
  let best = null;
  for (const s of inv.hotbar.concat(inv.bag)) {
    if (s && isFood(s.id) && (!best || FOOD[s.id].hunger > FOOD[best].hunger)) best = s.id;
  }
  return best && eat(inv, player, best);
}

function eat(inv, player, id) {
  const food = FOOD[id];
  if (player.hunger >= player.maxHunger - 0.5 && player.hp >= player.maxHp) {
    return { ok: false, reason: 'Already full' };
  }
  if (food.leaves) {
    if (!swapItem(inv, id, food.leaves)) return { ok: false, reason: BAG_FULL };
  } else removeItem(inv, id, 1);
  player.hunger = Math.min(player.maxHunger, player.hunger + food.hunger);
  player.hp = Math.min(player.maxHp, player.hp + (food.heal || 0));
  player.energy = Math.min(player.maxEnergy, player.energy + food.hunger * 0.35);
  return { ok: true, food };
}

/** Food given back by a night's sleep. Gold fills the whole bar. */
const SLEEP_FOOD = { [BLOCK.BED]: 15, [BLOCK.SOFT_BED]: 40, [BLOCK.GOLD_BED]: Infinity };
const SLEEP_EXTRA = { [BLOCK.SOFT_BED]: 'extra food', [BLOCK.GOLD_BED]: 'full food and energy' };

export function trySleep(player, world, timeOfDay, bedPos, bed = BLOCK.BED) {
  const bedId = oakOf(bed);
  const day = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  // A Gold Bed lets him turn in early: from dusk, so there is less waiting for night.
  const early = bedId === BLOCK.GOLD_BED && timeOfDay > 0.5 && day <= 0.7;
  if (day > 0.45 && !early) return { ok: false, reason: 'You can only sleep at night' };
  const hearts = Math.ceil((player.maxHp - Math.max(0, player.hp)) / HEART_HP);
  player.hp = player.maxHp;
  player.energy = player.maxEnergy;
  player.hunger = Math.min(player.maxHunger, player.hunger + SLEEP_FOOD[bedId]);
  if (bedPos) {
    player.spawnX = bedPos.x;
    player.spawnY = bedPos.y;
  }
  const got = [];
  if (hearts > 0) got.push('+' + hearts + (hearts === 1 ? ' heart' : ' hearts'));
  if (SLEEP_EXTRA[bedId]) got.push(SLEEP_EXTRA[bedId]);
  const msg = 'Slept well.' + (got.length ? ' ' + got.join(', ') : '');
  return { ok: true, timeOfDay: 0.28, setSpawn: !!bedPos, msg };
}

/**
 * Once in a new world, as the first evening comes on. Returns the words to show,
 * or null. The flag goes either way, so it never comes back.
 */
export function duskReminder(meta, timeOfDay, creative, hasBed) {
  if (!meta.duskHint || timeOfDay < 0.68) return null;
  delete meta.duskHint;
  if (creative) return null;
  return hasBed ? 'It is getting dark. Time to find your Bed.'
    : 'It is getting dark. Make a Bed or build a house.';
}

const BAG_FULL = 'Your bag is full!';

export function tryBucket(inv, world, player, tx, ty) {
  const slot = selectedSlot(inv);
  if (!slot) return null;
  if (slot.id === 'bucket') {
    if (getTile(world, tx, ty) === BLOCK.WATER) {
      // Trade first: the water must not vanish if the bucket has nowhere to go.
      if (!swapItem(inv, 'bucket', 'bucket_water')) return { ok: false, reason: BAG_FULL };
      setTile(world, tx, ty, BLOCK.AIR);
      return { ok: true, msg: 'Filled bucket' };
    }
    return { ok: false, reason: 'Aim at water' };
  }
  if (slot.id === 'bucket_water') {
    if (getTile(world, tx, ty) === BLOCK.AIR || getTile(world, tx, ty) === BLOCK.WATER) {
      if (!swapItem(inv, 'bucket_water', 'bucket')) return { ok: false, reason: BAG_FULL };
      setTile(world, tx, ty, BLOCK.WATER);
      return { ok: true, msg: 'Placed water' };
    }
    return { ok: false, reason: 'Need empty space' };
  }
  return null;
}

/** Aboard from wherever boatSpot allows. `from` is where he was, for drawing the hop. */
export function tryMountBoat(inv, player, world, want) {
  const slot = selectedSlot(inv);
  if (!slot || slot.id !== 'boat') return null;
  const spot = boatSpot(world, player, want);
  if (!spot.ok) return { ok: false, reason: spot.why };
  const from = { x: player.x, y: player.y };
  Object.assign(player, {
    x: spot.x, y: spot.y, vx: 0, vy: 0, fallVy: 0, fallDist: 0, coyote: 0,
    onGround: false, flying: false, grapple: null, inBoat: true,
  });
  removeItem(inv, 'boat', 1);
  return { ok: true, from, msg: 'Boarded boat — sail the seas!' };
}

/** Put the boat back in the bag; false when there is nowhere for it. */
export function stowBoat(inv) {
  return addItem(inv, 'boat', 1) === 0;
}

/**
 * Always lets the player out. `stowed: false` means the caller has to leave
 * the boat in the world. Null when not aboard.
 */
export function tryDismountBoat(player, inv) {
  if (!player.inBoat) return null;
  player.inBoat = false;
  return { stowed: stowBoat(inv) };
}

/**
 * The things he has been asked to make. He goes to the station and makes one at
 * a time. No DOM and no sound: stepQueue reports what happened.
 *
 * Materials leave the bag when work on one item starts and are remembered slot
 * by slot, so stopping puts them back exactly where they came from.
 */
import { BLOCK, BENCHES } from '../content/blocks.js';
import { TOOLS, isTool } from '../content/tools.js';
import { itemName, ingredientName } from '../content/items.js';
import { getTile, wrapDeltaX, wrapX } from '../world/index.js';
import { bodySolid, blocksWay } from '../world/trees.js';
import { addItem, canStack } from '../inventory/inventory.js';
import { spawnDrop } from '../entities/state.js';
import { nearbyChests, missingFor, canFit, takeMaterials } from './crafting.js';

export const ITEM_SECS = 1;
export const MAX_JOBS = 8;
const MAX_COUNT = 999;
/** Still this long after an interruption before he picks up again. */
export const STILL_SECS = 0.6;
/** Out of reach this long and the rest is dropped. */
export const AWAY_SECS = 10;
const HIT_SECS = 0.33;
/** The reach stationAvailable uses. */
const REACH = 3;
const STAND = 1;
const CLOSE = 1.3;
const WALK_MAX = 2;
const STALL = 0.4;

/** Bag -> its queue, so a save can hand back what is on the bench. */
const queues = new WeakMap();

export function makeQueue() {
  return { jobs: [], held: null, prog: 0, hit: 0, still: STILL_SECS, away: 0, walk: null, placed: null, steer: 0, work: null };
}

/** False when the list is full. The same thing again joins the last job. */
export function addJob(q, at, recipe, count) {
  queues.set(at.inv, { q, world: at.world, player: at.player });
  const last = q.jobs[q.jobs.length - 1];
  if (last && last.recipe.id === recipe.id && last.left + count <= MAX_COUNT) {
    last.left += count;
    last.total += count;
    return true;
  }
  if (q.jobs.length >= MAX_JOBS) return false;
  q.jobs.push({ recipe, left: count, total: count });
  return true;
}

function stationBlocks(station) {
  const level = ['workbench', 'bench2', 'bench3'].indexOf(station);
  if (level >= 0) return BENCHES.slice(level);
  if (station === 'furnace') return [BLOCK.FURNACE];
  return station === 'cook' ? [BLOCK.CAMPFIRE, BLOCK.FURNACE] : [];
}

/** The closest usable station within reach, or null. */
export function findStation(world, player, station) {
  const ids = stationBlocks(station);
  const x0 = Math.floor(player.x);
  const y0 = Math.floor(player.y);
  let best = null;
  let far = Infinity;
  for (let dy = -REACH; dy <= REACH; dy++) {
    for (let dx = -REACH; dx <= REACH; dx++) {
      if (!ids.includes(getTile(world, x0 + dx, y0 + dy))) continue;
      const d = Math.hypot(wrapDeltaX(player.x, x0 + dx + 0.5), y0 + dy + 0.5 - (player.y - 0.9));
      if (d < far) {
        far = d;
        best = { x: wrapX(x0 + dx), y: y0 + dy };
      }
    }
  }
  return best;
}

/**
 * Where to stand beside a station, or null to work from here: already close, or
 * the few steps are not level and clear.
 */
export function standSpot(inv, world, player, st, recipe) {
  const dx = wrapDeltaX(st.x + 0.5, player.x);
  if (Math.abs(dx) <= CLOSE || !player.onGround || player.flying || player.ride || player.inBoat) return null;
  const row = Math.floor(player.y - 0.02);
  if (Math.abs(st.y - row) > 1) return null;
  const x = wrapX(st.x + 0.5 + Math.sign(dx) * STAND);
  const dir = -Math.sign(dx);
  const from = Math.floor(player.x);
  const steps = Math.abs(Math.round(wrapDeltaX(from + 0.5, Math.floor(x) + 0.5)));
  for (let i = 0; i <= steps; i++) {
    const col = from + i * dir;
    const at = getTile(world, col, row);
    if (at === BLOCK.WATER || at === BLOCK.LAVA || !bodySolid(world, col, row + 1)
        || blocksWay(world, col, row) || blocksWay(world, col, row - 1)) return null;
  }
  // Walking up to the bench must not leave a chest of materials behind.
  if (!missingFor(inv, nearbyChests(world, player.x, player.y), recipe).length
      && missingFor(inv, nearbyChests(world, x, player.y), recipe).length) return null;
  return { x };
}

/** Take one item's materials, noting where each came from. */
function take(inv, chests, recipe) {
  const arrays = [inv.hotbar, inv.bag, ...chests];
  const before = arrays.map(arr => arr.map(s => (s ? { ref: s, was: { ...s } } : null)));
  takeMaterials(inv, chests, recipe);
  const held = [];
  arrays.forEach((arr, a) => before[a].forEach((b, i) => {
    if (!b) return;
    const n = b.was.count - (arr[i] === b.ref ? b.ref.count : 0);
    if (n > 0) held.push({ arr, i, was: b.was, n });
  }));
  return held;
}

const chestsOf = (world) => Object.values((world.meta && world.meta.chests) || {});

/** Give everything held back: same slot, else the bag, else a chest, else the floor. */
function putBack(held, inv, world, drop) {
  const chests = chestsOf(world);
  for (const { arr, i, was, n: count } of held) {
    let n = count;
    // A chest dug up in the meantime is gone.
    const live = arr === inv.hotbar || arr === inv.bag || chests.includes(arr);
    const now = live ? arr[i] : null;
    if (live && !now) {
      arr[i] = { ...was, count: n };
      continue;
    }
    if (now && now.id === was.id && canStack(was.id)) {
      const add = Math.min(n, Math.max(0, 99 - now.count));
      now.count += add;
      n -= add;
      if (was.fav && add) now.fav = true;
    }
    if (n > 0) n = addItem(inv, was.id, n);
    for (const box of chests) {
      for (let j = 0; j < box.length && n > 0; j++) {
        if (box[j]) continue;
        box[j] = { ...was, count: n };
        n = 0;
      }
    }
    if (n > 0) drop(was.id, n);
  }
}

/** Stop the item on the bench, if any, and hand its materials back. */
export function stopItem(q, ctx) {
  if (q.held) putBack(q.held, ctx.inv, ctx.world, ctx.drop);
  q.held = null;
  q.prog = 0;
}

function rest(q) {
  q.walk = null;
  q.placed = null;
  q.steer = 0;
  q.work = null;
}

export function endQueue(q, ctx) {
  stopItem(q, ctx);
  rest(q);
  q.jobs.length = 0;
  q.still = STILL_SECS;
  q.away = 0;
}

export function cancelJob(q, i, ctx) {
  const job = q.jobs[i];
  if (!job) return null;
  if (i === 0) {
    stopItem(q, ctx);
    rest(q);
  }
  q.jobs.splice(i, 1);
  if (!q.jobs.length) endQueue(q, ctx);
  return job;
}

/**
 * Run `save` with anything on the bench counted as still his, then put the game
 * back exactly as it was. The queue itself is never saved.
 */
export function withHeldReturned(inv, ents, save) {
  const at = queues.get(inv);
  const held = at && at.q.held;
  if (!held) return save();
  const arrays = new Set([inv.hotbar, inv.bag, ...chestsOf(at.world)]);
  const before = [...arrays].map(arr => [arr, arr.map(s => (s ? { ref: s, was: { ...s } } : null))]);
  const drops = ents && ents.drops;
  const dropped = drops ? drops.length : 0;
  putBack(held, inv, at.world, (id, n) => ents && spawnDrop(ents, at.player.x, at.player.y - 0.5, id, n));
  try {
    return save();
  } finally {
    for (const [arr, slots] of before) {
      slots.forEach((b, i) => {
        if (b) {
          b.ref.count = b.was.count;
          if (b.was.fav === undefined) delete b.ref.fav;
          else b.ref.fav = b.was.fav;
        }
        arr[i] = b ? b.ref : null;
      });
    }
    if (drops) drops.length = dropped;
  }
}

/** Add one item's output, or nothing at all if it does not fit. */
function give(inv, recipe) {
  const [id, n] = recipe.out;
  const count = isTool(id) ? 1 : n;
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  if (addItem({ hotbar: copy(inv.hotbar), bag: copy(inv.bag) }, id, count) > 0) return false;
  addItem(inv, id, count);
  if (isTool(id)) {
    for (const s of inv.hotbar.concat(inv.bag)) {
      if (s && s.id === id && s.durability == null) s.durability = TOOLS[id].durability;
    }
  }
  return true;
}

/**
 * One frame of work. ctx: { world, player, inv, busy, drop }. Sets q.steer
 * (-1, 0, 1) while he walks over and q.work while he hammers.
 */
export function stepQueue(q, dt, ctx) {
  const { world, player, inv, busy } = ctx;
  const events = [];
  q.steer = 0;
  q.work = null;
  const job = q.jobs[0];
  if (!job) return events;
  const { recipe } = job;
  const needs = recipe.station !== 'hand';
  const st = needs ? findStation(world, player, recipe.station) : null;
  if (busy || (needs && !st)) {
    stopItem(q, ctx);
    rest(q);
    q.still = 0;
  }
  if (needs && !st) {
    q.away += dt;
    if (q.away >= AWAY_SECS) {
      endQueue(q, ctx);
      events.push({ type: 'away' });
    }
    return events;
  }
  q.away = 0;
  if (busy) return events;
  if (q.still < STILL_SECS) {
    q.still = Math.abs(player.vx || 0) > 0.5 ? 0 : q.still + dt;
    return events;
  }

  const key = st ? st.x + ',' + st.y : 'hand';
  if (st && q.placed !== key) {
    if (!q.walk) {
      const spot = standSpot(inv, world, player, st, recipe);
      if (spot) q.walk = { x: spot.x, t: 0, best: Infinity, stall: 0, dir: Math.sign(wrapDeltaX(player.x, spot.x)) };
    }
    const w = q.walk;
    if (w) {
      const dx = wrapDeltaX(player.x, w.x);
      w.t += dt;
      if (Math.abs(dx) < w.best - 0.05) {
        w.best = Math.abs(dx);
        w.stall = 0;
      } else w.stall += dt;
      if (Math.abs(dx) > 0.25 && Math.sign(dx) === w.dir && w.stall < STALL && w.t < WALK_MAX) {
        q.steer = w.dir;
        return events;
      }
      q.walk = null;
    }
    q.placed = key;
  }

  if (!q.held) {
    const chests = nearbyChests(world, player.x, player.y);
    const miss = missingFor(inv, chests, recipe)[0];
    if (miss || !canFit(inv, chests, recipe)) {
      events.push({ type: 'stopped', recipe, why: miss ? 'Out of ' + ingredientName(miss.id, miss.exact) : 'Your bag is full' });
      cancelJob(q, 0, ctx);
      return events;
    }
    q.held = take(inv, chests, recipe);
    q.prog = 0;
    q.hit = 0;
  }
  q.prog += dt;
  q.hit -= dt;
  q.work = st || { x: null, y: null };
  if (q.hit <= 0) {
    q.hit = HIT_SECS;
    events.push({ type: 'hit', at: st });
  }
  if (q.prog < ITEM_SECS - 1e-6) return events;
  if (!give(inv, recipe)) {
    events.push({ type: 'stopped', recipe, why: 'Your bag is full' });
    cancelJob(q, 0, ctx);
    return events;
  }
  q.held = null;
  q.prog = 0;
  job.left--;
  events.push({ type: 'made', recipe, last: !job.left, total: job.total });
  if (!job.left) {
    q.jobs.shift();
    q.placed = null;
  }
  return events;
}

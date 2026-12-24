/** Villagers: who lives where, moving in and out, walking about and trading. Pure. */
import { BLOCK, BLOCK_META, oakOf } from '../content/blocks.js';
import { shapedNear, surfaceIn } from '../world/shapes.js';
import { VILLAGERS, BUILDER_BLOCKS, villagerOf, tradeOn } from '../content/villagers.js';
import { EAST_TRADES } from '../content/eastFolk.js';
import { DAY_LEN, WORLD_H } from '../core/constants.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { checkHouse, firstNeed, canStand, canOccupy } from '../world/house.js';
import { addItem, takes, takeOrder } from '../inventory/inventory.js';
import { tileKey } from '../content/items.js';

/** Seconds of world time a villager waits for the house to be put right. */
export const PATIENCE = DAY_LEN;
const CHECK_EVERY = 8;
/** How far from home a villager strolls, and how far away they stop moving. */
export const ROAM = 10;
export const FAR = 48;
const SPEED = 1.7;

export const isNight = (t) => t >= 0.70 || t < 0.25;
export const isMorning = (t) => t >= 0.25 && t < 0.45;

/** One more day when the clock, only ever running forward, has passed daybreak between `before` and `now`. */
export function countDay(meta, before, now) {
  const since = (t) => (t + 0.75) % 1;
  if (since(now) < since(before)) meta.day = (meta.day || 0) + 1;
}

const record = (meta) => meta.villagers || (meta.villagers = {});
export const residents = (meta) => (meta.villagers && meta.villagers.list) || [];
export const residentName = (kind) => { const v = villagerOf(kind); return v.name + ' the ' + v.job; };

export function noteSign(meta, x, y) {
  const r = record(meta);
  (r.signs || (r.signs = {}))[tileKey(x, y)] = 1;
}

export function forgetSign(meta, x, y) {
  if (meta.villagers && meta.villagers.signs) delete meta.villagers.signs[tileKey(x, y)];
}

/** Every block put down counts toward the Builder, up to what he needs. */
export function notePlaced(meta, id, x, y) {
  if (oakOf(id) === BLOCK.HOUSE_SIGN) noteSign(meta, x, y);
  const r = record(meta);
  if ((r.placed | 0) < BUILDER_BLOCKS) r.placed = (r.placed | 0) + 1;
}

export function noteCooked(meta, recipe) {
  if (recipe.station === 'cook' || recipe.id === 'stew') record(meta).cooked = 1;
}

/** The house round a sign, or a failed report when the sign has gone. */
export function houseAt(world, x, y) {
  const report = checkHouse(world, x, y);
  if (oakOf(getTile(world, x, y)) !== BLOCK.HOUSE_SIGN) {
    report.ok = false;
    report.checks.unshift({ id: 'sign', label: 'A House Sign', ok: false });
  }
  return report;
}

const needWords = (report) => (report.checks[0].id === 'sign' && !report.checks[0].ok ? 'its House Sign' : firstNeed(report));

/** Who lives in this room, if anyone. */
export function livesIn(meta, report, x, y) {
  return residents(meta).find(v => (v.sx === x && v.sy === y) || report.cells.has(v.sx + ',' + v.sy)) || null;
}

/** One newcomer, if a good empty house and somebody ready can be found. */
export function moveIn(world) {
  const meta = world.meta;
  const r = meta.villagers;
  if (!r || !r.signs) return null;
  const next = VILLAGERS.find(v => !residents(meta).some(q => q.kind === v.kind) && v.ready(meta));
  for (const key of Object.keys(r.signs)) {
    const [x, y] = key.split(',').map(Number);
    if (oakOf(getTile(world, x, y)) !== BLOCK.HOUSE_SIGN) { delete r.signs[key]; continue; }
    if (!next) continue;
    const report = houseAt(world, x, y);
    if (!report.ok || livesIn(meta, report, x, y)) continue;
    const resident = { kind: next.kind, sx: x, sy: y };
    (r.list || (r.list = [])).push(resident);
    return resident;
  }
  return null;
}

/**
 * Look at one resident's house. Returns a message when something changed:
 * first trouble, or giving up after a day of it.
 */
export function checkResident(world, resident) {
  const meta = world.meta;
  const report = houseAt(world, resident.sx, resident.sy);
  if (report.ok) {
    delete resident.bad;
    delete resident.need;
    return null;
  }
  resident.need = needWords(report);
  const clock = Math.round(meta.clock || 0);
  if (resident.bad == null) {
    resident.bad = clock;
    return { text: residentName(resident.kind) + ': My house needs ' + resident.need + '.' };
  }
  if (clock - resident.bad < PATIENCE) return null;
  const list = meta.villagers.list;
  list.splice(list.indexOf(resident), 1);
  return { left: true, text: residentName(resident.kind) + ' moved away. The house needed ' + resident.need + '.' };
}

// ------------------------------------------------------------------ trading

/** A Bamboo Forest villager (one with its clothes) has that village's wares. As offered on `day`. */
export const tradesOf = (resident, day = 0) => (resident.wear != null ? EAST_TRADES[resident.kind] : villagerOf(resident.kind).trades)
  .map(t => tradeOn(t, day));

/** How many can be traded: starred things stay where they are. */
export function spareCount(inv, id) {
  let n = 0;
  for (const s of inv.hotbar.concat(inv.bag)) if (s && takes(id, s.id) && !s.fav) n += s.count;
  return n;
}

/** All or nothing. Returns '' when done, or why not. */
export function doTrade(inv, trade, nameOf) {
  const [giveId, giveN] = trade.give;
  const [getId, getN] = trade.get;
  const have = spareCount(inv, giveId);
  if (have < giveN) return 'Need ' + (giveN - have) + ' more ' + nameOf(giveId);
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  let left = giveN;
  for (const fits of takeOrder(giveId)) {
    for (const arr of [trial.bag, trial.hotbar]) {
      for (let i = arr.length - 1; i >= 0 && left > 0; i--) {
        const s = arr[i];
        if (!s || !fits(s.id) || s.fav) continue;
        const take = Math.min(s.count, left);
        s.count -= take;
        left -= take;
        if (s.count <= 0) arr[i] = null;
      }
    }
  }
  if (addItem(trial, getId, getN) > 0) return 'Your bag is full!';
  inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
  inv.bag.splice(0, inv.bag.length, ...trial.bag);
  return '';
}

// ------------------------------------------------------------------ walking

/** The first place to stand at or below (x, y - up), looking `down` rows. */
function standingNear(world, x, y, up, down) {
  for (let fy = y - up; fy <= y + down && fy < WORLD_H; fy++) if (canStand(world, x, fy)) return fy;
  return null;
}

/** Where a resident belongs: a spot in the room, else beside the sign. */
export function homeSpots(world, resident) {
  const report = checkHouse(world, resident.sx, resident.sy);
  if (report.stand.length) return report.stand;
  for (const dx of [0, -1, 1, -2, 2, -3, 3]) {
    const x = wrapX(resident.sx + dx);
    const fy = standingNear(world, x, resident.sy, 1, 6);
    if (fy != null) return [[x, fy]];
  }
  if (resident.village) {
    // The house is gone: anywhere nearby to stand, however far down.
    for (let d = 0; d <= ROAM; d++) {
      for (const x of [wrapX(resident.sx - d), wrapX(resident.sx + d)]) {
        const fy = standingNear(world, x, resident.sy, 8, 40);
        if (fy != null) return [[x, fy]];
      }
    }
  }
  return [];
}

/**
 * Every place reachable on foot from `start` without leaving the neighborhood,
 * as key -> the key it was reached from. Never more than one step up or down.
 */
export function reachable(world, start, home) {
  const from = new Map([[start[0] + ',' + start[1], null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const dir of [-1, 1]) {
      const nx = wrapX(x + dir);
      if (Math.abs(wrapDeltaX(home.sx + 0.5, nx + 0.5)) > ROAM) continue;
      // One step up or down only, so there is always a way back.
      for (const dy of [0, -1, 1]) {
        const ny = y + dy;
        if (Math.abs(ny - home.sy) > 8 || !canStand(world, nx, ny)) continue;
        if (dy < 0 && !canOccupy(world, x, y - 3)) continue;
        if (dy > 0 && !canOccupy(world, nx, y - 2)) continue;
        const k = nx + ',' + ny;
        if (!from.has(k)) { from.set(k, x + ',' + y); queue.push([nx, ny]); }
        break;
      }
    }
  }
  return from;
}

function pathTo(from, key) {
  const path = [];
  for (let k = key; k && from.get(k) != null; k = from.get(k)) path.unshift(k.split(',').map(Number));
  return path;
}

/** A villager as the screen sees one; `y` is the floor row, as for the player. */
export function makeWalker(resident, spot) {
  return {
    kind: resident.kind, resident, x: spot[0] + 0.5, y: spot[1], vx: 0, vy: 0, facing: 1,
    h: 1.55, w: 0.6, onGround: true, path: [], wait: 1,
  };
}

function put(v, spot) {
  v.x = spot[0] + 0.5;
  v.y = spot[1];
  v.vx = 0;
  v.path = [];
  v.wait = 1;
}

/** Keep the walkers matching who lives here; newcomers start at home. */
export function syncWalkers(world, walkers) {
  const list = residents(world.meta);
  for (let i = walkers.length - 1; i >= 0; i--) {
    const r = walkers[i].resident;
    // Village folk come and go with their village (townsfolk.js).
    if (!r.village && !list.includes(r)) walkers.splice(i, 1);
  }
  for (const r of list) {
    if (walkers.some(v => v.resident === r)) continue;
    const spots = homeSpots(world, r);
    walkers.push(makeWalker(r, spots[0] || [r.sx, r.sy + 1]));
  }
  return walkers;
}

/**
 * One frame for one villager. `seen` says whether they are on screen: only then
 * are they never moved by magic.
 */
function stepsBeside(world, v) {
  for (let y = Math.floor(v.y - 1.05); y <= Math.floor(v.y + 1.05); y++) {
    for (let x = Math.floor(v.x - 1); x <= Math.floor(v.x + 1); x++) if (BLOCK_META[getTile(world, x, y)]?.steps) return true;
  }
  return false;
}

/** Draw them on the half block or slope under them, not on the tile's top. */
function onShape(world, v, dt) {
  // Steps count from a little way off, or they float up to the first tread; and
  // coming down, the tread behind can be a whole tile above the row they are on.
  const steps = stepsBeside(world, v);
  const near = steps || shapedNear(world, v.x - 0.3, v.x + 0.3, v.y - 0.6, v.y + 1.05);
  if (!near && v.drawY == null) return;
  const floor = (near && surfaceIn(world, v.x - 0.3, v.x + 0.3, v.y - (steps ? 1.05 : 0.6), v.y + 1.05)) || v.y;
  const from = v.drawY ?? v.y;
  v.drawY = Math.abs(floor - from) > 2 ? floor : from + Math.max(-7 * dt, Math.min(7 * dt, floor - from));
  v.lift = v.drawY - v.y;
  if (!near && Math.abs(v.lift) < 0.001) {
    delete v.lift;
    delete v.drawY;
  }
}

export function stepWalker(world, v, dt, opts) {
  walkerFrame(world, v, dt, opts);
  onShape(world, v, dt);
}

function walkerFrame(world, v, dt, { night, player, seen, rand = Math.random }) {
  const home = v.resident;
  const away = Math.abs(wrapDeltaX(player.x, v.x)) > FAR || Math.abs(player.y - v.y) > 30;
  if (away) {
    // Out of sight and mind: not walked, only tucked into bed at night.
    if (night && !v.tucked) {
      const spots = homeSpots(world, home);
      if (spots.length) put(v, spots[0]);
      v.tucked = true;
    }
    return;
  }
  v.tucked = false;
  v.vx = 0;
  const cx = wrapX(Math.floor(v.x));
  const fy = Math.round(v.y);

  if (v.path.length) {
    const [nx, ny] = v.path[0];
    if (!canStand(world, nx, ny)) { v.path = []; return; }
    const dx = wrapDeltaX(v.x, nx + 0.5);
    const move = Math.min(Math.abs(dx), SPEED * dt);
    if (dx) v.facing = dx < 0 ? -1 : 1;
    v.x = wrapX(v.x + Math.sign(dx) * move);
    v.vx = Math.sign(dx) * SPEED;
    const dy = ny - v.y;
    v.y += Math.sign(dy) * Math.min(Math.abs(dy), 7 * dt);
    if (Math.abs(dx) - move < 0.01 && Math.abs(ny - v.y) < 0.01) {
      v.x = nx + 0.5;
      v.y = ny;
      v.path.shift();
    }
    return;
  }

  if (!canStand(world, cx, fy)) {
    // The floor changed under them: step down if it is safe, or go home unseen.
    // Village folk drop to whatever is below rather than hang in the air.
    const down = standingNear(world, cx, fy, 1, home.village ? 40 : 3);
    if (down != null) put(v, [cx, down]);
    else if (!seen) {
      const spots = homeSpots(world, home);
      if (spots.length) put(v, spots[0]);
    }
    return;
  }
  v.x = cx + 0.5;
  v.y = fy;

  // Stand and look at a visitor.
  const near = wrapDeltaX(v.x, player.x);
  if (Math.abs(near) < 2.2 && Math.abs(player.y - v.y) < 2.5) {
    if (Math.abs(near) > 0.2) v.facing = near < 0 ? -1 : 1;
    return;
  }
  v.wait -= dt;
  if (v.wait > 0) return;
  v.wait = 2 + rand() * 4;

  const spots = homeSpots(world, home);
  const atHome = spots.some(s => s[0] === cx && s[1] === fy);
  const from = reachable(world, [cx, fy], home);
  const homeKeys = spots.map(s => s[0] + ',' + s[1]).filter(k => from.has(k));
  if (!homeKeys.length && !atHome) {
    // No way back on foot.
    if (!seen && spots.length) { put(v, spots[0]); return; }
  }
  let goals;
  if (night) {
    if (atHome && rand() < 0.7) return;
    // Indoors at night: only strolls that stay in the room.
    goals = homeKeys;
  } else {
    goals = [...from.keys()];
  }
  if (goals.length) v.path = pathTo(from, goals[Math.floor(rand() * goals.length)]);
  // At night a walk home must not wander outside on the way once inside.
  if (night && atHome && v.path.some(p => !spots.some(s => s[0] === p[0] && s[1] === p[1]))) v.path = [];
}

/** The villager within reach of (px, py), nearest first. */
export function walkerNear(walkers, px, py, reach = 1.8) {
  let best = null;
  let bestD = reach;
  for (const v of walkers || []) {
    const d = Math.hypot(wrapDeltaX(px, v.x), py - v.y);
    if (d <= bestD) { best = v; bestD = d; }
  }
  return best && { walker: best, dist: bestD };
}

export function walkerAtTile(walkers, tx, ty) {
  return (walkers || []).find(v => Math.abs(wrapDeltaX(v.x, tx + 0.5)) < 0.9
    && ty >= Math.round(v.y) - 2 && ty <= Math.round(v.y) - 1) || null;
}

/** Looking at one house now and then: round robin, a few seconds apart. */
export function tendHouses(world, state, dt) {
  state.t = (state.t || 0) + dt;
  const list = residents(world.meta);
  if (state.t < CHECK_EVERY || !list.length) return null;
  state.t = 0;
  state.i = ((state.i | 0) + 1) % list.length;
  return checkResident(world, list[state.i]);
}

// --------------------------------------------------------------------- save

/** Undefined when there is nothing, so older saves are written back unchanged. */
export function packVillagers(data) {
  if (!data) return undefined;
  const out = {};
  if (data.placed > 0) out.placed = Math.min(BUILDER_BLOCKS, data.placed | 0);
  if (data.cooked) out.cooked = 1;
  if (data.signs && Object.keys(data.signs).length) out.signs = { ...data.signs };
  const list = (data.list || []).filter((v, i, all) => v && villagerOf(v.kind)
    && all.findIndex(q => q && q.kind === v.kind) === i);
  if (list.length) {
    out.list = list.map(({ kind, sx, sy, bad, need }) => (
      bad == null ? { kind, sx, sy } : { kind, sx, sy, bad, need }));
  }
  return Object.keys(out).length ? out : undefined;
}

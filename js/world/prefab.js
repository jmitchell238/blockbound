/**
 * Placing instant builds: pure, no DOM, no canvas.
 *
 * A tap picks the ground tile under the build. The site is made ready (natural
 * stuff cleared, dips filled, the land stepped up or down a tile a column), the
 * drawing is written over it, and every change is remembered for Undo.
 */
import { WORLD_H, SKY_LIMIT } from '../core/constants.js';
import {
  BLOCK, BLOCK_META, isPortal, oakOf, isLeaves, isLog, isFlora, isGrassy, isBed, isBedFoot, isForestStone,
} from '../content/blocks.js';
import { tileKey } from '../content/items.js';
import { getTile, getWall, setTile, setWall, wrapX, markLightDirty, flushLight, bedPair, isFixed } from './index.js';
import { isTreeTrunk, collectWood, NEIGHBOURS } from './trees.js';
import { bodyFits } from './shapes.js';
import { ORES } from '../content/materials.js';

/**
 * How far from the ground a tap still counts as "put it here on the ground".
 * Beyond this the player clearly meant to build in the air, so the tap stands.
 */
export const SNAP_RANGE = 12;
/** Columns each side of a build that are made flat. */
export const MARGIN = 2;
/** The deepest hole filled under or beside a build. */
export const FILL_DEPTH = 14;
/** How far out the land is stepped up or down to meet the build. */
const MAX_SLOPE = 24;
/** A tap this far under the natural ground is in a cave or a mine. */
const DEEP = 6;
/** How far canopy leaves may sit from the trunk that is taken away. */
const REACH = 4;

/** Maps in world.meta that belong to one tile. */
const TILE_META = ['openDoors', 'signText', 'crops', 'pots', 'torchFacing', 'turned', 'lanternMode', 'liquid'];

const TERRAIN = new Set([BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY, BLOCK.COAL,
  ...ORES.map(m => m.ore.block), BLOCK.SANDSTONE, BLOCK.MOSS]);
const GROWTH = (id) => isLeaves(id) || isFlora(id) || id === BLOCK.BAMBOO || id === BLOCK.CACTUS || id === BLOCK.VINE;

/** A tile the world grew by itself, safe to clear. */
function isNatural(world, x, y, id) {
  if (TERRAIN.has(id) || id === BLOCK.WATER || GROWTH(id)) return true;
  return isLog(id) && isTreeTrunk(world, x, y);
}

/** Somebody built this: not ground, ore, water or a growing thing. */
export function isBuilt(world, x, y) {
  const id = getTile(world, x, y);
  return id !== BLOCK.AIR && id !== BLOCK.HEART_CRYSTAL && id !== BLOCK.MAGMA && !isNatural(world, x, y, id);
}

/** Something to stand a house on: solid, and not a tree trunk or a stick of furniture. */
function isGround(world, x, y) {
  const id = getTile(world, x, y);
  const m = BLOCK_META[id];
  if (!m || !m.solid || m.walkThrough || m.decor) return false;
  return !(isLog(id) && isTreeTrunk(world, x, y));
}

/** Where a build of this size goes: `ty` is the ground tile under it. */
export function prefabBounds(prefab, tx, ty, growDir) {
  const g = prefab.grid;
  let x0;
  // A build tapped to one side grows away from him, so it never lands on top of him.
  if (growDir > 0) x0 = tx;
  else if (growDir < 0) x0 = tx - (g.w - 1);
  else x0 = tx - Math.floor(g.w / 2);
  return { x0, y0: ty - g.ground, w: g.w, h: g.h };
}

/**
 * The ground row at one column, the topmost solid tile near the tap. Local on
 * purpose: the ground under the player's feet is the one that must line up.
 */
export function groundAtColumn(world, x, nearY) {
  const wx = wrapX(x);
  const start = Math.max(0, Math.floor(nearY) - SNAP_RANGE);
  const end = Math.min(WORLD_H - 1, Math.floor(nearY) + SNAP_RANGE);
  for (let y = start; y <= end; y++) {
    if (!isGround(world, wx, y)) continue;
    // Solid overhead means the tap is inside rock: leave it where it was made.
    return isGround(world, wx, y - 1) ? null : y;
  }
  return null;
}

/** 'land' is prepared, 'inside' (underground) and 'air' are left as they are. */
function siteFor(world, prefab, tx, ty, growDir) {
  const x = wrapX(tx);
  if (prefab.snapToGround === false) return { ty, mode: 'span' };
  const ground = groundAtColumn(world, x, ty);
  if (ground != null) ty = ground;
  if (ty > world.surface[x] + 1 + DEEP) return { ty, mode: 'inside' };
  if (ground == null) {
    let under = 0;
    while (under <= 8 && !isGround(world, x, ty + under)) under++;
    return { ty, mode: under > 8 ? 'air' : 'land' };
  }
  // By water the build stands level with the water, never under it.
  const b = prefabBounds(prefab, tx, ty, growDir);
  let level = ty;
  for (let i = -MARGIN; i < b.w + MARGIN; i++) {
    const cx = wrapX(b.x0 + i);
    for (let y = ty - 10; y < level; y++) {
      if (getTile(world, cx, y) === BLOCK.WATER) { level = y; break; }
    }
  }
  return { ty: level, mode: 'land' };
}

/** Every change made, with what was there before, one entry a tile. */
function recorder(world) {
  const seen = new Map();
  const placed = [];
  const undo = [];
  const columns = new Set();
  const meta = world.meta;
  const locked = (x, y) => {
    const id = getTile(world, x, y);
    // A portal, a chest or the Forest Stone is never built over.
    return isPortal(id) || id === BLOCK.BEDROCK || oakOf(id) === BLOCK.CHEST || isFixed(world, x, y);
  };
  const write = (x, y, id, wall) => {
    x = wrapX(x);
    if (y < 0 || y >= WORLD_H - 1 || locked(x, y)) return false;
    // Built over half a bed: the other half goes too, noted so Undo brings both back.
    const bed = bedPair(world, x, y);
    if (bed) {
      const other = x === bed.x ? bed.fx : bed.x;
      if (!seen.has(tileKey(other, y))) put(other, y, BLOCK.AIR);
    }
    return put(x, y, id, wall);
  };
  const put = (x, y, id, wall) => {
    const key = tileKey(x, y);
    let at = seen.get(key);
    if (at === undefined) {
      const before = { x, y, id: getTile(world, x, y), wall: getWall(world, x, y) };
      for (const name of TILE_META) {
        if (meta && meta[name] && meta[name][key] !== undefined) (before.meta ||= {})[name] = meta[name][key];
      }
      at = placed.length;
      seen.set(key, at);
      undo.push(before);
      placed.push({ x, y, id });
    }
    placed[at].id = id;
    for (const name of TILE_META) if (meta && meta[name]) delete meta[name][key];
    setTile(world, x, y, id, { silent: true, keepPair: true });
    if (wall !== undefined) setWall(world, x, y, wall);
    columns.add(x);
    return true;
  };
  return { write, placed, undo, columns, locked };
}

/** Take away a whole tree: its wood and the leaves that hang on it. */
function removeTree(world, rec, x, y) {
  const { tiles } = collectWood(world, x, y);
  const seen = new Set();
  const queue = tiles.slice();
  const leaves = [];
  const near = (a, b) => tiles.some(t => Math.abs(wrapDelta(world, t.tx, a)) <= REACH && Math.abs(t.ty - b) <= REACH);
  for (let n = 0; n < queue.length && leaves.length < 320; n++) {
    for (const [dx, dy] of NEIGHBOURS) {
      const a = wrapX(queue[n].tx + dx);
      const b = queue[n].ty + dy;
      const k = a + ',' + b;
      if (seen.has(k) || !isLeaves(getTile(world, a, b)) || !near(a, b)) continue;
      seen.add(k);
      queue.push({ tx: a, ty: b });
      leaves.push({ tx: a, ty: b });
    }
  }
  for (const t of tiles.concat(leaves)) rec.write(t.tx, t.ty, BLOCK.AIR);
}

function wrapDelta(world, a, b) {
  const d = ((b - a) % world.w + world.w) % world.w;
  return d > world.w / 2 ? d - world.w : d;
}

/** The first ground the world itself made in a column, looking down. */
function topOfLand(world, x) {
  for (let y = SKY_LIMIT; y < WORLD_H - 2; y++) {
    const id = getTile(world, x, y);
    if (TERRAIN.has(id)) return y;
  }
  return WORLD_H - 2;
}

/** A column somebody has built in is left alone. */
function builtOn(world, x, to) {
  for (let y = SKY_LIMIT; y <= to; y++) {
    const id = getTile(world, x, y);
    if (getWall(world, x, y)) return true;
    if (id !== BLOCK.AIR && !isNatural(world, x, y, id)) return true;
  }
  return false;
}

/** The trunk tiles standing in these columns above row `top`, noted while every tree still has its leaves. */
function trunksIn(world, columns, top) {
  const out = [];
  for (const x of columns) {
    for (let y = SKY_LIMIT; y < top; y++) {
      if (isLog(getTile(world, x, y)) && isTreeTrunk(world, x, y)) out.push([x, y]);
    }
  }
  return out;
}

/** Take those trees down. Clearing a neighbor's leaves first would leave a bare trunk that no longer counts. */
function cutTrees(world, rec, trunks) {
  for (const [x, y] of trunks) if (isLog(getTile(world, x, y))) removeTree(world, rec, x, y);
  return trunks.length > 0;
}

/** Make one column end at row `top`, cutting or filling as needed. */
function levelColumn(world, rec, x, top, turf, felled = false) {
  // Whole trees first, while their shape can still be told.
  let cut = cutTrees(world, rec, trunksIn(world, [x], top)) || felled;
  for (let y = SKY_LIMIT; y < top; y++) {
    const id = getTile(world, x, y);
    if (id === BLOCK.AIR || !isNatural(world, x, y, id)) continue;
    rec.write(x, y, BLOCK.AIR);
    if (TERRAIN.has(id)) cut = true;
  }
  const filled = fillDown(world, rec, x, top, turf === BLOCK.SAND || turf === BLOCK.STONE ? turf : BLOCK.DIRT);
  const at = getTile(world, x, top);
  if ((filled || (cut && (at === BLOCK.DIRT || at === BLOCK.STONE))) && (TERRAIN.has(at))) rec.write(x, top, turf);
  if (world.surface[x] !== top - 1) {
    rec.surface.push([x, world.surface[x]]);
    world.surface[x] = top - 1;
  }
}

/** Fill the hole under row `from`, if there is one. */
function fillDown(world, rec, x, from, id) {
  let bottom = from;
  while (bottom - from < FILL_DEPTH && bottom < WORLD_H - 2 && !isGround(world, x, bottom) && !rec.locked(x, bottom)) {
    const t = getTile(world, x, bottom);
    if (t !== BLOCK.AIR && !isNatural(world, x, bottom, t)) break;
    bottom++;
  }
  for (let y = from; y < bottom; y++) rec.write(x, y, id);
  return bottom > from;
}

function turfAt(world, x, y) {
  const id = getTile(world, x, y);
  if (isGrassy(id) || id === BLOCK.SAND || id === BLOCK.SNOW || id === BLOCK.STONE) return id;
  const biome = world.biome ? world.biome[x] : 0;
  return biome === 1 ? BLOCK.SAND : biome === 2 ? BLOCK.SNOW : BLOCK.GRASS;
}

function prepare(world, rec, b, ty, turf) {
  const flat = [];
  for (let i = -MARGIN; i < b.w + MARGIN; i++) {
    const x = wrapX(b.x0 + i);
    const beside = i < 0 || i >= b.w;
    if (beside && builtOn(world, x, ty + 4)) continue;
    flat.push(x);
  }
  const trunks = trunksIn(world, flat, ty);
  cutTrees(world, rec, trunks);
  const felled = new Set(trunks.map(t => t[0]));
  for (const x of flat) levelColumn(world, rec, x, ty, turf, felled.has(x));
  for (const side of [-1, 1]) {
    for (let d = 1; d <= MAX_SLOPE; d++) {
      const x = wrapX(side < 0 ? b.x0 - MARGIN - d : b.x0 + b.w - 1 + MARGIN + d);
      const top = topOfLand(world, x);
      if (Math.abs(top - ty) <= d && getTile(world, x, top - 1) !== BLOCK.WATER) break;
      if (builtOn(world, x, Math.max(ty, top) + 2)) break;
      levelColumn(world, rec, x, Math.max(ty - d, Math.min(ty + d, top)), turf);
    }
  }
}

/** Stand on the box only: clear what the world grew where the build will be. */
function clearBox(world, rec, b, bottom) {
  for (let i = 0; i < b.w; i++) {
    const x = wrapX(b.x0 + i);
    for (let y = Math.max(SKY_LIMIT, b.y0); y < bottom; y++) {
      const id = getTile(world, x, y);
      if (id !== BLOCK.AIR && isNatural(world, x, y, id)) rec.write(x, y, BLOCK.AIR);
    }
  }
}

/**
 * Would the Forest Stone be in the way? Leveling works whole columns, so for a
 * build on the ground any row counts.
 */
function onStone(world, b, mode) {
  for (let i = 0; i < b.w; i++) {
    const x = wrapX(b.x0 + i);
    const from = mode === 'land' ? SKY_LIMIT : Math.max(0, b.y0);
    const to = mode === 'land' ? WORLD_H - 1 : b.y0 + b.h;
    for (let y = from; y < to; y++) if (isForestStone(getTile(world, x, y))) return true;
  }
  return false;
}

/**
 * Put a build at the tapped tile.
 * Returns { ok, placed, undo, bounds, reason }; `placed` and `undo` pair up.
 */
export function placePrefab(world, prefab, tx, ty, opts) {
  if (!prefab || !prefab.grid) return { ok: false, reason: 'Invalid build' };
  const growDir = opts && opts.growDir;
  const site = siteFor(world, prefab, tx, ty, growDir);
  const bounds = prefabBounds(prefab, tx, site.ty, growDir);
  const { x0, y0, h } = bounds;
  if (y0 < SKY_LIMIT) return { ok: false, reason: 'No room this high up. Try lower ground.' };
  if (y0 + h > WORLD_H - 3) return { ok: false, reason: 'No room this deep down. Try higher up.' };

  if (onStone(world, bounds, site.mode)) return { ok: false, reason: 'The Forest Stone is there. Build a little to one side.' };

  const grid = prefab.grid;
  const rec = recorder(world);
  rec.surface = [];
  const at = wrapX(tx);
  if (site.mode === 'land') prepare(world, rec, bounds, site.ty, turfAt(world, at, site.ty));
  else if (site.mode !== 'air') clearBox(world, rec, bounds, site.mode === 'span' ? y0 + h - 1 : site.ty);

  let wrote = 0;
  const lowest = new Map();
  for (const cell of grid.cells) {
    const x = wrapX(x0 + cell.c);
    const y = y0 + cell.r;
    const door = oakOf(cell.id);
    // A door goes in whole or not at all.
    if ((door === BLOCK.DOOR && rec.locked(x, y - 1)) || (door === BLOCK.DOOR_TOP && rec.locked(x, y + 1))) continue;
    // So does a bed.
    if ((isBed(cell.id) || isBedFoot(cell.id)) && [-1, 1].some((d) => {
      const other = grid.idAt(cell.c + d, cell.r);
      return (isBed(other) || isBedFoot(other)) && isBed(other) !== isBed(cell.id) && rec.locked(wrapX(x + d), y);
    })) continue;
    if (!rec.write(x, y, cell.id, cell.wall)) continue;
    wrote++;
    if (!lowest.has(x)) lowest.set(x, y);
    else lowest.set(x, Math.max(lowest.get(x), y));
  }
  if (!wrote) return { ok: false, reason: 'Cannot build here' };
  // No build stands on stilts over a hole, except the ones meant to span it.
  if (site.mode === 'land') for (const [x, y] of lowest) if (y >= site.ty - 1) fillDown(world, rec, x, y + 1, BLOCK.DIRT);

  const meta = world.meta;
  for (const m of grid.meta) {
    const x = wrapX(x0 + m.c);
    const y = y0 + m.r;
    if (!meta || getTile(world, x, y) !== grid.idAt(m.c, m.r)) continue;
    (meta[m.map] ||= Object.create(null))[tileKey(x, y)] = m.map === 'crops' ? [m.value, meta.clock || 0, false] : m.value;
  }
  world.decorRev = (world.decorRev || 0) + 1;
  for (const x of rec.columns) markLightDirty(world, x, site.ty);
  flushLight(world);

  rec.undo.surface = rec.surface;
  return { ok: true, placed: rec.placed, undo: rec.undo, bounds, reason: null };
}

/**
 * Put back exactly what was there before the build. Returns the beds that stood
 * half in and half out, put there since: each is taken up whole, to be handed
 * back.
 */
export function undoPrefab(world, undo) {
  if (!Array.isArray(undo)) return [];
  const meta = world.meta;
  const columns = new Set();
  const inside = new Set(undo.map((u) => tileKey(u.x, u.y)));
  const spilled = [];
  for (const { x, y } of undo) {
    const bed = bedPair(world, x, y);
    if (!bed) continue;
    const other = wrapX(x) === bed.x ? bed.fx : bed.x;
    if (inside.has(tileKey(other, y))) continue;
    // setTile takes both halves.
    setTile(world, x, y, BLOCK.AIR, { silent: true });
    columns.add(other);
    spilled.push({ x: other, y, id: bed.id });
  }
  for (let i = undo.length - 1; i >= 0; i--) {
    const { x, y, id, wall, meta: had } = undo[i];
    const now = getTile(world, x, y);
    // A portal put up since the build stays, and so does a chest with things in it.
    if (isPortal(now)) continue;
    const key = tileKey(x, y);
    if (oakOf(now) === BLOCK.CHEST && meta && meta.chests && meta.chests[key] && meta.chests[key].some(Boolean)) continue;
    setTile(world, x, y, id, { silent: true, keepPair: true });
    if (wall !== undefined) setWall(world, x, y, wall);
    for (const name of TILE_META) {
      if (meta && meta[name]) delete meta[name][key];
      if (had && had[name] !== undefined) (meta[name] ||= Object.create(null))[key] = had[name];
    }
    columns.add(x);
  }
  for (const [x, row] of undo.surface || []) world.surface[x] = row;
  world.decorRev = (world.decorRev || 0) + 1;
  for (const x of columns) markLightDirty(world, x, 0);
  flushLight(world);
  return spilled;
}

/** After a build, never leave him shut inside a block: lift him to the first space. */
export function liftClear(world, p) {
  const from = p.y;
  for (let up = 0; up <= WORLD_H && !bodyFits(world, p.x, p.y, p.w, p.h); up++) p.y = Math.floor(p.y - 0.01);
  if (p.y !== from) p.vy = 0;
}

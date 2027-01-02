import { forgetTrees } from './trees.js';
import {
  WORLD_H, SURFACE_Y, MAGMA_Y, SKY_LIMIT, LIGHT_RADIUS, WATER_GLOW,
} from '../core/constants.js';
import { WORLD_W, ROW_DROP, WORLD_HEIGHTS, applyWorldSize, WORLD_SIZE_PRESETS } from '../core/worldSize.js';
import { makeRng, noiseField2D } from '../core/rng.js';
import { BLOCK, BLOCK_META, BIOME_NAMES, isPlatform, isGravityBlock, isPortal, isCrop, isThin, isGlass, isLeaves, BAMBOO_BIOME, isLog, oakOf, isFence, isGate, isTrapDoor, BLOCK_TABLE_SIZE, isBed, isBedFoot, footOf, headOf, isForestStone, STONE_CELLS } from '../content/blocks.js';
import { WALL_TYPES } from '../content/walls.js';
import { scheduleCell, isLiquid } from './liquid.js';
import { tileKey } from '../content/items.js';
import { makeWorldMeta, serializeMeta, deserializeMeta } from '../interact/meta.js';
import { placeTreasure } from './treasure.js';
import { ADDITIONS, applyAdditions } from './additions.js';
import { placeVillages } from './villages.js';
import { planLand, SNOW_LINE, ROCK_LINE } from './land.js';
import { BEACH, SEA_TOP, furnishOceans, inOcean } from './ocean.js';
import { carveUnderground } from './underground.js';
import { buildMountains } from './mountains.js';
import { plantTrees, plantByStart } from './flora.js';

/**
 * Wrapping 2D tile world — the signature Blockheads feel:
 * walk left or right long enough and you return to where you started.
 *
 * Scale notes:
 * - Tiles (Uint16) + light (Uint8) are flat, WORLD_W × WORLD_H. At 16384×128 ≈ 4MB + 2MB.
 * - Render is view-local (always cheap).
 * - Lighting after gen is column-local so mining/placing stays fast at Epic size.
 */

export function wrapX(x) {
  return ((x % WORLD_W) + WORLD_W) % WORLD_W;
}

export function makeWorld(seed) {
  const tiles = new Uint16Array(WORLD_W * WORLD_H); // block ids
  const light = new Uint8Array(WORLD_W * WORLD_H);
  const walls = new Uint8Array(WORLD_W * WORLD_H); // back walls, content/walls.js
  const surface = new Int16Array(WORLD_W);
  const biome = new Uint8Array(WORLD_W); // ids as in content/blocks.js BIOME_NAMES
  return {
    seed,
    w: WORLD_W,
    h: WORLD_H,
    tiles,
    walls,
    light,
    surface,
    biome,
    dirtyLight: false,
    lightDirtyCols: null, // Set of column indices, or null
    meta: makeWorldMeta(),
  };
}

export function idx(x, y) {
  return wrapX(x) + y * WORLD_W;
}

/** Row where the water holding (x, y) meets the air, or null when it is dry. */
export function waterTop(world, x, y) {
  const tx = Math.floor(x);
  let ty = Math.floor(y);
  if (getTile(world, tx, ty) !== BLOCK.WATER) return null;
  while (ty > 0 && getTile(world, tx, ty - 1) === BLOCK.WATER) ty--;
  return ty;
}

export function getTile(world, x, y) {
  y = Math.floor(y);
  if (y < 0 || y >= WORLD_H) return BLOCK.BEDROCK;
  return world.tiles[idx(x, y)];
}

/** The Forest Stone, or the ground right under it: nothing changes either one. */
export function isFixed(world, x, y) {
  y = Math.floor(y);
  if (y < 0 || y >= WORLD_H) return false;
  const here = world.tiles[idx(x, y)];
  if (isForestStone(here)) return true;
  // Under one of its three bottom cells. A hole an older copy of the game left
  // there can still be filled.
  const above = y > 0 ? world.tiles[idx(x, y - 1)] - BLOCK.FOREST_STONE : -1;
  return above >= STONE_CELLS - 3 && above < STONE_CELLS && !!BLOCK_META[here]?.solid;
}

export function setTile(world, x, y, id, opts) {
  y = Math.floor(y);
  if (y < 0 || y >= WORLD_H) return false;
  const i = idx(x, y);
  if (world.tiles[i] === BLOCK.BEDROCK && id !== BLOCK.BEDROCK) return false;
  if (world.tiles[i] !== id && isFixed(world, x, y)) return false;
  // The magma slab used to be write-protected below MAGMA_Y, which made it a
  // permanent floor. It is a liquid now: it reflows into anything you clear, so
  // the slab defends itself without a special case, and quenching it with water
  // has to be allowed to write stone here.
  if (world.tiles[i] === id) return true;
  const was = world.tiles[i];
  // Half a wide bed never goes without the other. `keepPair` is for writing both.
  const bed = !(opts && opts.keepPair) && (isBed(was) || isBedFoot(was)) ? bedPair(world, x, y) : null;
  world.tiles[i] = id;
  forgetTrees(world, x, y);
  // Which way a chair or bed faced goes with it.
  const turned = world.meta && world.meta.turned;
  if (turned) delete turned[tileKey(wrapX(x), y)];
  // A trap door's open mark goes with it, however it was replaced; a new one is shut.
  if ((isTrapDoor(was) || isTrapDoor(id)) && world.meta && world.meta.openDoors) delete world.meta.openDoors[tileKey(wrapX(x), y)];
  if (bed) setTile(world, wrapX(x) === bed.x ? bed.fx : bed.x, y, BLOCK.AIR, { ...opts, keepPair: true });
  if (!opts || !opts.silent) markLightDirty(world, wrapX(x), y);
  // Any tile change can start or stop a flow — wake the neighbourhood.
  if (isLiquid(id) || isLiquid(was) || was === BLOCK.AIR || id === BLOCK.AIR) {
    scheduleCell(world, wrapX(x), y);
  }
  return true;
}

/**
 * The wide bed at (x, y), given either half: { x (head), fx (foot), y, id (the
 * head's), left (head on the right) }. Null for anything else, and for a small
 * bed. Both halves carry the same meta.turned mark, so a foot points at one
 * head and no other, and a small bed beside it never claims it.
 */
export function bedPair(world, x, y) {
  y = Math.floor(y);
  const id = getTile(world, x, y);
  const head = isBed(id);
  if (!head && !isBedFoot(id)) return null;
  const turned = (world.meta && world.meta.turned) || {};
  const left = !!turned[tileKey(wrapX(x), y)];
  const other = wrapX(x + (head ? 1 : -1) * (left ? -1 : 1));
  if (getTile(world, other, y) !== (head ? footOf(id) : headOf(id)) || !!turned[tileKey(other, y)] !== left) return null;
  return head ? { x: wrapX(x), fx: other, y, id, left } : { x: other, fx: wrapX(x), y, id: headOf(id), left };
}

export function getWall(world, x, y) {
  y = Math.floor(y);
  if (!world.walls || y < 0 || y >= WORLD_H) return 0;
  return world.walls[idx(Math.floor(x), y)];
}

export function setWall(world, x, y, kind) {
  y = Math.floor(y);
  if (!world.walls || y < 0 || y >= WORLD_H) return;
  world.walls[idx(Math.floor(x), y)] = kind;
  forgetTrees(world, Math.floor(x), y);
}

export function markLightDirty(world, x, y) {
  world.dirtyLight = true;
  if (!world.lightDirtyCols) world.lightDirtyCols = new Set();
  const r = LIGHT_RADIUS;
  for (let dx = -r; dx <= r; dx++) {
    world.lightDirtyCols.add(wrapX(x + dx));
  }
}

/**
 * The bottom tile of the door at (x, y), given either half, or null.
 * The bottom half owns the open/closed state so both halves always agree.
 */
export function doorBase(world, x, y) {
  const t = getTile(world, x, y);
  // A Fence Gate is a door one tile high.
  if (oakOf(t) === BLOCK.DOOR || isGate(t) || isTrapDoor(t)) return { x: wrapX(x), y };
  if (oakOf(t) === BLOCK.DOOR_TOP) return { x: wrapX(x), y: y + 1 };
  return null;
}

export function isDoorTileOpen(world, x, y) {
  const base = doorBase(world, x, y);
  if (!base) return false;
  const meta = world.meta;
  return !!(meta && meta.openDoors && meta.openDoors[tileKey(base.x, base.y)]);
}

export function isSolid(world, x, y) {
  const t = getTile(world, x, y);
  // Open doors are walkable — both halves, or the player's head clips the top.
  if ((oakOf(t) === BLOCK.DOOR || oakOf(t) === BLOCK.DOOR_TOP || isGate(t) || isTrapDoor(t)) && isDoorTileOpen(world, x, y)) {
    return false;
  }
  const m = BLOCK_META[t];
  return !!(m && m.solid);
}

/**
 * Sand and snow fall only where something disturbed them.
 *
 * Gravity used to be swept in a radius around the player every quarter second,
 * which meant naturally-generated sand lying over a cave collapsed the moment a
 * player came near — nobody touched it, and simply flying past rearranged the
 * landscape. Disturbances are queued instead, so untouched terrain stays exactly
 * as the world generator left it.
 */
export function scheduleGravity(world, x, y) {
  if (y < 0 || y >= WORLD_H) return;
  if (!world.gravityCells) world.gravityCells = new Set();
  world.gravityCells.add(idx(wrapX(x), Math.floor(y)));
}

/**
 * Queue every gravity block around a change. Called where a tile was mined,
 * placed, or blown out — the radius covers the loose column above the hole.
 */
export function scheduleGravityNear(world, cx, cy, radius) {
  radius = radius == null ? 8 : radius;
  const y0 = Math.max(1, Math.floor(cy) - radius);
  const y1 = Math.min(WORLD_H - 2, Math.floor(cy) + radius);
  for (let y = y0; y <= y1; y++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = wrapX(Math.floor(cx) + dx);
      if (isGravityBlock(getTile(world, x, y))) scheduleGravity(world, x, y);
    }
  }
}

/**
 * Step every queued gravity block down by one. A block that moves re-queues
 * itself and the cell above it, so a column keeps falling across ticks and the
 * queue drains to empty once everything has settled.
 *
 * Returns the number of blocks that fell; the cells they left go in `vacated`.
 */
export function tickGravity(world, vacated) {
  const q = world.gravityCells;
  if (!q || !q.size) return 0;
  // Bottom-up: the lowest block moves first, so a stacked column collapses
  // without a block trying to enter a cell its neighbour has not yet left.
  const cells = Array.from(q).sort((a, b) => b - a);
  q.clear();

  let moved = 0;
  for (const c of cells) {
    const x = c % WORLD_W;
    const y = Math.floor(c / WORLD_W);
    const id = getTile(world, x, y);
    if (!isGravityBlock(id) || isFixed(world, x, y)) continue;
    const below = getTile(world, x, y + 1);
    if (below !== BLOCK.AIR && below !== BLOCK.WATER) continue;

    world.tiles[idx(x, y)] = below === BLOCK.WATER ? BLOCK.WATER : BLOCK.AIR;
    world.tiles[idx(x, y + 1)] = id;
    forgetTrees(world, x, y);
    forgetTrees(world, x, y + 1);
    markLightDirty(world, x, y);
    markLightDirty(world, x, y + 1);
    // Gravity writes tiles directly rather than through setTile, so it has to
    // wake the liquid sim itself — otherwise sand dropping through a puddle
    // leaves a hole the water never fills.
    scheduleCell(world, x, y);
    scheduleCell(world, x, y + 1);
    moved++;
    if (vacated) vacated.push({ x, y });

    // Keep falling next tick, and let whatever sat on top follow it down.
    scheduleGravity(world, x, y + 1);
    scheduleGravity(world, x, y - 1);
  }
  return moved;
}

/**
 * Local sand/snow gravity near a column, applied immediately.
 * Returns number of blocks that fell.
 *
 * Prefer `scheduleGravityNear` — this runs a whole radius in one pass and is
 * kept for callers that need an instant settle (world gen, prefabs, tests).
 */
export function tickGravityNear(world, cx, cy, radius) {
  radius = radius == null ? 10 : radius;
  let moved = 0;
  // Bottom-up so cascades work in one pass
  const y0 = Math.max(1, Math.floor(cy) - radius);
  const y1 = Math.min(WORLD_H - 2, Math.floor(cy) + radius);
  for (let y = y1; y >= y0; y--) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = wrapX(Math.floor(cx) + dx);
      const id = getTile(world, x, y);
      if (!isGravityBlock(id) || isFixed(world, x, y)) continue;
      const below = getTile(world, x, y + 1);
      if (below === BLOCK.AIR || below === BLOCK.WATER) {
        // Fall one step
        world.tiles[idx(x, y)] = below === BLOCK.WATER ? BLOCK.WATER : BLOCK.AIR;
        world.tiles[idx(x, y + 1)] = id;
        forgetTrees(world, x, y);
        forgetTrees(world, x, y + 1);
        markLightDirty(world, x, y);
        markLightDirty(world, x, y + 1);
        // Gravity writes tiles directly rather than through setTile, so it has
        // to wake the liquid sim itself — otherwise sand dropping through a
        // puddle leaves a hole the water never fills.
        scheduleCell(world, x, y);
        scheduleCell(world, x, y + 1);
        moved++;
      }
    }
  }
  return moved;
}

export function biomeNameAt(world, x) {
  const b = world.biome[wrapX(Math.floor(x))];
  return (BIOME_NAMES && BIOME_NAMES[b]) || 'Wilds';
}

export function isClimbable(world, x, y) {
  const t = getTile(world, x, y);
  if (isHatchLadder(world, x, y)) return true;
  return !!(BLOCK_META[t] && BLOCK_META[t].climb);
}

/** An open trap door with a ladder or vine over or under it, which is climbed through. */
export function isHatchLadder(world, x, y) {
  if (!isTrapDoor(getTile(world, x, y)) || !isDoorTileOpen(world, x, y)) return false;
  return [y - 1, y + 1].some((row) => !!BLOCK_META[getTile(world, x, row)]?.climb);
}

/** Ground, ore, water and the molten floor, column by column from x0 to x1. */
function columnFiller(world, rng, seed) {
  const w = WORLD_W;
  const { tiles, surface: ground, land } = world;
  // Noise is taken by rows of a 128 world, so ore and caves lie the same way
  // under the ground of a taller one.
  const ore = noiseField2D(seed + 50, 6, w, WORLD_H - ROW_DROP);
  // A lake and its banks are floored with sand, or here and there with clay.
  const shore = (x) => {
    for (let d = -2; d <= 2; d++) if (land.water[wrapX(x + d)]) return true;
    return false;
  };
  const bare = noiseField2D(seed + 60, 7, w, WORLD_H - ROW_DROP);
  return (x) => {
    const surface = ground[x];
    const bio = world.biome[x];
    const sandy = bio === 1;
    const beach = shore(x) || inOcean(world, x, BEACH);
    // The top of an island is green.
    const green = surface <= SEA_TOP - 3 && inOcean(world, x);
    const wet = land.water[x];
    const snowy = !sandy && (bio === 2 || surface <= SNOW_LINE);
    for (let y = 0, i = x; y < WORLD_H; y++, i += w) {
      let id = BLOCK.AIR;
      if (y >= WORLD_H - 2) {
        id = BLOCK.BEDROCK;
      } else if (y === MAGMA_Y) {
        // One hardened layer caps the molten rock beneath it.
        id = BLOCK.MAGMA;
      } else if (y > MAGMA_Y) {
        id = BLOCK.LAVA;
      } else if (y > surface) {
        const depth = y - surface;
        if (green && depth === 1) {
          id = BLOCK.GRASS;
        } else if (beach && depth < 3) {
          id = bare(x, 0) > 0.66 ? BLOCK.CLAY : BLOCK.SAND;
        } else if (depth === 1) {
          id = sandy ? BLOCK.SAND : snowy ? BLOCK.SNOW
            : surface <= ROCK_LINE && bare(x, y - ROW_DROP) > 0.6 ? BLOCK.STONE : bio === BAMBOO_BIOME ? BLOCK.MOSS : BLOCK.GRASS;
        } else if (depth < 5 + (sandy ? 3 : 0)) {
          id = sandy ? BLOCK.SAND : BLOCK.DIRT;
          if (!sandy && depth > 2 && rng() < 0.08) id = BLOCK.CLAY;
        } else {
          id = BLOCK.STONE;
          if (depth > 10) {
            const oreN = ore(x, y - ROW_DROP);
            if (oreN > 0.78 && rng() < ORE.coal) id = BLOCK.COAL;
            else if (depth > 18 && oreN > 0.82 && rng() < ORE.copper) id = BLOCK.COPPER;
            else if (depth > 28 && oreN > 0.86 && rng() < ORE.iron) id = BLOCK.IRON;
            else if (depth > 40 && oreN > 0.9 && rng() < ORE.gold) id = BLOCK.GOLD;
          }
        }
      } else if (wet && y >= wet) {
        id = BLOCK.WATER;
      }
      tiles[i] = id;
    }
  };
}

/** Share of the likely rock that turns out to be each ore. */
const ORE = { coal: 0.365, copper: 0.234, iron: 0.172, gold: 0.105 };

function caveCarver(world, seed) {
  const w = WORLD_W;
  const { tiles } = world;
  const big = noiseField2D(seed + 200, 10, w, WORLD_H - ROW_DROP);
  const small = noiseField2D(seed + 300, 5, w, WORLD_H - ROW_DROP);
  return (x) => {
    // Nothing within 6 rows of the ground is carved, or 10 of a sea's bed.
    const roof = inOcean(world, x, BEACH + 1) ? 11 : 7;
    for (let y = Math.max(SURFACE_Y + 4, world.surface[x] + roof); y < MAGMA_Y - 2; y++) {
      const i = x + y * w;
      const t = tiles[i];
      if (t === BLOCK.BEDROCK || t === BLOCK.LAVA || t === BLOCK.MAGMA || t === BLOCK.AIR || t === BLOCK.WATER) continue;
      if (big(x, y - ROW_DROP) > 0.58 && small(x, y - ROW_DROP) > 0.42) tiles[i] = BLOCK.AIR;
    }
  };
}

/** Columns worked between two chances to stop and let the screen paint. */
const RUN = 32;

/**
 * Every step of making a world, stopping often to say how far it has got. Both
 * ways of making one run exactly this, so they give the same world.
 */
function* buildWorld(world, additions) {
  const { seed } = world;
  const rng = makeRng(seed);
  world.land = planLand(world);
  world.meta.land = 2;
  // The plan of the land is not saved, so where the seas are is.
  if (world.land.oceans.length) world.meta.seas = world.land.oceans.map(o => [o.x, o.half]);
  // Explored ground is recorded from its first day; see additions.js.
  world.meta.tracked = 1;
  yield 0.08;

  const fill = columnFiller(world, rng, seed);
  for (let x = 0; x < WORLD_W; x++) {
    fill(x);
    if (x % RUN === RUN - 1) yield 0.08 + 0.47 * ((x + 1) / WORLD_W);
  }
  const carve = caveCarver(world, seed);
  for (let x = 0; x < WORLD_W; x++) {
    carve(x);
    if (x % RUN === RUN - 1) yield 0.55 + 0.17 * ((x + 1) / WORLD_W);
  }
  carveUnderground(world);
  // After the caves, so that none is ever dug out of one.
  buildMountains(world);
  yield 0.76;
  plantTrees(world);
  yield 0.82;
  ensureSpawn(world, Math.floor(WORLD_W / 2));
  plantByStart(world);
  placeVillages(world);
  yield 0.87;
  placeTreasure(world);
  furnishOceans(world);
  if (additions.length) applyAdditions(world, additions, { fresh: true });
  yield 0.9;
  recomputeSkyLight(world);
  yield 0.94;
  floodLightAll(world);
  world.dirtyLight = false;
  world.lightDirtyCols = null;
}

/**
 * Generate a full wrapping world. Optional onProgress(0..1) for UI.
 */
export function generateWorld(seed, onProgress, additions = ADDITIONS) {
  const world = makeWorld(seed | 0);
  const report = typeof onProgress === 'function' ? onProgress : function () {};
  for (const p of buildWorld(world, additions)) report(p);
  report(1);
  return world;
}

/** Longest run of world making between two chances to paint. */
const WORK_MS = 14;

export function _yieldFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });
}

/**
 * Same as generateWorld but yields between strips so the progress UI can paint
 * (important for Epic 16k on slower devices).
 */
export async function generateWorldAsync(seed, onProgress, additions = ADDITIONS) {
  // For small maps, sync path is fine
  if (WORLD_W <= 2048) {
    return generateWorld(seed, onProgress, additions);
  }

  const world = makeWorld(seed | 0);
  const report = typeof onProgress === 'function' ? onProgress : function () {};
  // Work for a few frames' worth of time, then let the progress bar paint.
  let since = performance.now();
  for (const p of buildWorld(world, additions)) {
    if (performance.now() - since < WORK_MS) continue;
    report(p);
    await _yieldFrame();
    since = performance.now();
  }
  report(1);
  return world;
}

export function ensureSpawn(world, sx) {
  const surface = world.surface[wrapX(sx)];
  clearSpawnTrees(world, sx);
  for (let y = 0; y <= surface; y++) {
    if (getTile(world, sx, y) !== BLOCK.WATER) {
      world.tiles[idx(sx, y)] = BLOCK.AIR;
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    world.tiles[idx(sx + dx, surface + 1)] = BLOCK.GRASS;
    world.tiles[idx(sx + dx, surface)] = BLOCK.AIR;
    if (surface - 1 > SKY_LIMIT) world.tiles[idx(sx + dx, surface - 1)] = BLOCK.AIR;
  }
}

/**
 * Remove whole trees rooted where the player starts. Clearing only the bottom
 * of a trunk left the rest of the tree hanging in the air.
 */
function clearSpawnTrees(world, sx) {
  const trunkIn = (x) => {
    const base = world.surface[wrapX(x)] + 2;
    for (let y = 0; y < base; y++) if (isLog(getTile(world, x, y))) return true;
    return false;
  };
  const doomed = [];
  const kept = [];
  for (let dx = -8; dx <= 8; dx++) {
    if (trunkIn(sx + dx)) (Math.abs(dx) <= 2 ? doomed : kept).push(dx);
  }
  for (const t of doomed) {
    for (let dx = t - 4; dx <= t + 4; dx++) {
      // Leaves shared with a tree that stays belong to whichever trunk is nearer.
      const mine = !kept.some(k => Math.abs(k - dx) < Math.abs(t - dx));
      const base = world.surface[wrapX(sx + dx)] + 2;
      for (let y = 0; y < base; y++) {
        const id = getTile(world, sx + dx, y);
        if ((isLog(id) && dx === t) || (isLeaves(id) && mine)) {
          world.tiles[idx(sx + dx, y)] = BLOCK.AIR;
        }
      }
    }
  }
}

export function isLightTransparent(t) {
  return t === BLOCK.AIR || t === BLOCK.WATER || oakOf(t) === BLOCK.LADDER
    || t === BLOCK.TORCH || t === BLOCK.LANTERN || isLeaves(t) || isGlass(t)
    || t === BLOCK.HEART_CRYSTAL || isThin(t) || isFence(t) || isGate(t)
    || isPortal(t) || isCrop(t);
}

export function emitLight(t) {
  const m = BLOCK_META[t];
  if (m && m.light) return m.light;
  if (t === BLOCK.LAVA) return 12;
  return 0;
}

let _kinds = null;
/**
 * What light asks of a block, looked up once per kind: asking it afresh for
 * every cell was most of the hitch after digging. An id past the tables is
 * neither clear nor in the way, as when asked outright.
 */
function lightKinds() {
  if (_kinds) return _kinds;
  const clear = new Uint8Array(BLOCK_TABLE_SIZE);
  const dim = new Uint8Array(BLOCK_TABLE_SIZE);
  const emit = new Uint8Array(BLOCK_TABLE_SIZE);
  const glow = new Uint8Array(BLOCK_TABLE_SIZE);
  /** Takes light in but hands none on. */
  const stop = new Uint8Array(BLOCK_TABLE_SIZE);
  glow[BLOCK.WATER] = WATER_GLOW;
  for (let t = 0; t < BLOCK_TABLE_SIZE; t++) {
    clear[t] = isLightTransparent(t) ? 1 : 0;
    dim[t] = isLeaves(t) ? 2 : t === BLOCK.WATER ? 1 : 0;
    emit[t] = emitLight(t);
    stop[t] = lightBlocksPropagation(t) && !emit[t] ? 1 : 0;
  }
  return (_kinds = { clear, dim, emit, glow, stop });
}

/** Full-column sky light for whole world (gen / load). O(W×H), one pass. */
export function recomputeSkyLight(world) {
  const L = world.light;
  const T = world.tiles;
  const w = WORLD_W;
  const { clear, dim, emit, glow } = lightKinds();
  const sky = new Uint8Array(w).fill(15);
  for (let y = 0, i = 0; y < WORLD_H; y++) {
    for (let x = 0; x < w; x++, i++) {
      const t = T[i];
      let s = !clear[t] ? 0 : sky[x] > dim[t] ? sky[x] - dim[t] : 0;
      // Water never takes the sky's light under its glow.
      if (s < glow[t]) s = sky[x] < glow[t] ? sky[x] : glow[t];
      sky[x] = s;
      L[i] = s > emit[t] ? s : emit[t];
    }
  }
}

/** recomputeSkyLight for the one column. */
export function fillSkyColumn(world, x) {
  const L = world.light;
  const T = world.tiles;
  const w = WORLD_W;
  const { clear, dim, emit, glow } = lightKinds();
  let sky = 15;
  for (let y = 0, i = wrapX(x); y < WORLD_H; y++, i += w) {
    const t = T[i];
    let s = !clear[t] ? 0 : sky > dim[t] ? sky - dim[t] : 0;
    if (s < glow[t]) s = sky < glow[t] ? sky : glow[t];
    sky = s;
    const own = emit[t] | 0;
    L[i] = s > own ? s : own;
  }
}

/**
 * Can light travel *through* this tile into neighbors?
 * Solids block propagation (except glass/doors handled as non-blocking where needed).
 */
export function lightBlocksPropagation(t) {
  if (t === BLOCK.AIR || t === BLOCK.WATER || oakOf(t) === BLOCK.LADDER
      || t === BLOCK.TORCH || t === BLOCK.LANTERN || isLeaves(t)
      || t === BLOCK.CAMPFIRE || isCrop(t)) {
    return false;
  }
  // Glass lets light through
  // A fence is only a post and two rails.
  if (isGlass(t) || isThin(t) || isFence(t) || isGate(t)) return false;
  // Open platforms let light past vertically a bit — treat as non-blocking for glow
  if (isPlatform(t)) return false;
  const m = BLOCK_META[t];
  if (m && m.light) return false; // emitters always participate
  if (m && m.solid) return true;
  return false;
}

/**
 * Local light update for dirty columns: sky refill + limited flood.
 * Safe at 16k width because we never scan the whole map on mine/place.
 */
export function flushLight(world) {
  if (!world.dirtyLight && (!world.lightDirtyCols || world.lightDirtyCols.size === 0)) {
    world.dirtyLight = false;
    return;
  }

  let cols;
  if (world.lightDirtyCols && world.lightDirtyCols.size > 0) {
    cols = world.lightDirtyCols;
  } else {
    // Full refresh requested
    recomputeSkyLight(world);
    floodLightAll(world);
    world.dirtyLight = false;
    world.lightDirtyCols = null;
    return;
  }

  // Expand for torch / lantern bleed
  const set = new Set();
  for (const x of cols) {
    for (let d = -LIGHT_RADIUS; d <= LIGHT_RADIUS; d++) set.add(wrapX(x + d));
  }

  for (const x of set) fillSkyColumn(world, x);

  // Multi-pass flood only inside the dirty column set
  floodLightColumns(world, Array.from(set), LIGHT_RADIUS);

  world.lightDirtyCols = null;
  world.dirtyLight = false;
}

/**
 * Flood light through air; solid walls can *receive* light (so faces brighten)
 * but do not re-transmit it (except emitters / transparent).
 *
 * Column by column in the list's order, top down, each cell taking its
 * brightest neighbour less one. With only `passes` rounds the order shows in
 * the result, so the order is not to be changed.
 */
export function floodLightColumns(world, list, passes) {
  const L = world.light;
  const T = world.tiles;
  const w = WORLD_W;
  const { emit, stop } = lightKinds();
  passes = passes || LIGHT_RADIUS;
  // A column can only change again after it, or one beside it, has: count the
  // columns as they are gone through and note when each was last brightened.
  const brightened = new Int32Array(w);
  const looked = new Int32Array(list.length);
  let turn = 0;
  for (let pass = 0; pass < passes; pass++) {
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const x = wrapX(list[i]);
      const left = x ? x - 1 : w - 1;
      const right = x < w - 1 ? x + 1 : 0;
      const since = looked[i];
      if (pass && brightened[left] < since && brightened[x] < since && brightened[right] < since) continue;
      looked[i] = ++turn;
      for (let y = 1, p = w + x; y < WORLD_H - 1; y++, p += w) {
        const cur = L[p];
        const own = emit[T[p]] | 0;
        // Open sky and the like: no neighbour can add to it.
        if (cur >= 14 && own <= cur) continue;
        let n = 0;
        let q = p - x + left;
        if (L[q] > n && !stop[T[q]]) n = L[q];
        q = p - x + right;
        if (L[q] > n && !stop[T[q]]) n = L[q];
        q = p - w;
        if (L[q] > n && !stop[T[q]]) n = L[q];
        q = p + w;
        if (L[q] > n && !stop[T[q]]) n = L[q];
        const next = Math.max(cur, n - 1, own);
        if (next > cur) {
          L[p] = next;
          brightened[x] = turn;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
}

/**
 * Spread light over the whole map, on top of the sky fill, until nothing can get
 * brighter. Brightest cells go first, so light runs as far left and up as it does
 * right and down, and each cell is settled once. Same rules as floodLightColumns.
 */
export function floodLightAll(world) {
  const L = world.light;
  const T = world.tiles;
  const w = WORLD_W;
  const end = w * WORLD_H;
  const { stop } = lightKinds();
  const queue = [];
  for (let v = 0; v < 16; v++) queue.push([]);

  // Start only from cells with a neighbour they can still brighten.
  for (let y = 0, i = 0; y < WORLD_H; y++) {
    for (let x = 0; x < w; x++, i++) {
      const v = L[i];
      if (v < 2 || stop[T[i]]) continue;
      const low = v - 1;
      if (L[x ? i - 1 : i + w - 1] < low || L[x < w - 1 ? i + 1 : i - x] < low
          || (y > 0 && L[i - w] < low) || (y < WORLD_H - 1 && L[i + w] < low)) {
        queue[v].push(i);
      }
    }
  }

  let v = 0;
  const spread = (n) => {
    // The top and bottom rows keep what the sky fill gave them.
    if (n < w || n >= end - w || L[n] >= v - 1) return;
    L[n] = v - 1;
    if (!stop[T[n]]) queue[v - 1].push(n);
  };
  for (v = 15; v > 1; v--) {
    for (const i of queue[v]) {
      const x = i % w;
      spread(x ? i - 1 : i + w - 1);
      spread(x < w - 1 ? i + 1 : i - x);
      spread(i - w);
      spread(i + w);
    }
  }
}

/** Back-compat name used by game loop / load. */
export function recomputeLight(world) {
  if (world.lightDirtyCols && world.lightDirtyCols.size > 0) {
    flushLight(world);
    return;
  }
  recomputeSkyLight(world);
  floodLightAll(world);
  world.dirtyLight = false;
  world.lightDirtyCols = null;
}

export function getLight(world, x, y) {
  y = Math.floor(y);
  if (y < 0) return 15;
  if (y >= WORLD_H) return 0;
  return world.light[idx(x, y)];
}

/**
 * Light used for drawing a tile face: self + brightest adjacent air/emitter,
 * so solid walls next to a torch actually brighten.
 */
export function getRenderLight(world, x, y) {
  // Light Up Caves: drawing only, the rules still see the dark.
  if (world.bright) return 15;
  y = Math.floor(y);
  if (y < 0) return 15;
  if (y >= WORLD_H) return 0;
  let L = getLight(world, x, y);
  L = Math.max(
    L,
    getLight(world, x - 1, y),
    getLight(world, x + 1, y),
    getLight(world, x, y - 1),
    getLight(world, x, y + 1)
  );
  return L;
}

/**
 * Map 0–15 light level → 0–1 brightness for rendering.
 * Very soft falloff so torch pools fade smoothly (no hard light/dark cut).
 */
export function lightToBrightness(level, opts) {
  opts = opts || {};
  const t = Math.max(0, Math.min(15, Number(level) || 0)) / 15;
  const ambient = opts.ambient != null ? opts.ambient : 0.03;
  // smoothstep then ease-out for long soft tail
  const s = t * t * (3 - 2 * t);
  const soft = s * s * (3 - 2 * s); // double smoothstep — very gentle edges
  const mixed = t * 0.25 + s * 0.35 + soft * 0.4;
  return ambient + (1 - ambient) * mixed;
}

/**
 * Bilinear sample of render light at continuous tile coords.
 * Used so cave darkness and block shading blend across tile edges.
 */
export function sampleLight(world, fx, fy) {
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const l00 = getRenderLight(world, x0, y0);
  const l10 = getRenderLight(world, x0 + 1, y0);
  const l01 = getRenderLight(world, x0, y0 + 1);
  const l11 = getRenderLight(world, x0 + 1, y0 + 1);
  return l00 * (1 - tx) * (1 - ty)
    + l10 * tx * (1 - ty)
    + l01 * (1 - tx) * ty
    + l11 * tx * ty;
}

export function wrapDeltaX(from, to) {
  let d = wrapX(to) - wrapX(from);
  if (d > WORLD_W / 2) d -= WORLD_W;
  if (d < -WORLD_W / 2) d += WORLD_W;
  return d;
}

/** [value, count, ...] runs. */
function packRuns(data) {
  const rle = [];
  const n = data.length;
  for (let i = 0; i < n;) {
    const v = data[i];
    const stop = Math.min(n, i + 65535);
    let j = i + 1;
    while (j < stop && data[j] === v) j++;
    rle.push(v, j - i);
    i = j;
  }
  return rle;
}

/** A plain loop: asking each cell through a callback took tens of ms at every save. */
function anyWall(walls) {
  for (let i = 0; i < walls.length; i++) if (walls[i]) return true;
  return false;
}

export function serializeWorld(world) {
  return {
    seed: world.seed,
    w: world.w || WORLD_W,
    h: world.h || WORLD_H,
    rle: packRuns(world.tiles),
    // Left out until a wall is built, so other saves do not grow.
    walls: world.walls && anyWall(world.walls) ? packRuns(world.walls) : undefined,
    surface: Array.from(world.surface),
    biome: Array.from(world.biome),
    meta: world.meta ? serializeMeta(world.meta) : null,
  };
}

export function deserializeWorld(data) {
  if (!data || !data.rle || !data.w || !data.h) return null;
  if (!WORLD_HEIGHTS.includes(data.h)) return null;
  if (!WORLD_SIZE_PRESETS.some(p => p.w === data.w)) return null;
  applyWorldSize(data.w, { height: data.h });
  const world = makeWorld(data.seed);
  let i = 0;
  const need = WORLD_W * WORLD_H;
  for (let k = 0; k < data.rle.length; k += 2) {
    const count = data.rle[k + 1];
    if (!(count > 0)) continue;
    const end = Math.min(need, i + count);
    world.tiles.fill(data.rle[k], i, end);
    i = end;
  }
  if (i !== need) return null;
  if (Array.isArray(data.walls)) {
    let j = 0;
    for (let k = 0; k < data.walls.length; k += 2) {
      const v = data.walls[k];
      const end = Math.min(need, j + data.walls[k + 1]);
      if (WALL_TYPES[v]) world.walls.fill(v, j, end);
      j = end;
    }
  }
  if (data.surface && data.surface.length === WORLD_W) world.surface.set(data.surface);
  if (data.biome && data.biome.length === WORLD_W) world.biome.set(data.biome);
  if (data.meta) {
    world.meta = deserializeMeta(data.meta);
  } else if (!world.meta) {
    world.meta = makeWorldMeta();
  }
  recomputeSkyLight(world);
  floodLightAll(world);
  world.dirtyLight = false;
  return world;
}

/**
 * Planting, growing and picking. Pure.
 *
 * Nothing ticks per crop: each one keeps how far it had grown at a moment on the
 * world clock, and its size now is worked out from the time since.
 */
import { BLOCK, isCrop, isLeaves, isGrassy, isSapling } from '../content/blocks.js';
import { TREES, canopy, saplingKind } from '../world/flora.js';
import { CROPS, cropFor, STAGES, WET_RATE, WATER_REACH } from '../content/crops.js';
import { tileKey } from '../content/items.js';
import { SKY_LIMIT, WORLD_H } from '../core/constants.js';
import { getTile, setTile, wrapX, wrapDeltaX } from '../world/index.js';
import { addItem } from '../inventory/inventory.js';

const isSoil = (id) => isGrassy(id) || id === BLOCK.DIRT;

export function advanceClock(world, secs) {
  if (world.meta && secs > 0) world.meta.clock = (world.meta.clock || 0) + secs;
}

function watered(world, x, y) {
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -WATER_REACH; dx <= WATER_REACH; dx++) {
      if (getTile(world, x + dx, y + dy) === BLOCK.WATER) return 1;
    }
  }
  return 0;
}

/** Where a seed tapped at (tx, ty) would go: that cell, or above tapped soil. */
export function plantSpot(world, tx, ty) {
  const x = wrapX(Math.floor(tx));
  let y = Math.floor(ty);
  if (isSoil(getTile(world, x, y))) y -= 1;
  if (y < SKY_LIMIT || getTile(world, x, y) !== BLOCK.AIR || !isSoil(getTile(world, x, y + 1))) return null;
  return { x, y };
}

/** Put a seed in at a spot from plantSpot. */
export function plant(world, x, y, seed) {
  const id = cropFor(seed);
  const spot = id && plantSpot(world, x, y);
  if (!spot) return false;
  setTile(world, spot.x, spot.y, id);
  if (!world.meta.crops) world.meta.crops = Object.create(null);
  world.meta.crops[tileKey(spot.x, spot.y)] = [0, world.meta.clock || 0, watered(world, spot.x, spot.y)];
  return true;
}

function grown(world, x, y) {
  const e = world.meta && world.meta.crops && world.meta.crops[tileKey(x, y)];
  if (!e) return 0;
  return e[0] + Math.max(0, (world.meta.clock || 0) - e[1]) * (e[2] ? WET_RATE : 1);
}

/** 0..STAGES-1, the last being ripe. Reads only, so drawing may ask. */
export function cropStage(world, x, y) {
  const crop = CROPS[getTile(world, x, y)];
  if (!crop) return 0;
  return Math.min(STAGES - 1, Math.floor(grown(world, x, y) * (STAGES - 1) / crop.secs));
}

export const isRipe = (world, x, y) => cropStage(world, x, y) === STAGES - 1;

function clearCrop(world, x, y) {
  setTile(world, x, y, BLOCK.AIR);
  delete world.meta.crops[tileKey(x, y)];
}

/** What a picked ripe crop, plus `extra` of its own seed, comes to. */
const yieldOf = (crop, extra) => crop.gives.map(([id, n]) => [id, id === crop.seed ? n + extra : n]);

/**
 * Pick a ripe crop and plant one seed again. All of it goes in the bag or none
 * is picked.
 * @returns {{ok:boolean, got?:Array, why?:string}}
 */
export function harvest(inv, world, x, y) {
  const crop = CROPS[getTile(world, x, y)];
  if (!crop || !crop.gives || !isRipe(world, x, y)) return { ok: false, why: 'Not ready yet' };
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  const trial = { ...inv, hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  for (const [id, n] of crop.gives) {
    if (addItem(trial, id, n) !== 0) return { ok: false, why: 'Your bag is full' };
  }
  inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
  inv.bag.splice(0, inv.bag.length, ...trial.bag);
  world.meta.crops[tileKey(x, y)] = [0, world.meta.clock || 0, watered(world, x, y)];
  return { ok: true, got: crop.gives };
}

/**
 * Take a crop out of the ground (dug up, or its soil went).
 * Returns what falls: the seed planted, and the pickings if it was ripe.
 */
export function uproot(world, x, y, was) {
  const id = was == null ? getTile(world, x, y) : was;
  const crop = CROPS[id];
  if (!crop) return [];
  // A dug crop's tile is already air, so ripeness is read from the entry.
  const ripe = grown(world, x, y) >= crop.secs;
  if (world.meta.crops) delete world.meta.crops[tileKey(x, y)];
  if (getTile(world, x, y) === id) setTile(world, x, y, BLOCK.AIR);
  return ripe && crop.gives ? yieldOf(crop, 1) : [[crop.seed, 1]];
}

/** Turn a ripe sapling into a tree. False while something is in the way. */
function growTree(world, x, y) {
  const roll = x * 7 + y * 3;
  // Older land keeps growing the one tree it has always had.
  const planted = getTile(world, x, y);
  const kind = planted === BLOCK.PINE_SAPLING ? 'pine' : planted === BLOCK.SPRUCE_SAPLING ? 'spruce'
    : world.meta.land ? saplingKind(world, wrapX(x), roll) : 'oak';
  const { trunk: [lo, hi], leaf, rows, log = BLOCK.WOOD } = TREES[kind];
  const trunk = lo + (roll % (hi - lo + 1));
  const top = y + 1 - trunk;
  if (top + rows[0][0] <= SKY_LIMIT) return false;
  for (let ty = top; ty <= y; ty++) {
    const id = getTile(world, x, ty);
    if (ty !== y && id !== BLOCK.AIR && !isLeaves(id)) return false;
  }
  delete world.meta.crops[tileKey(x, y)];
  for (let ty = y; ty > y - trunk; ty--) setTile(world, x, ty, log);
  for (const [dx, dy] of canopy(kind)) {
    if (top + dy < WORLD_H && getTile(world, x + dx, top + dy) === BLOCK.AIR) setTile(world, x + dx, top + dy, leaf);
  }
  return true;
}

/** Give every crop near px `secs` more seconds of growth. */
export function hurryCrops(world, px, secs) {
  const crops = world.meta && world.meta.crops;
  for (const key in crops) {
    if (Math.abs(wrapDeltaX(px, Number(key.split(',')[0]))) <= TEND_REACH) crops[key][0] += secs;
  }
}

/** How far round him crops are looked after. */
export const TEND_REACH = 48;

/**
 * Look over the crops near (px): note water added or taken away, grow ripe
 * saplings, and pop any whose soil has gone.
 * @returns {{x:number, y:number, drops:Array}[]} what popped out
 */
export function tendCrops(world, px, dry = false) {
  const crops = world.meta && world.meta.crops;
  const popped = [];
  if (!crops) return popped;
  for (const key in crops) {
    const [x, y] = key.split(',').map(Number);
    if (Math.abs(wrapDeltaX(px, x)) > TEND_REACH) continue;
    const id = getTile(world, x, y);
    if (!isCrop(id)) { delete crops[key]; continue; }
    if (!isSoil(getTile(world, x, y + 1))) {
      popped.push({ x, y, drops: uproot(world, x, y) });
      continue;
    }
    const wet = dry ? 0 : watered(world, x, y);
    if (wet !== crops[key][2]) crops[key] = [grown(world, x, y), world.meta.clock || 0, wet];
    if (isSapling(id) && isRipe(world, x, y)) growTree(world, x, y);
  }
  return popped;
}

/** A fixed number 0..99 for a cell, so the same grass is tall every visit. */
function cellRoll(world, x, y) {
  let h = Math.imul(wrapX(x) + 1, 374761393) ^ Math.imul(y + 7, 668265263) ^ (world.seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}

/** Tall grass: a tuft standing on a grass block. It costs the world nothing. */
export function hasTuft(world, x, y) {
  return getTile(world, x, y) === BLOCK.GRASS && getTile(world, x, y - 1) === BLOCK.AIR
    && cellRoll(world, x, y) < 24;
}

/**
 * Seeds that fall from a grass block or leaves. Call before the block at (x, y)
 * is forgotten: `id` is what was broken there, `tall` whether it wore a tuft.
 */
export function seedDrops(id, tall, rng = Math.random) {
  if (id === BLOCK.GRASS) {
    if (!tall && rng() >= 0.08) return [];
    const r = rng();
    return [r < 0.45 ? 'seed_wheat' : r < 0.85 ? 'seed_carrot' : 'seed_pumpkin'];
  }
  if (isLeaves(id)) {
    const r = rng();
    const own = id === BLOCK.PINE_LEAVES ? 'sapling_pine'
      : id === BLOCK.SPRUCE_LEAVES || id === BLOCK.SNOWY_SPRUCE_LEAVES ? 'sapling_spruce' : 'sapling';
    return r < 0.1 ? [own] : r < 0.18 ? ['seed_berry'] : r < 0.2 ? ['seed_pumpkin'] : [];
  }
  return [];
}

/** Whether the grass at (x, y), already dug, had a tuft. */
export function wasTall(world, x, y) {
  return getTile(world, x, y - 1) === BLOCK.AIR && cellRoll(world, x, y) < 24;
}

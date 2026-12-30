import { packVillagers } from './villagers.js';
import { packVillages, unpackVillages } from '../world/villages.js';
import { tileKey } from '../content/items.js';
import { packExplored } from './explored.js';

export function makeWorldMeta() {
  return {
    openDoors: Object.create(null),
    chests: Object.create(null),
    /** tileKey of a treasure chest nobody has opened yet → 1. */
    treasure: Object.create(null),
    milestones: Object.create(null),
    /** item id → 1 for everything ever held. null until first looked at. */
    known: null,
    /** recipe id → 1 newly unlocked, 2 noticed but not yet looked at. */
    fresh: Object.create(null),
    /** tileKey → 'floor'|'ceil'|'left'|'right' — wall torches angle off the mount */
    torchFacing: Object.create(null),
    /** tileKey → 1 for a chair or bed facing left. No entry is the way it is drawn. */
    turned: Object.create(null),
    /** tileKey → 'hang'|'floor' — lanterns hang from ceilings or sit on the ground */
    lanternMode: Object.create(null),
    /** 'x,y' → 1..7 flow level. Sources have no entry, so a settled world
        stores almost nothing here. See js/world/liquid.js. */
    liquid: Object.create(null),
    /** tileKey → the words written on a sign. */
    signText: Object.create(null),
    /** tileKey of a portal's bottom-left cell → { name }. See interact/portals.js. */
    portals: Object.create(null),
    /** tileKey of a crop → [growth banked, clock then, watered]. See interact/farming.js. */
    crops: Object.create(null),
    /** tileKey of a plant pot → the item showing in it. */
    pots: Object.create(null),
    /** Seconds of world time gone by. */
    clock: 0,
    /** Mornings gone by. */
    day: 0,
  };
}

export function isDoorOpen(meta, x, y) {
  return !!meta.openDoors[tileKey(x, y)];
}

export function toggleDoor(meta, x, y) {
  const k = tileKey(x, y);
  meta.openDoors[k] = !meta.openDoors[k];
  return meta.openDoors[k];
}

export function getChest(meta, x, y) {
  const k = tileKey(x, y);
  if (!meta.chests[k]) {
    meta.chests[k] = Array.from({ length: 16 }, () => null);
  }
  return meta.chests[k];
}

export function removeChest(meta, x, y) {
  delete meta.chests[tileKey(x, y)];
  if (meta.treasure) delete meta.treasure[tileKey(x, y)];
  delete meta.openDoors[tileKey(x, y)];
}

/** @param {'floor'|'ceil'|'left'|'right'|'wall'} facing */
export function setTorchFacing(meta, x, y, facing) {
  if (!meta.torchFacing) meta.torchFacing = Object.create(null);
  meta.torchFacing[tileKey(x, y)] = facing || 'floor';
}

export function getTorchFacing(meta, x, y) {
  if (!meta || !meta.torchFacing) return null;
  return meta.torchFacing[tileKey(x, y)] || null;
}

export function clearTorchFacing(meta, x, y) {
  if (meta && meta.torchFacing) delete meta.torchFacing[tileKey(x, y)];
}

export function setTurned(meta, x, y, left) {
  if (!meta.turned) meta.turned = Object.create(null);
  if (left) meta.turned[tileKey(x, y)] = 1;
  else delete meta.turned[tileKey(x, y)];
}

export function getTurned(meta, x, y) {
  return !!(meta && meta.turned && meta.turned[tileKey(x, y)]);
}

/** @param {'hang'|'floor'} mode */
export function setLanternMode(meta, x, y, mode) {
  if (!meta.lanternMode) meta.lanternMode = Object.create(null);
  meta.lanternMode[tileKey(x, y)] = mode === 'floor' ? 'floor' : 'hang';
}

export function getLanternMode(meta, x, y) {
  if (!meta || !meta.lanternMode) return null;
  return meta.lanternMode[tileKey(x, y)] || null;
}

export function clearLanternMode(meta, x, y) {
  if (meta && meta.lanternMode) delete meta.lanternMode[tileKey(x, y)];
}

/** Longest text a sign holds. Long enough for a name, short enough to read. */
export const SIGN_MAX = 48;

export function setSignText(meta, x, y, text) {
  if (!meta.signText) meta.signText = Object.create(null);
  const clean = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, SIGN_MAX);
  if (!clean) delete meta.signText[tileKey(x, y)];
  else meta.signText[tileKey(x, y)] = clean;
  return clean;
}

export function getSignText(meta, x, y) {
  if (!meta || !meta.signText) return '';
  return meta.signText[tileKey(x, y)] || '';
}

export function clearSignText(meta, x, y) {
  if (meta && meta.signText) delete meta.signText[tileKey(x, y)];
}

/** Whole seconds are plenty, and keep a big farm small in the save. */
function packCrops(crops) {
  const out = {};
  for (const k in crops) out[k] = crops[k].map(Math.round);
  return out;
}

/**
 * How far each shrine has been got: { id: { room, done?, best? } }, keeping only
 * that shape and sane numbers. Undefined when there is nothing to keep.
 */
function cleanShrines(shrines) {
  const out = {};
  for (const [id, v] of Object.entries(shrines && typeof shrines === 'object' ? shrines : {})) {
    if (!/^[a-z][a-z0-9]{0,23}$/.test(id) || !v || !Number.isInteger(v.room) || v.room < 0 || v.room > 99) continue;
    const kept = { room: v.room };
    if (v.done) kept.done = 1;
    if (Number.isFinite(v.best) && v.best > 0 && v.best < 1e7) kept.best = v.best;
    out[id] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Where the seas lie, as [middle column, half width], keeping sane numbers. Undefined when none. */
function cleanSeas(seas) {
  if (!Array.isArray(seas)) return undefined;
  const sane = (s) => Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && s[0] >= 0 && s[0] < 65536
    && Number.isInteger(s[1]) && s[1] > 0 && s[1] <= 1000;
  const out = seas.slice(0, 16).filter(sane).map(s => [s[0], s[1]]);
  return out.length ? out : undefined;
}

export function serializeMeta(meta) {
  return {
    openDoors: Object.assign({}, meta.openDoors),
    chests: Object.assign({}, meta.chests),
    // Left out when there is none, so older saves are written back unchanged.
    treasure: Object.keys(meta.treasure || {}).length ? Object.assign({}, meta.treasure) : undefined,
    milestones: Object.assign({}, meta.milestones || {}),
    torchFacing: Object.assign({}, meta.torchFacing || {}),
    // Left out when nothing is turned, so older saves are written back unchanged.
    turned: Object.keys(meta.turned || {}).length ? Object.assign({}, meta.turned) : undefined,
    lanternMode: Object.assign({}, meta.lanternMode || {}),
    // Oak logs he placed himself; left out when there are none.
    placedLogs: Object.keys(meta.placedLogs || {}).length ? Object.assign({}, meta.placedLogs) : undefined,
    liquid: Object.assign({}, meta.liquid || {}),
    signText: Object.assign({}, meta.signText || {}),
    portals: Object.assign({}, meta.portals || {}),
    crops: packCrops(meta.crops),
    pots: Object.keys(meta.pots || {}).length ? Object.assign({}, meta.pots) : undefined,
    clock: Math.round(meta.clock || 0),
    // Left out until the first morning, so older saves are written back unchanged.
    day: meta.day || undefined,
    // Only a new world still waiting for its first dusk has this.
    duskHint: meta.duskHint ? 1 : undefined,
    guide: meta.guide ? { ...meta.guide, done: [...meta.guide.done] } : undefined,
    beenDeep: meta.beenDeep ? 1 : undefined,
    // He has been told what a chair is for.
    sat: meta.sat ? 1 : undefined,
    // Only newer land has this; saplings there grow the tree that suits the place.
    land: meta.land || undefined,
    known: meta.known ? Object.assign({}, meta.known) : undefined,
    villagers: packVillagers(meta.villagers),
    villages: packVillages(meta.villages),
    // Where he has been, for the big map. Older saves have none.
    explored: packExplored(meta.explored),
    fresh: Object.assign({}, meta.fresh || {}),
    // Recorded from its first day, and which additions it has (world/additions.js).
    // Both left out of saves that have neither.
    tracked: meta.tracked ? 1 : undefined,
    added: meta.added && Object.keys(meta.added).length ? { ...meta.added } : undefined,
    shrines: cleanShrines(meta.shrines),
    // Only a world made with seas has these.
    seas: cleanSeas(meta.seas),
  };
}

export function deserializeMeta(data) {
  const meta = makeWorldMeta();
  if (!data) return meta;
  if (data.openDoors) meta.openDoors = Object.assign(Object.create(null), data.openDoors);
  if (data.chests) meta.chests = Object.assign(Object.create(null), data.chests);
  if (data.treasure) meta.treasure = Object.assign(Object.create(null), data.treasure);
  if (data.milestones) meta.milestones = Object.assign(Object.create(null), data.milestones);
  if (data.torchFacing) meta.torchFacing = Object.assign(Object.create(null), data.torchFacing);
  if (data.placedLogs) meta.placedLogs = Object.assign(Object.create(null), data.placedLogs);
  if (data.turned) meta.turned = Object.assign(Object.create(null), data.turned);
  if (data.lanternMode) meta.lanternMode = Object.assign(Object.create(null), data.lanternMode);
  if (data.liquid) meta.liquid = Object.assign(Object.create(null), data.liquid);
  if (data.signText) meta.signText = Object.assign(Object.create(null), data.signText);
  if (data.portals) meta.portals = Object.assign(Object.create(null), data.portals);
  if (data.crops) meta.crops = Object.assign(Object.create(null), data.crops);
  if (data.pots) meta.pots = Object.assign(Object.create(null), data.pots);
  meta.clock = data.clock || 0;
  if (Number.isSafeInteger(data.day) && data.day > 0) meta.day = data.day;
  if (data.duskHint) meta.duskHint = 1;
  if (data.guide) meta.guide = { ...data.guide, done: [...(data.guide.done || [])] };
  if (data.beenDeep) meta.beenDeep = 1;
  if (data.sat) meta.sat = 1;
  if (data.land) meta.land = data.land;
  const villagers = packVillagers(data.villagers);
  if (villagers) meta.villagers = villagers;
  const villages = unpackVillages(data.villages);
  if (villages) meta.villages = villages;
  // Unpacked by exploredOf(), which knows how wide the world is.
  if (typeof data.explored === 'string') meta.explored = data.explored;
  if (data.known) meta.known = Object.assign(Object.create(null), data.known);
  if (data.fresh) meta.fresh = Object.assign(Object.create(null), data.fresh);
  if (data.tracked) meta.tracked = 1;
  if (data.added) meta.added = { ...data.added };
  const shrines = cleanShrines(data.shrines);
  if (shrines) meta.shrines = shrines;
  const seas = cleanSeas(data.seas);
  if (seas) meta.seas = seas;
  return meta;
}

/**
 * Portals: one object, 2 wide and 3 tall, that the player can travel between.
 *
 * Each of the six cells has its own id (BLOCK.PORTAL + dx + 2*dy, dy counted up
 * from the bottom), so any one of them says where the whole thing is. meta.portals
 * holds the names, keyed by the bottom-left cell. Pure: no DOM.
 */
import { bodySolid } from '../world/trees.js';
import { WORLD_H, SKY_LIMIT, MAGMA_Y, SURFACE_Y } from '../core/constants.js';
import { BLOCK, BIOME_NAMES, PORTAL_CELLS, isPortal, isPlatform, isLeaves } from '../content/blocks.js';
import { tileKey } from '../content/items.js';
import { getTile, setTile, isSolid, wrapX, wrapDeltaX } from '../world/index.js';

export const PORTAL_LIMIT = 12;
export const PORTAL_NAME_MAX = 24;
/** How far from a blocked portal he may be set down. */
const SPOT_REACH = 4;

/** Offset of cell i from the bottom-left, y growing downward. */
const cellAt = (i) => ({ dx: i % 2, dy: -Math.floor(i / 2) });

/** Bottom-left cell of the portal that owns (x, y), or null. */
export function portalBase(world, x, y) {
  const id = getTile(world, x, y);
  if (!isPortal(id)) return null;
  const { dx, dy } = cellAt(id - BLOCK.PORTAL);
  return { x: wrapX(Math.floor(x) - dx), y: Math.floor(y) - dy };
}

export function isWholePortal(world, bx, by) {
  for (let i = 0; i < PORTAL_CELLS; i++) {
    const { dx, dy } = cellAt(i);
    if (getTile(world, bx + dx, by + dy) !== BLOCK.PORTAL + i) return false;
  }
  return true;
}

function registry(world) {
  return world.meta.portals || (world.meta.portals = Object.create(null));
}

/** Every standing portal. Entries whose blocks are gone are dropped. */
export function listPortals(world) {
  const all = registry(world);
  const out = [];
  for (const key in all) {
    const [x, y] = key.split(',').map(Number);
    if (isWholePortal(world, x, y)) out.push({ key, x, y, name: all[key].name });
    else delete all[key];
  }
  return out;
}

export function defaultName(world, bx, by) {
  const col = wrapX(bx);
  const surf = world.surface ? world.surface[col] : SURFACE_Y;
  const place = by > surf + 8 ? 'Cave'
    : by < surf - 12 ? 'Sky'
      : BIOME_NAMES[(world.biome && world.biome[col]) | 0];
  const taken = new Set(Object.values(registry(world)).map(p => p.name));
  const base = place + ' portal';
  let name = base;
  for (let n = 2; taken.has(name); n++) name = base + ' ' + n;
  return name;
}

export function registerPortal(world, bx, by, name) {
  const all = registry(world);
  const key = tileKey(bx, by);
  if (!all[key]) all[key] = { name: name || defaultName(world, wrapX(bx), by) };
  return all[key];
}

export function setPortalName(world, bx, by, text) {
  const all = registry(world);
  const key = tileKey(bx, by);
  if (!all[key]) return '';
  const clean = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, PORTAL_NAME_MAX);
  delete all[key];
  all[key] = { name: clean || defaultName(world, wrapX(bx), by) };
  return all[key].name;
}

function writePortal(world, bx, by) {
  for (let i = 0; i < PORTAL_CELLS; i++) {
    const { dx, dy } = cellAt(i);
    setTile(world, bx + dx, by + dy, BLOCK.PORTAL + i);
  }
}

const isFloor = (world, x, y) => bodySolid(world, x, y) || isPlatform(getTile(world, x, y));

function fitsAt(world, bx, by) {
  if (by - 2 < SKY_LIMIT || by >= MAGMA_Y) return false;
  for (let i = 0; i < PORTAL_CELLS; i++) {
    const { dx, dy } = cellAt(i);
    if (getTile(world, bx + dx, by + dy) !== BLOCK.AIR) return false;
  }
  return isFloor(world, bx, by + 1) && isFloor(world, bx + 1, by + 1);
}

/**
 * Where a portal would stand if (tx, ty) were tapped: either column, and a tap
 * up to two cells above the floor still lands on it. Null when there is no room.
 */
export function portalPlace(world, tx, ty) {
  for (let down = 0; down <= 2; down++) {
    for (const bx of [tx, tx - 1]) {
      if (fitsAt(world, bx, ty + down)) return { x: wrapX(bx), y: ty + down };
    }
  }
  return null;
}

/** Why a portal cannot go at (tx, ty), in words. */
export function portalProblem(world, tx, ty) {
  if (listPortals(world).length >= PORTAL_LIMIT) {
    return 'That is ' + PORTAL_LIMIT + ' portals. Break one first';
  }
  return portalPlace(world, tx, ty) ? '' : 'A portal needs flat ground, 2 wide and 3 tall';
}

export function placePortal(world, tx, ty) {
  if (portalProblem(world, tx, ty)) return null;
  const at = portalPlace(world, tx, ty);
  writePortal(world, at.x, at.y);
  registerPortal(world, at.x, at.y);
  return at;
}

/**
 * Take away the rest of the portal after the cell (x, y), which held `id`, was
 * dug out. The caller hands back exactly one portal item.
 */
export function breakPortal(world, x, y, id) {
  const hit = cellAt(id - BLOCK.PORTAL);
  const bx = x - hit.dx;
  const by = y - hit.dy;
  for (let i = 0; i < PORTAL_CELLS; i++) {
    const { dx, dy } = cellAt(i);
    if (getTile(world, bx + dx, by + dy) === BLOCK.PORTAL + i) setTile(world, bx + dx, by + dy, BLOCK.AIR);
  }
  delete registry(world)[tileKey(bx, by)];
}

const isLava = (world, x, y) => getTile(world, x, y) === BLOCK.LAVA;

/** Whether he can stand with his middle at x and his feet in row `row`. */
function canStand(world, x, row) {
  const left = Math.floor(x - 0.275);
  const right = Math.floor(x + 0.275);
  for (let tx = left; tx <= right; tx++) {
    for (let ty = row - 1; ty <= row; ty++) {
      if (bodySolid(world, tx, ty) || isLava(world, tx, ty)) return false;
    }
    if (isLava(world, tx, row + 1)) return false;
  }
  for (let tx = left; tx <= right; tx++) {
    if (isFloor(world, tx, row + 1)) return true;
  }
  return false;
}

/**
 * Somewhere safe to arrive: in front of the portal, else the nearest standing
 * room reachable from it without passing through anything. Null when blocked;
 * nothing is ever dug out to make room.
 */
export function arrivalSpot(world, bx, by) {
  const spot = (x, row) => ({ x: wrapX(x), y: row + 1 - 0.01 });
  for (const x of [bx + 1, bx + 0.5, bx + 1.5]) {
    if (canStand(world, x, by)) return spot(x, by);
  }
  const queue = [[bx, by], [bx + 1, by]];
  const seen = new Set(queue.map(([x, y]) => x + ',' + y));
  for (let n = 0; n < queue.length; n++) {
    const [x, y] = queue[n];
    if (canStand(world, x + 0.5, y)) return spot(x + 0.5, y);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const key = nx + ',' + ny;
      if (seen.has(key) || ny < SKY_LIMIT || ny >= WORLD_H) continue;
      if (Math.abs(nx - bx) > SPOT_REACH || Math.abs(ny - by) > SPOT_REACH) continue;
      seen.add(key);
      if (!bodySolid(world, nx, ny) && !isLava(world, nx, ny)) queue.push([nx, ny]);
    }
  }
  return null;
}

/** Distance and direction to another portal, in plain words. */
export function portalWay(fromX, fromY, toX, toY) {
  const dx = wrapDeltaX(fromX, toX);
  const dy = toY - fromY;
  const blocks = Math.round(Math.hypot(dx, dy));
  const far = blocks < 12 ? 'Very close' : blocks < 60 ? 'A short walk' : blocks < 300 ? 'Far' : 'Very far';
  const side = dx >= 3 ? 'to the right' : dx <= -3 ? 'to the left' : '';
  const level = dy > 6 ? 'deeper down' : dy < -6 ? 'higher up' : '';
  return {
    blocks,
    words: [far, side].filter(Boolean).join(' '),
    detail: blocks + ' blocks' + (level ? ', ' + level : ''),
  };
}

const GROUND = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY, BLOCK.MOSS];

/**
 * A new world's "Home" portal, beside where he starts. It looks for flat open
 * ground and only if there is none anywhere near does it make some.
 * @param {{x:number, y:number}} spawn from findSpawn: y is the top of the floor
 */
export function placeHomePortal(world, spawn) {
  const clear = (x, y) => {
    const id = getTile(world, x, y);
    return id === BLOCK.AIR || isLeaves(id);
  };
  let at = null;
  // Level with him if anywhere nearby is; never more than one step up or down.
  search: for (const up of [0, 1, -1]) {
    for (const dx of [2, -3, 3, -4, 4, -5, 5, -6, 6, -7, 7, -8, 8]) {
      const bx = spawn.x + dx;
      const by = spawn.y - 1 - up;
      const cells = [0, 1, 2].every(h => clear(bx, by - h) && clear(bx + 1, by - h));
      if (cells && [bx, bx + 1].every(x => GROUND.includes(getTile(world, x, by + 1)))) {
        at = { x: bx, y: by };
        break search;
      }
    }
  }
  if (!at) at = { x: spawn.x + 2, y: spawn.y - 1 };
  for (const x of [at.x, at.x + 1]) {
    for (let h = 0; h < 3; h++) setTile(world, x, at.y - h, BLOCK.AIR);
    if (!isSolid(world, x, at.y + 1)) setTile(world, x, at.y + 1, BLOCK.GRASS);
  }
  writePortal(world, at.x, at.y);
  registerPortal(world, at.x, at.y, 'Home');
  return { x: wrapX(at.x), y: at.y };
}

export { isPortal };

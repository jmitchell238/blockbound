/**
 * Is this a house? A flood fill from the House Sign, so it only runs when asked
 * or now and then, and it stops as soon as the space is too big to be a room.
 */
import { BLOCK, BLOCK_META, isPlatform, isTrapDoor, oakOf } from '../content/blocks.js';
import { getTile, getWall, wrapX, isDoorTileOpen } from './index.js';
import { roomWall } from '../content/walls.js';

export const ROOM_MIN = 12;
export const ROOM_MAX = 400;
/** Share of the room that may be without a back wall (two tiles at least). */
const BARE_ALLOWED = 0.1;

const LIGHTS = new Set([BLOCK.TORCH, BLOCK.LANTERN, BLOCK.CAMPFIRE, BLOCK.WALL_LAMP, BLOCK.CANDLE,
  BLOCK.PAPER_LANTERN, BLOCK.STONE_LANTERN]);
const isDoor = (id) => oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP;

/** Walls, floors and roofs. Doors count as closed whether open or not. */
function closes(id) {
  if (isDoor(id) || isPlatform(id)) return true;
  const m = BLOCK_META[id];
  return !!(m && m.solid && !m.walkThrough);
}

/** Room for a villager's body: nothing hard and nothing to drown or burn in. */
export function canOccupy(world, x, y) {
  const id = getTile(world, x, y);
  if (id === BLOCK.WATER || id === BLOCK.LAVA) return false;
  if (isDoor(id) || (isTrapDoor(id) && isDoorTileOpen(world, x, y))) return true;
  const m = BLOCK_META[id];
  return !(m && m.solid && !m.walkThrough);
}

/** Whether feet can rest on top of row fy, with head room above. */
export function canStand(world, x, fy) {
  const id = getTile(world, x, fy);
  if (id === BLOCK.MAGMA || id === BLOCK.LAVA || isDoor(id)) return false;
  if (isTrapDoor(id) && isDoorTileOpen(world, x, fy)) return false;
  const m = BLOCK_META[id];
  if (!(isPlatform(id) || (m && m.solid))) return false;
  return canOccupy(world, x, fy - 1) && canOccupy(world, x, fy - 2);
}

/**
 * Look at the room holding (x, y). `checks` is the list to show, in order;
 * ok is null where it cannot be told yet.
 */
export function checkHouse(world, x, y) {
  const seen = new Set();
  const cells = [];
  const stack = [[wrapX(x), y]];
  let door = false;
  let huge = false;
  if (!closes(getTile(world, x, y))) seen.add(wrapX(x) + ',' + y);
  else stack.pop();
  while (stack.length && !huge) {
    const [cx, cy] = stack.pop();
    cells.push([cx, cy]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = wrapX(cx + dx);
      const ny = cy + dy;
      const k = nx + ',' + ny;
      if (seen.has(k)) continue;
      const id = getTile(world, nx, ny);
      if (isDoor(id)) door = true;
      if (closes(id)) continue;
      seen.add(k);
      if (seen.size > ROOM_MAX) { huge = true; break; }
      stack.push([nx, ny]);
    }
  }
  const closed = !huge && cells.length > 0;
  let light = false, table = false, chair = false, bare = 0;
  const stand = [];
  if (closed) {
    for (const [cx, cy] of cells) {
      const id = getTile(world, cx, cy);
      if (LIGHTS.has(id)) light = true;
      if (oakOf(id) === BLOCK.TABLE) table = true;
      if (oakOf(id) === BLOCK.CHAIR) chair = true;
      if (!roomWall(getWall(world, cx, cy))) bare++;
      const under = getTile(world, cx, cy + 1);
      if (oakOf(under) !== BLOCK.TABLE && seen.has(cx + ',' + (cy - 1)) && canStand(world, cx, cy + 1)) {
        stand.push([cx, cy + 1]);
      }
    }
  }
  const size = cells.length;
  const known = (v) => (closed ? v : null);
  const checks = [
    { id: 'closed', label: huge ? 'Close every hole (or make the room smaller)' : 'Walls, floor and roof all closed', ok: closed },
    { id: 'size', label: 'Big enough inside', ok: known(size >= ROOM_MIN) },
    { id: 'walls', label: 'Back walls behind the room', ok: known(bare <= Math.max(2, Math.floor(size * BARE_ALLOWED))) },
    { id: 'door', label: 'A door', ok: known(door) },
    { id: 'light', label: 'A light', ok: known(light) },
    { id: 'table', label: 'A table', ok: known(table) },
    { id: 'chair', label: 'A chair', ok: known(chair) },
  ];
  if (closed && !stand.length) checks.push({ id: 'stand', label: 'A spot two blocks tall to stand in', ok: false });
  return { ok: checks.every(c => c.ok === true), closed, huge, size, cells: seen, stand, checks };
}

/** "a chair", for a villager to say; the first thing still wrong. */
export function firstNeed(report) {
  const c = report.checks.find(q => q.ok !== true);
  if (!c) return '';
  return {
    closed: 'its walls, floor and roof closed up', size: 'more room inside', walls: 'back walls',
    door: 'a door', light: 'a light', table: 'a table', chair: 'a chair', stand: 'room to stand up',
  }[c.id];
}

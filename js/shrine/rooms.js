/**
 * Rooms to a world. Pure. The rooms stand side by side in solid rock, far
 * enough apart that none is ever seen from another.
 */
import { WORLD_H } from '../core/constants.js';
import { applyWorldSize } from '../core/worldSize.js';
import { BLOCK } from '../content/blocks.js';
import { makeWorld, idx } from '../world/index.js';
import { makeWorldMeta } from '../interact/meta.js';

/** Rock between two rooms, and over the seam. */
const GAP = 12;
const TOP = 48;

const CELLS = {
  '#': BLOCK.SHRINE_WALL, '.': BLOCK.AIR, S: BLOCK.AIR, '~': BLOCK.AIR,
  E: BLOCK.SHRINE_DOOR, '%': BLOCK.SHRINE_LEAVES,
};

/**
 * The game is left at the shrine world's width; whoever calls puts their own
 * back. Positions are tiles of that world: `start` is the cell stood in,
 * `exit` the lower of the two door cells. Throws on a room it cannot make.
 * @returns {{ world: object, rooms: object[] }}
 */
export function buildShrine(shrine) {
  const need = shrine.rooms.reduce((sum, r) => sum + r.art[0].length + GAP, GAP);
  const width = need <= 256 ? 256 : 512;
  if (need > width) throw new Error('The rooms are too wide: ' + need);
  applyWorldSize(width, { shrine: true });
  const world = makeWorld(1);
  world.meta = makeWorldMeta();
  world.tiles.fill(BLOCK.SHRINE_WALL);
  world.light.fill(shrine.light);
  world.bright = true;

  let x0 = GAP;
  const rooms = shrine.rooms.map((data) => {
    const w = data.art[0].length;
    const room = {
      id: data.id, name: data.name, x0, y0: TOP, w, h: data.art.length,
      start: null, exit: null, parts: [], pits: [], solved: data.solved || [],
      // Also for the debug menu: how crystals are turned and where logs end up.
      turned: data.turned || {}, moved: {}, tip: data.tip || '', shaft: null, tree: null,
      hints: data.hints || [], show: data.show || [],
    };
    for (const [id, [x, y]] of Object.entries(data.moved || {})) room.moved[id] = { x: x0 + x, y: TOP + y };
    // A great tree painted on the back wall, waking round each flower.
    if (data.tree) room.tree = { x: x0 + data.tree.x, y: TOP + data.tree.y };
    // A shaft of sunlight, painted from a part down to the floor.
    if (data.shaft) room.shaft = { from: data.shaft.from, x: x0 + data.shaft.x, y: TOP + data.shaft.y };
    if (TOP + room.h >= WORLD_H) throw new Error(data.id + ' is too tall');
    data.art.forEach((row, j) => {
      if (row.length !== w) throw new Error(`${data.id}: row ${j} is ${row.length} wide, not ${w}`);
      [...row].forEach((ch, i) => {
        const x = x0 + i;
        const y = TOP + j;
        const part = data.key && data.key[ch];
        const tile = part ? BLOCK.AIR : CELLS[ch];
        if (tile === undefined) throw new Error(`${data.id}: what is "${ch}"?`);
        world.tiles[idx(x, y)] = tile;
        if (ch !== '#') world.walls[idx(x, y)] = shrine.wall;
        if (part) room.parts.push({ ...part, x, y });
        else if (ch === 'S') room.start = { x, y };
        else if (ch === '~') room.pits.push({ x, y });
        // Read top to bottom, so the lower door cell is the one kept.
        else if (ch === 'E') room.exit = { x, y };
      });
    });
    if (!room.start || !room.exit) throw new Error(data.id + ' needs a start and an exit');
    // Parts listed with places are counted from the room's own corner.
    for (const p of data.parts || []) room.parts.push({ ...p, x: x0 + p.x, y: TOP + p.y });
    // A lifting root's column is given in the room's own cells too.
    for (const p of room.parts) if (Array.isArray(p.at)) p.at = { x: x0 + p.at[0], y: TOP + p.at[1] };
    x0 += w + GAP;
    return room;
  });
  return { world, rooms };
}

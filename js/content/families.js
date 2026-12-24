/**
 * Like things that share one slot in the menus. Each family is a rule, not a
 * list, so a new wood, color or material joins by itself. Pure.
 */
import * as B from './blocks.js';
import { MATERIALS, ROCK_LEVEL, TOOL_KINDS, PIECES } from './materials.js';
import { TOOLS } from './tools.js';
import { isSeed, cropFor } from './crops.js';
import { WALL_TYPES, wallKind, isFenceWall } from './walls.js';
import { SPAWN_EGGS, isSpawnEgg } from './spawneggs.js';
import { itemName } from './items.js';

const { BLOCK, BLOCK_META, WOODS, COLORS } = B;

const num = (id) => typeof id === 'number';
/** Any wood of an oak block. */
const wooden = (oak) => (id, is) => num(id) && is.oakOf(id) === oak;
const meta = (id) => (num(id) && BLOCK_META[id]) || {};
const colored = (first) => (id) => num(id) && id >= first && id < first + COLORS.length;
const sapling = (id) => isSeed(id) && B.isSapling(cropFor(id));
const gear = (kind) => (id) => MATERIALS.some(m => id === m.id + '_' + kind);
const piece = (slot) => (id) => !!(TOOLS[id] && TOOLS[id].armour && TOOLS[id].armour.slot === slot);
const woodWall = (id) => !!wallKind(id) && !!B.woodOf(WALL_TYPES[wallKind(id)].from);
const egg = (...kinds) => (id) => isSpawnEgg(id) && kinds.includes(SPAWN_EGGS[id].family);
const lamp = (id) => {
  const m = meta(id);
  return num(id) && (B.isLampPost(id) || (!!m.light && !m.solid && !m.hazard && !m.interact && !B.isPortal(id)
    && id !== BLOCK.HEART_CRYSTAL));
};

/** The first family whose rule fits wins, so nothing is in two. `plain` is shown before any has been used. */
export const FAMILIES = [
  { id: 'logs', name: 'Logs', has: (id, is) => num(id) && is.isLog(id) },
  { id: 'planks', name: 'Planks', has: wooden(BLOCK.PLANKS) },
  { id: 'leaves', name: 'Leaves', has: (id, is) => num(id) && is.isLeaves(id) },
  { id: 'saplings', name: 'Saplings', has: sapling },
  { id: 'seeds', name: 'Seeds', has: (id) => isSeed(id) && !sapling(id) },
  { id: 'flowers', name: 'Flowers', has: (id) => num(id) && B.isFlora(id) },
  { id: 'ores', name: 'Ores', has: (id) => num(id) && ROCK_LEVEL[id] > 0 },
  { id: 'ingots', name: 'Ingots', has: (id) => MATERIALS.some(m => m.item === id) },
  { id: 'glass', name: 'Glass kinds', has: (id) => num(id) && B.isGlass(id) && id !== BLOCK.PAPER_SCREEN },
  { id: 'doors', name: 'Doors', has: wooden(BLOCK.DOOR) },
  { id: 'fences', name: 'Fences', has: wooden(BLOCK.FENCE) },
  { id: 'gates', name: 'Fence gates', has: wooden(BLOCK.FENCE_GATE) },
  { id: 'beds', name: 'Beds', has: (id, is) => num(id) && (is.oakOf(id) === BLOCK.BED || id === BLOCK.SOFT_BED || id === BLOCK.GOLD_BED) },
  { id: 'chests', name: 'Chests', has: wooden(BLOCK.CHEST) },
  { id: 'tables', name: 'Tables', has: wooden(BLOCK.TABLE) },
  { id: 'chairs', name: 'Chairs', has: wooden(BLOCK.CHAIR) },
  { id: 'shelves', name: 'Shelves', has: wooden(BLOCK.SHELF) },
  { id: 'ladders', name: 'Ladders', has: wooden(BLOCK.LADDER) },
  { id: 'platforms', name: 'Platforms', has: wooden(BLOCK.PLATFORM) },
  { id: 'signs', name: 'Signs', has: (id, is) => wooden(BLOCK.SIGN)(id, is) || wooden(BLOCK.HOUSE_SIGN)(id, is) },
  { id: 'benches', name: 'Workbenches', has: (id) => num(id) && B.isBench(id) },
  { id: 'lights', name: 'Lamps and lanterns', has: lamp },
  // Roof pieces come before the shapes, which they also are.
  { id: 'roofs', name: 'Roof pieces', has: (id) => !!meta(id).roof },
  { id: 'halves', name: 'Half blocks', has: (id) => meta(id).shape === 'half' && !meta(id).bridge },
  { id: 'slopes', name: 'Slopes', has: (id) => meta(id).shape === 'up' && !meta(id).steps },
  { id: 'steps', name: 'Steps', has: (id) => meta(id).shape === 'up' && !!meta(id).steps },
  { id: 'trapdoors', name: 'Trap doors', has: (id) => !!meta(id).trap },
  { id: 'arches', name: 'Arches', has: (id) => meta(id).shape === 'arch' },
  { id: 'wool', name: 'Wool colors', has: colored(BLOCK.RED_WOOL), plain: BLOCK.WHITE_WOOL },
  { id: 'tiles', name: 'Tiles', has: colored(BLOCK.RED_TILE), plain: BLOCK.WHITE_TILE },
  { id: 'backfences', name: 'Back fences', has: (id) => isFenceWall(wallKind(id)) },
  { id: 'woodwalls', name: 'Wooden walls', has: woodWall },
  { id: 'walls', name: 'Other walls', has: (id) => !!wallKind(id) },
  ...Object.entries(TOOL_KINDS).map(([kind, word]) => ({ id: kind, name: word + 's', has: gear(kind) })),
  ...PIECES.map((p, slot) => ({ id: p, name: ['Helmets', 'Chestplates', 'Leggings', 'Boots'][slot], has: piece(slot) })),
  { id: 'animaleggs', name: 'Animal eggs', has: egg('animal', 'rabbit') },
  { id: 'fisheggs', name: 'Fish eggs', has: egg('fish') },
  { id: 'mobeggs', name: 'Monster eggs', has: egg('mob') },
];

/** `is` answers which wood a block is; the tests pretend a new wood through it. */
export const familyOfItem = (id, is = B) => FAMILIES.find(f => f.has(id, is)) || null;

/** Oak, pine, spruce, then whatever else; things that are not of a wood keep their order. */
function woodRank(id) {
  if (id === BLOCK.LEAVES || id === 'sapling') return 0;
  const wood = (num(id) && B.woodOf(id)) || itemName(id).split(' ')[0].toLowerCase();
  const n = WOODS.indexOf(wood);
  return n < 0 ? WOODS.length : n;
}

/**
 * The list with each family gathered where its first member stood:
 * [{ id }] or [{ family, members }]. A family of fewer than `least` stays
 * loose, and so does a list that would be nothing but one family. `idOf` reads
 * the item out of whatever the list holds; `order` sorts inside a family.
 */
export function foldItems(list, { least = 2, is = B, idOf = (x) => x, order = null } = {}) {
  const groups = new Map();
  const entries = list.map(item => {
    const family = familyOfItem(idOf(item), is);
    if (!family) return { id: item };
    let group = groups.get(family.id);
    if (group) {
      group.members.push(item);
      return null;
    }
    group = { family, members: [item] };
    groups.set(family.id, group);
    return group;
  }).filter(Boolean);
  const sort = order || ((a, b) => woodRank(idOf(a)) - woodRank(idOf(b)));
  for (const g of groups.values()) g.members.sort(sort);
  const loose = (e) => e.members.map(id => ({ id }));
  if (entries.length === 1 && entries[0].family) return loose(entries[0]);
  return entries.flatMap(e => (e.family && e.members.length < least ? loose(e) : [e]));
}

/** The picture a family's slot shows: the last one used, else the plainest. */
export function familyFace(family, members, last) {
  if (members.includes(last)) return last;
  return members.includes(family.plain) ? family.plain : members[0];
}

/**
 * Lays entries out `cols` across, with the open family's members in rows of
 * their own right under its slot. Every row is one slot high.
 */
export function foldRows(entries, open, cols) {
  const rows = [];
  for (let i = 0; i < entries.length; i += cols) {
    const cells = entries.slice(i, i + cols);
    rows.push({ cells });
    const at = cells.findIndex(e => e.family && e.family.id === open);
    if (at < 0) continue;
    const { members, family } = cells[at];
    for (let m = 0; m < members.length; m += cols) {
      rows.push({
        cells: members.slice(m, m + cols).map(id => ({ id, of: family })),
        tray: { from: at, first: m === 0, last: m + cols >= members.length, span: Math.min(cols, members.length) },
      });
    }
  }
  return rows;
}

/**
 * Where to scroll after a family opened or shut: its slot stays where it was
 * on screen, then moves up only as far as showing the tray needs.
 */
export function revealRow(rows, famId, screenRow, view) {
  const slot = rows.findIndex(r => !r.tray && r.cells.some(e => e.family && e.family.id === famId));
  if (slot < 0) return null;
  let end = slot;
  while (rows[end + 1] && rows[end + 1].tray) end++;
  let at = slot - screenRow;
  if (end > at + view - 1) at = Math.min(slot, end - view + 1);
  return Math.max(0, Math.min(at, rows.length - view));
}

/**
 * What the small map marks and where. It is about 96 wide, so nothing may pile
 * up: places it covers that would overlap become one counted badge, and all the
 * places off it share one badge on the left and one on the right. Pure: no
 * canvas, so drawing and tests read one set. Coordinates are from the top left
 * of the map's picture.
 */
import { wrapDeltaX } from '../world/index.js';
import { isWholePortal } from '../interact/portals.js';
import { stoneFound } from '../interact/keepsakes.js';
import { stoneSpot } from '../interact/forestStone.js';

/** Every kind of place, one row each: its picture and where the world keeps it. */
export const MINI_KINDS = [
  {
    kind: 'portal', fill: '#e27bff',
    shape: [[0, -4.5], [4.5, 0], [0, 4.5], [-4.5, 0]],
    find: (world) => Object.keys(world.meta.portals || {})
      .map(key => key.split(',').map(Number))
      .filter(([x, y]) => isWholePortal(world, x, y))
      .map(([x, y]) => ({ x: x + 1, y: y - 0.5 })),
  },
  {
    kind: 'village', fill: '#ff9a4a',
    shape: [[0, -5], [5.5, 0], [3.5, 0], [3.5, 4.5], [-3.5, 4.5], [-3.5, 0], [-5.5, 0]],
    find: (world) => (world.meta.villages || []).filter(v => v.found).map(v => ({ x: v.cx + 0.5, y: v.g - 7 })),
  },
  {
    kind: 'stone', fill: '#9be07a',
    shape: [[-4, 5], [-3.5, -2], [-1.5, -5], [1.5, -5], [3.5, -2], [4, 5]],
    find: (world) => {
      const at = stoneFound(world.meta) && stoneSpot(world);
      return at ? [{ x: at.x + 1.5, y: at.y + 1.5 }] : [];
    },
  },
];

export function minimapPlaces(world) {
  const out = [];
  if (world.meta) for (const k of MINI_KINDS) for (const p of k.find(world)) out.push({ kind: k.kind, x: p.x, y: p.y });
  return out;
}

/** Off the map and farther than this many tiles, the badge is drawn small. */
export const FAR_TILES = 200;
/** Half the width of a lone icon, outline included. */
const ICON = 6;
export const BADGE_R = 8;
export const FAR_R = 6;
export const ARROW = 5;
export const TAG_R = 5;

const rect = (x, y, w, h) => ({ x, y, w, h });
export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The player's blip and the two corner marks: nothing may cover them. */
export function minimapKeepClear(w, h) {
  return [rect(w / 2 - 5, h / 2 - 5, 10, 10), rect(0, 0, 9, 9), rect(w - 9, h - 9, 9, 9)];
}

/** How far a mark's parts reach from its centre: [left, up, right, down]. */
function reach(m) {
  if (m.type === 'icon') return [ICON, ICON, ICON, ICON];
  const r = m.r + 0.7;
  const out = [r, r, r, r];
  if (m.arrow) {
    const side = { left: 0, up: 1, right: 2, down: 3 }[m.arrow];
    out[side] = m.r + ARROW + 0.7;
  }
  if (m.tag) {
    out[0] = Math.max(out[0], TAG_R - m.tag.x);
    out[1] = Math.max(out[1], TAG_R - m.tag.y);
    out[2] = Math.max(out[2], TAG_R + m.tag.x);
    out[3] = Math.max(out[3], TAG_R + m.tag.y);
  }
  return out;
}

/** Offsets to try when a spot is taken, nearest first. */
const NUDGES = (() => {
  const out = [];
  for (let y = -56; y <= 56; y += 2) for (let x = -88; x <= 88; x += 2) out.push([x, y]);
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
})();

/** Set the mark at (x, y), pulled inside the map. */
function put(m, x, y, w, h) {
  const [l, u, r, d] = reach(m);
  m.x = Math.max(l, Math.min(w - r, x));
  m.y = Math.max(u, Math.min(h - d, y));
  m.box = rect(m.x - l, m.y - u, l + r, u + d);
  return m;
}

/** The nearest free spot to (x, y); false when there is none. */
function settle(m, x, y, w, h, taken, upDownOnly) {
  // From inside the map, or a place far below would only be tried along the edge.
  ({ x, y } = put(m, x, y, w, h));
  for (const [dx, dy] of NUDGES) {
    if (upDownOnly && dx) continue;
    put(m, x + dx, y + dy, w, h);
    if (!taken.some(t => overlaps(t, m.box))) return true;
  }
  return false;
}

/** One mark for places the map covers; `members` are nearest first. */
function onMap(members) {
  const n = members.length;
  const m = { type: n > 1 ? 'group' : 'icon', kind: members[0].kind, count: n, members };
  if (n > 1) Object.assign(m, { r: BADGE_R, tag: { x: 5, y: 5 } });
  return m;
}

/**
 * places: [{ kind, x, y }] in tiles. size: { w, h } of the picture and
 * { tilesX, tilesY } it covers. Every place is in exactly one mark's `members`.
 */
export function minimapMarks(places, player, size) {
  const { w, h, tilesX, tilesY } = size;
  const px = w / tilesX;
  const py = h / tilesY;
  const near = places.map(p => {
    const dx = wrapDeltaX(player.x, p.x);
    const dy = p.y - player.y;
    return { ...p, dx, dy, dist: Math.hypot(dx, dy) };
  }).sort((a, b) => a.dist - b.dist);
  const covered = (p) => Math.abs(p.dx) <= tilesX / 2 && Math.abs(p.dy) <= tilesY / 2;
  const fixed = minimapKeepClear(w, h);
  const marks = [];

  // Off the map, to the side or far above or below: one badge each way.
  for (const side of ['left', 'right']) {
    const members = near.filter(p => !covered(p) && (p.dx < 0) === (side === 'left'));
    if (!members.length) continue;
    const first = members[0];
    const far = first.dist > FAR_TILES;
    const sign = side === 'left' ? 1 : -1;
    // The arrow points up or down when only height keeps it off the map.
    const arrow = Math.abs(first.dx) <= tilesX / 2 ? (first.dy < 0 ? 'up' : 'down') : side;
    const m = {
      type: 'edge', side, kind: first.kind, count: members.length, members, far,
      r: far ? FAR_R : BADGE_R,
      arrow,
      // The count sits on the inner side, clear of the arrow.
      tag: members.length > 1 ? { x: 5 * sign, y: (far ? 4 : 5) * (arrow === 'down' ? -1 : 1) } : null,
    };
    settle(m, side === 'left' ? 0 : w, h / 2 + first.dy * py, w, h, fixed.concat(marks.map(o => o.box)), true);
    marks.push(m);
  }

  const edges = marks.length;
  for (const p of near.filter(covered)) {
    let members = [p];
    for (;;) {
      const m = onMap(members);
      const x = w / 2 + members[0].dx * px;
      const y = h / 2 + members[0].dy * py;
      put(m, x, y, w, h);
      let hit = marks.findIndex((o, i) => i >= edges && overlaps(o.box, m.box));
      if (hit < 0) {
        if (settle(m, x, y, w, h, fixed.concat(marks.map(o => o.box)))) { marks.push(m); break; }
        // No room at all: join the mark placed last.
        if (marks.length === edges) { marks.push(put(m, x, y, w, h)); break; }
        hit = marks.length - 1;
      }
      members = members.concat(marks.splice(hit, 1)[0].members).sort((a, b) => a.dist - b.dist);
    }
  }
  return marks;
}

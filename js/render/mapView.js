/**
 * The big map's sums: where the window's parts sit, zoom and pan, what is marked
 * and where the names go. Pure, so drawing, taps and tests read one set.
 */
import { WORLD_H } from '../core/constants.js';
import { CHROME, MINIMAP } from './hudLayout.js';
import { villagerOf } from '../content/villagers.js';
import { isWholePortal } from '../interact/portals.js';
import { stoneFound } from '../interact/keepsakes.js';
import { stoneSpot } from '../interact/forestStone.js';

const rect = (x, y, w, h) => ({ x, y, w, h });
const mod = (n, m) => ((n % m) + m) % m;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Where the small map sits; see drawMinimap. */
export const minimapRect = (W) => rect(W - MINIMAP.w - CHROME.right, MINIMAP.y + CHROME.top, MINIMAP.w - 8, MINIMAP.h);

/** The part of the screen a tap on the small map counts in: 44 screen px or more. */
export function minimapTapRect(W, scale = CHROME.scale) {
  const r = minimapRect(W);
  const least = 44 / scale;
  const w = Math.max(r.w, least);
  const h = Math.max(r.h, least);
  return rect(r.x + r.w - w, r.y, w, h);
}

export function mapLayout(W, H, scale = CHROME.scale) {
  const landscape = W > H;
  const mx = landscape ? 16 : 10;
  const { left, top: inTop, right, bottom } = CHROME;
  const win = rect(mx + left, 10 + inTop, W - mx * 2 - left - right, H - 20 - inTop - bottom);
  const b = Math.ceil(Math.max(44, 44 / scale));
  const at = (n) => rect(win.x + win.w - 8 - b * n - 6 * (n - 1), win.y + 8, b, b);
  const close = at(1);
  const zoomIn = at(2);
  const zoomOut = at(3);
  const me = at(4);
  const top = win.y + 8 + b + 8;
  const legendH = 24;
  const area = rect(win.x + 10, top, win.w - 20, win.y + win.h - top - legendH - 8);
  return {
    win, close, zoomIn, zoomOut, me, area,
    title: rect(win.x + 16, win.y + 8, me.x - win.x - 24, b),
    legend: rect(area.x, area.y + area.h + 4, area.w, legendH),
  };
}

// ---------------------------------------------------------------- zoom and pan

/** Screen units per tile across. */
const ZOOMS = [1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 5, 8];
export const START_ZOOM = 3;

/**
 * Units per tile down the screen. A world is far wider than tall, so far out it is
 * stretched upwards to stay readable.
 */
export const tall = (p) => Math.max(p, 1, Math.min(1.75, p * 6));

/**
 * Units per tile down this map. Zoomed out on a tall world it is squeezed as
 * far as it takes to show a whole mountain, sky to bedrock.
 */
export function tallOn(view, area) {
  const p = view.zoom;
  const t = tall(p);
  if (WORLD_H <= 128 || p >= 1) return t;
  return Math.min(t, Math.max(p, area.h / WORLD_H));
}

/** Whether the whole height of the world is on screen. */
const fitsTall = (view, area) => area.h / tallOn(view, area) >= WORLD_H - 0.01;

/** The row at the middle of the screen. When the world fits, what was explored is centred. */
export function shownY(view, area) {
  if (fitsTall(view, area)) return view.mid;
  const half = area.h / tallOn(view, area) / 2;
  return clamp(view.cy, half, WORLD_H - half);
}

/** The middle of the rows explored. */
function exploredMid(exp) {
  const bits = new Array(exp.words).fill(0);
  exp.cols.forEach((c, i) => { bits[i % exp.words] |= c; });
  let first = -1;
  let last = -1;
  for (let row = 0; row < exp.words * 16; row++) {
    if (!(bits[row >> 4] >> (row & 15) & 1)) continue;
    if (first < 0) first = row;
    last = row;
  }
  return first < 0 ? WORLD_H / 2 : (first + last + 1) * 4;
}

/** The shortest way round the world that holds everything explored: { from, len } in tiles. */
export function exploredArc(exp) {
  const { words } = exp;
  const n = exp.cols.length / words;
  const seen = (i) => {
    for (let word = 0; word < words; word++) if (exp.cols[i * words + word]) return true;
    return false;
  };
  let start = -1;
  for (let i = 0; i < n; i++) if (seen(i)) { start = i; break; }
  if (start < 0) return { from: 0, len: 0 };
  let gap = 0;
  let gapEnd = start;
  let run = 0;
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (!seen(i)) { run++; continue; }
    if (run > gap) { gap = run; gapEnd = i; }
    run = 0;
  }
  return { from: gapEnd * 8, len: (n - gap) * 8 };
}

/**
 * The zoom steps on offer: the closest first step that shows everything explored,
 * and all the closer ones. The world is never shown more than twice over.
 */
export function zoomSteps(worldW, areaW, arcLen) {
  const ok = ZOOMS.filter(p => worldW * p >= areaW / 2);
  let low = 0;
  while (low < ok.length - 1 && ok[low + 1] * (arcLen + 16) <= areaW) low++;
  // A tall world can always be zoomed out far enough to see a mountain whole.
  const most = WORLD_H > 128 ? ok.indexOf(0.5) : -1;
  return ok.slice(Math.min(low, ok.indexOf(START_ZOOM), most < 0 ? low : most));
}

/** Keep the centre where the world is: x goes round, y stops at sky and bedrock. */
export function fixView(view, worldW, area) {
  view.cx = mod(view.cx, worldW);
  view.cy = fitsTall(view, area) ? clamp(view.cy, 0, WORLD_H) : shownY(view, area);
  return view;
}

export function panView(view, dx, dy, worldW, area) {
  view.cx -= dx / view.zoom;
  // With the whole height showing there is nowhere to go up or down.
  if (!fitsTall(view, area)) view.cy -= dy / tallOn(view, area);
  return fixView(view, worldW, area);
}

/** One step closer (dir 1) or farther (-1), keeping the point under (px, py) still. */
export function zoomView(view, dir, worldW, area, px = area.x + area.w / 2, py = area.y + area.h / 2) {
  const i = view.steps.indexOf(view.zoom);
  const next = view.steps[clamp(i + dir, 0, view.steps.length - 1)];
  if (next === view.zoom) return false;
  const dx = px - area.x - area.w / 2;
  const dy = py - area.y - area.h / 2;
  view.cx += dx / view.zoom - dx / next;
  // The buttons keep his row, even after a step that showed the whole height.
  if (dy) view.cy = shownY(view, area) + dy / tallOn(view, area) - dy / tallOn({ zoom: next }, area);
  view.zoom = next;
  fixView(view, worldW, area);
  return true;
}

export function makeView(exp, player, area) {
  const arc = exploredArc(exp);
  const steps = zoomSteps(exp.w, area.w, arc.len);
  // A tall screen has room to start closer.
  const zoom = area.h >= 600 ? 5 : START_ZOOM;
  const view = { steps, zoom, cx: player.x, cy: player.y - 1, mid: exploredMid(exp) };
  return fixView(view, exp.w, area);
}

export function centreOn(view, player, worldW, area) {
  view.cx = player.x;
  view.cy = player.y - 1;
  return fixView(view, worldW, area);
}

/** Every place on screen a tile point shows: the shortest way round, plus repeats. */
export function screenSpots(view, worldW, area, x, y) {
  let dx = mod(x - view.cx + worldW / 2, worldW) - worldW / 2;
  const sy = area.y + area.h / 2 + (y - shownY(view, area)) * tallOn(view, area);
  const out = [];
  const span = worldW * view.zoom;
  const first = area.x + area.w / 2 + dx * view.zoom;
  for (const sx of [first - span, first, first + span]) {
    if (sx >= area.x && sx <= area.x + area.w && sy >= area.y && sy <= area.y + area.h) out.push({ x: sx, y: sy });
  }
  return out;
}

// ---------------------------------------------------------------- marks

/** What the map marks. `walkers` are the villagers walking about just now. */
export function mapMarks(world, player, walkers) {
  const meta = world.meta || {};
  const out = [{ kind: 'you', x: player.x, y: player.y - 1, name: 'You', facing: player.facing < 0 ? -1 : 1 }];
  if (player.spawnX != null) out.push({ kind: 'bed', x: player.spawnX + 0.5, y: player.spawnY, name: 'Bed' });
  for (const key in meta.portals || {}) {
    const [x, y] = key.split(',').map(Number);
    if (isWholePortal(world, x, y)) out.push({ kind: 'portal', x: x + 1, y: y - 0.5, name: meta.portals[key].name });
  }
  for (const v of meta.villages || []) {
    if (v.found) out.push({ kind: 'village', x: v.cx + 0.5, y: v.g - 3, name: v.name });
  }
  const stone = stoneFound(meta) && stoneSpot(world);
  if (stone) out.push({ kind: 'stone', x: stone.x + 1.5, y: stone.y + 1.5, name: 'Forest Stone' });
  for (const r of (meta.villagers && meta.villagers.list) || []) {
    const w = (walkers || []).find(q => q.resident === r);
    out.push({
      kind: 'friend', x: w ? w.x : r.sx + 0.5, y: w ? w.y - 1 : r.sy,
      name: r.name || (villagerOf(r.kind) || {}).name || 'Friend',
    });
  }
  return out;
}

export const MARK = 16;
export const NAME_H = 15;
/** Places for an icon that would cover another. */
const NUDGES = [[0, 0], [0, -15], [15, 0], [-15, 0], [0, 15], [14, -14], [-14, -14]];

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h;

/**
 * Icons first, in the order given (the first matters most); one with no clear
 * place is left out. Then each gets its name only where it covers nothing.
 */
export function placeMarks(marks, view, worldW, area, textW) {
  const half = MARK / 2;
  const taken = [];
  const out = [];
  for (const m of marks) {
    for (const spot of screenSpots(view, worldW, area, m.x, m.y)) {
      const x0 = clamp(spot.x, area.x + half, area.x + area.w - half);
      const y0 = clamp(spot.y, area.y + half, area.y + area.h - half);
      for (const [dx, dy] of NUDGES) {
        const box = rect(x0 + dx - half + 1, y0 + dy - half + 1, MARK - 2, MARK - 2);
        if (!inside(box, area) || taken.some(t => overlap(t, box))) continue;
        taken.push(box);
        out.push({ ...m, sx: x0 + dx, sy: y0 + dy, label: null });
        break;
      }
    }
  }
  for (const m of out) {
    if (m.kind === 'you' || m.kind === 'bed') continue;
    const w = Math.min(150, textW(m.name) + 8);
    for (const [x, y] of [
      [m.sx - w / 2, m.sy + half + 1], [m.sx - w / 2, m.sy - half - NAME_H - 1],
      [m.sx + half + 2, m.sy - NAME_H / 2], [m.sx - half - 2 - w, m.sy - NAME_H / 2],
    ]) {
      const box = rect(x, y, w, NAME_H);
      if (!inside(box, area) || taken.some(t => overlap(t, box))) continue;
      taken.push(box);
      m.label = box;
      break;
    }
  }
  return out;
}

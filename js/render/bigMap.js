/**
 * The big map window. The picture is kept in one canvas used as a ring of
 * columns, so panning only paints what comes into view. Clickable rects go on
 * ui.mapHit for the controller.
 */
import { W, H, WORLD_H } from '../core/constants.js';
import { words, box, outline, button, shade, windowBox, closeButton } from './menus.js';
import { mapLayout, mapMarks, placeMarks, tallOn, shownY, fixView, MARK } from './mapView.js';
import { paintColumns } from './mapPaint.js';

const SOFT = '#c4e6d2';
const GOLD = '#ffd873';
const FOG = '#1d2a25';

const SLOTS = 2048;
/** Painting time a frame may take; the rest follows on the next ones. */
const PAINT_MS = 8;
/** Columns painted between looks at the clock. */
const BATCH = 32;

let pic = null;

/** Give the picture's memory back. Safe to call every frame. */
export function releaseBigMap() {
  if (!pic) return;
  pic.canvas.width = 0;
  pic = null;
}

function picture(open, step) {
  if (!pic || pic.canvas.height !== WORLD_H) {
    const canvas = document.createElement('canvas');
    canvas.width = SLOTS;
    canvas.height = WORLD_H;
    pic = { canvas, g: canvas.getContext('2d'), tags: new Int32Array(SLOTS) };
  }
  // A new window or a new zoom step starts over: the world may have changed.
  if (pic.open !== open || pic.step !== step) {
    pic.open = open;
    pic.step = step;
    pic.tags.fill(0);
    pic.g.clearRect(0, 0, SLOTS, WORLD_H);
  }
  return pic;
}

function drawPicture(ctx, world, open, area) {
  const view = open.view;
  const p = view.zoom;
  const step = p < 1 ? Math.round(1 / p) : 1;
  const unitW = step * p;
  const units = world.w / step;
  const left = view.cx - area.w / 2 / p;
  const u0 = Math.floor(left / step);
  const n = Math.ceil(area.w / unitW) + 1;
  const c = picture(open, step);
  const wrap = (u) => ((u % units) + units) % units;
  const stale = (u) => c.tags[u % SLOTS] !== u + 1;

  // Middle first, outwards.
  const began = performance.now();
  const todo = [];
  for (let k = 0; k < n; k++) {
    const i = (n >> 1) + (k & 1 ? (k + 1) >> 1 : -(k >> 1));
    if (i >= 0 && i < n && stale(wrap(u0 + i))) todo.push(wrap(u0 + i));
  }
  let at = 0;
  while (at < todo.length && performance.now() - began < PAINT_MS) {
    // Neighbouring columns go up together.
    const some = todo.slice(at, at + BATCH).filter(u => stale(u)).sort((a, b) => a - b);
    at += BATCH;
    for (let i = 0; i < some.length;) {
      let len = 1;
      while (some[i + len] === some[i] + len && (some[i] % SLOTS) + len < SLOTS) len++;
      const img = c.g.createImageData(len, WORLD_H);
      paintColumns(world, open.explored, some[i], len, step, img.data);
      c.g.putImageData(img, some[i] % SLOTS, 0);
      for (let k = 0; k < len; k++) c.tags[(some[i] + k) % SLOTS] = some[i] + k + 1;
      i += len;
    }
  }

  const ty = tallOn(view, area);
  const top = area.y + area.h / 2 - shownY(view, area) * ty;
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < n;) {
    const slot = wrap(u0 + i) % SLOTS;
    let len = 1;
    while (i + len < n && wrap(u0 + i + len) % SLOTS === slot + len) len++;
    const x = area.x + ((u0 + i) * step - left) * p;
    ctx.drawImage(c.canvas, slot, 0, len, WORLD_H, x, top, len * unitW, WORLD_H * ty);
    i += len;
  }
}

/** Dots that move with the map, so dragging over the unexplored still shows. */
function drawFog(ctx, view, area) {
  ctx.fillStyle = FOG;
  ctx.fillRect(area.x, area.y, area.w, area.h);
  ctx.fillStyle = 'rgba(196,230,210,0.10)';
  const gap = 22;
  const ox = ((-view.cx * view.zoom) % gap + gap) % gap;
  const oy = ((-shownY(view, area) * tallOn(view, area)) % gap + gap) % gap;
  for (let y = area.y + oy, row = 0; y < area.y + area.h - 2; y += gap, row++) {
    for (let x = area.x + (ox + (row & 1) * gap / 2) % gap; x < area.x + area.w - 2; x += gap) ctx.fillRect(x, y, 2, 2);
  }
}

function shape(ctx, pts, fill, line = '#fff', width = 1.6) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,23,16,0.85)';
  ctx.lineWidth = width + 2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** One mark's picture, about MARK across. */
export function drawMark(ctx, kind, x, y, facing = 1) {
  const at = (list) => list.map(([a, b]) => [x + a, y + b]);
  if (kind === 'you') {
    // An arrowhead pointing the way he faces.
    shape(ctx, at([[9 * facing, 0], [-7 * facing, -8], [-3 * facing, 0], [-7 * facing, 8]]), '#ff4d3d', '#fff', 2);
  } else if (kind === 'village') {
    shape(ctx, at([[0, -8], [8, -1], [5, -1], [5, 7], [-5, 7], [-5, -1], [-8, -1]]), '#ff9a3a');
    ctx.fillStyle = '#5a2c10';
    ctx.fillRect(x - 1.5, y + 2, 3, 5);
  } else if (kind === 'stone') {
    shape(ctx, at([[-6, 8], [-5, -3], [-2, -8], [2, -8], [5, -3], [6, 8]]), '#9be07a');
    ctx.fillStyle = '#2c4a22';
    ctx.fillRect(x - 1.5, y - 2, 3, 5);
  } else if (kind === 'portal') {
    shape(ctx, at([[0, -8], [7, 0], [0, 8], [-7, 0]]), '#d766ff');
  } else if (kind === 'bed') {
    shape(ctx, at([[-8, -5], [-5, -5], [-5, 0], [8, 0], [8, 6], [5, 6], [5, 4], [-5, 4], [-5, 6], [-8, 6]]), '#e8504a');
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 4, y - 3, 4, 3);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd83a';
    ctx.fill();
    ctx.strokeStyle = '#3a2a00';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#3a2a00';
    ctx.fillRect(x - 3, y - 2.5, 2, 2);
    ctx.fillRect(x + 1, y - 2.5, 2, 2);
    ctx.beginPath();
    ctx.arc(x, y + 0.5, 3, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
}

const LEGEND = [['you', 'You'], ['bed', 'Bed'], ['village', 'Village'], ['portal', 'Portal'], ['friend', 'Friend']];

function drawLegend(ctx, r) {
  const each = r.w / LEGEND.length;
  ctx.font = '700 12px system-ui';
  LEGEND.forEach(([kind, name], i) => {
    const w = MARK + 5 + ctx.measureText(name).width;
    const x = r.x + i * each + Math.max(0, (each - w) / 2);
    drawMark(ctx, kind, x + MARK / 2, r.y + r.h / 2);
    words(ctx, name, x + MARK + 5, r.y + r.h / 2 + 4, each - MARK - 5, 12, SOFT);
  });
}

/** A plus or a minus on a button; dim when there is no further step. */
function zoomButton(ctx, r, plus, on) {
  button(ctx, r, '', on ? 'slate' : 'off');
  const cx = r.x + r.w / 2;
  const cy = r.y + (r.h - 3) / 2;
  ctx.fillStyle = on ? '#fff' : '#8fa398';
  ctx.fillRect(cx - 9, cy - 2, 18, 4);
  if (plus) ctx.fillRect(cx - 2, cy - 9, 4, 18);
}

export function drawBigMap(ctx, world, ui, player, walkers) {
  const L = mapLayout(W, H);
  const hits = ui.mapHit = [];
  const open = ui.mapOpen;
  const view = fixView(open.view, world.w, L.area);
  shade(ctx);
  windowBox(ctx, L.win);
  ui.panelRect = L.win;
  words(ctx, 'Map', L.title.x, L.title.y + L.title.h / 2 + 8, L.title.w, 22, GOLD);
  if (L.title.w > 260) {
    words(ctx, 'Drag to look around', L.title.x + 60, L.title.y + L.title.h / 2 + 6, L.title.w - 70, 13, SOFT, 'left', 600);
  }

  button(ctx, L.me, 'Me', 'green', 16);
  const i = view.steps.indexOf(view.zoom);
  zoomButton(ctx, L.zoomOut, false, i > 0);
  zoomButton(ctx, L.zoomIn, true, i < view.steps.length - 1);
  closeButton(ctx, L.close, hits);
  hits.push({ kind: 'me', ...L.me }, { kind: 'out', ...L.zoomOut }, { kind: 'in', ...L.zoomIn });

  const a = L.area;
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x, a.y, a.w, a.h);
  ctx.clip();
  drawFog(ctx, view, a);
  drawPicture(ctx, world, open, a);
  ctx.font = '700 11px system-ui';
  const marks = placeMarks(mapMarks(world, player, walkers), view, world.w, a, (t) => ctx.measureText(t).width);
  for (const m of marks) {
    if (!m.label) continue;
    box(ctx, m.label, 5, 'rgba(6,14,10,0.82)');
    words(ctx, m.name, m.label.x + m.label.w / 2, m.label.y + 11, m.label.w - 6, 11, '#fff', 'center');
  }
  // The most important last, so it lies on top.
  for (let k = marks.length - 1; k >= 0; k--) drawMark(ctx, marks[k].kind, marks[k].sx, marks[k].sy, marks[k].facing);
  ctx.restore();
  outline(ctx, { x: a.x - 2, y: a.y - 2, w: a.w + 4, h: a.h + 4 }, 4, '#5d9a74', 2);
  drawLegend(ctx, L.legend);
}

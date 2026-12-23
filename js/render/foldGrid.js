/**
 * A scrolling grid of slots with families that open into a tray. Creative and
 * Craft both draw through this; the rows come from content/families.js.
 */
import { clipRect } from '../ui/swipe.js';
import { roundRect } from './index.js';

const EDGE = '#ffd873';
const TRAY = '#3a3413';

/**
 * Draws the rows showing at `scroll` (which may be between two), cut cleanly at
 * the window's edges. `paint(cell, x, y, hit)` draws one slot; `hit` is the
 * part of it a tap can reach.
 */
export function drawFoldGrid(ctx, rows, { area, cell, gap, scroll }, paint) {
  const step = cell + gap;
  const top = Math.floor(scroll);
  const shift = Math.round((scroll - top) * step);
  const last = Math.min(rows.length, top + Math.round((area.h + gap) / step) + (shift ? 1 : 0));
  ctx.save();
  ctx.beginPath();
  // Room for the selection ring and the tray's frame.
  ctx.rect(area.x - 4, area.y - 3, area.w + 8, area.h + 6);
  ctx.clip();
  trayBoxes(ctx, rows, top, last, area, cell, gap, shift);
  for (let r = top; r < last; r++) {
    const y = area.y + (r - top) * step - shift;
    rows[r].cells.forEach((c, i) => {
      const x = area.x + i * step;
      const hit = clipRect({ x, y, w: cell, h: cell }, area);
      if (hit) paint(c, x, y, hit, r);
    });
  }
  ctx.restore();
}

/** A frame round each open tray, with a point up at the slot it came from. */
function trayBoxes(ctx, rows, top, last, area, cell, gap, shift) {
  const step = cell + gap;
  for (let r = 0; r < rows.length; r++) {
    const t = rows[r].tray;
    if (!t || !t.first) continue;
    let end = r;
    while (!rows[end].tray.last) end++;
    if (end < top || r > last) continue;
    const y = area.y + (r - top) * step - shift;
    const h = (end - r + 1) * step - gap;
    const w = t.span * step - gap;
    ctx.fillStyle = TRAY;
    roundRect(ctx, area.x - 3, y - 2, w + 6, h + 4, 8);
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 2;
    roundRect(ctx, area.x - 3, y - 2, w + 6, h + 4, 8);
    ctx.stroke();
    const cx = area.x + t.from * step + cell / 2;
    ctx.fillStyle = EDGE;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y - 2);
    ctx.lineTo(cx, y - 8);
    ctx.lineTo(cx + 8, y - 2);
    ctx.fill();
  }
}

/** The corner that says a slot opens: an arrow and how many are inside. */
export function familyMark(ctx, x, y, cell, count, open) {
  ctx.font = '800 11px system-ui';
  // Worked out, not measured: this is drawn on many slots every frame.
  const w = 15 + String(count).length * 7;
  const bx = x + cell - w - 1;
  ctx.fillStyle = EDGE;
  ctx.fillRect(bx, y + 1, w, 13);
  ctx.fillStyle = '#2a1e00';
  const ax = bx + 6;
  const ay = y + 7.5;
  const d = open ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(ax - 4, ay - 2.5 * d);
  ctx.lineTo(ax + 4, ay - 2.5 * d);
  ctx.lineTo(ax, ay + 3 * d);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.fillText(String(count), x + cell - 4, y + 11.5);
}

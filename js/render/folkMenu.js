/**
 * The two villager windows: the House Sign's list, and a chat with trades.
 * Clickable rects go on ui.folkHit for the controller.
 */
import { W, H } from '../core/constants.js';
import { villagerOf, VILLAGERS } from '../content/villagers.js';
import { EAST_LINES } from '../content/eastFolk.js';
import { itemName } from '../content/items.js';
import { houseAt, livesIn, residents, residentName, tradesOf, spareCount } from '../interact/villagers.js';
import { windowRect } from './menuLayout.js';
import { words, box, outline, button, shade, windowBox, closeButton } from './menus.js';
import { drawItemIcon } from './index.js';

const SOFT = '#c4e6d2';
const GOLD = '#ffd873';

function frame(ctx, ui, height, title, hits) {
  const full = windowRect(W, H);
  const h = Math.min(full.h, height);
  const win = { x: full.x, y: full.y + (full.h - h) / 2, w: full.w, h };
  shade(ctx);
  windowBox(ctx, win);
  ui.panelRect = win;
  words(ctx, title, win.x + 16, win.y + 33, win.w - 76, 19, GOLD);
  closeButton(ctx, { x: win.x + win.w - 46, y: win.y + 8, w: 36, h: 36 }, hits);
  return win;
}

function mark(ctx, x, y, ok) {
  ctx.fillStyle = ok === true ? '#3f9e54' : ok === false ? '#b8443a' : '#4a5a52';
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (ok === true) { ctx.moveTo(x - 5, y); ctx.lineTo(x - 1, y + 4); ctx.lineTo(x + 5, y - 4); }
  else if (ok === false) { ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4); }
  else { ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); }
  ctx.stroke();
}

/** The lines under the list: who lives here, or who could. */
function status(world, open, report) {
  const home = livesIn(world.meta, report, open.x, open.y);
  if (home) {
    return [residentName(home.kind) + ' lives here.', report.ok ? '' : 'Please fix the things marked with a cross.'];
  }
  if (!report.ok) return ['Nobody lives here yet.', 'Fix the things with a cross, then tap again.'];
  const free = VILLAGERS.filter(v => !residents(world.meta).some(q => q.kind === v.kind));
  if (!free.length) return ['A lovely house!', 'All four villagers already have homes.'];
  const next = free.find(v => v.ready(world.meta));
  if (next) return ['This house is ready!', 'Someone will move in some morning.'];
  return ['This house is ready!', 'Someone moves in when you: ' + free.map(v => v.wants).join(', or ') + '.'];
}

function wrapWords(ctx, text, maxW, px) {
  ctx.font = '600 ' + px + 'px system-ui, sans-serif';
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawHouse(ctx, world, ui, hits) {
  const open = ui.folkOpen;
  // The room is looked at when the window opens and about once a second.
  const now = performance.now();
  if (!open.report || now - open.at > 1000) {
    open.report = houseAt(world, open.x, open.y);
    open.at = now;
  }
  const report = open.report;
  const row = 27;
  const win = frame(ctx, ui, 56 + report.checks.length * row + 86, 'House Sign', hits);
  let y = win.y + 54;
  for (const c of report.checks) {
    mark(ctx, win.x + 28, y + row / 2, c.ok);
    words(ctx, c.ok === false ? 'Needs: ' + c.label : c.label, win.x + 48, y + row / 2 + 5, win.w - 64, 14,
      c.ok === true ? '#f2fff7' : c.ok === false ? '#ffb4a8' : '#8fae9d', 'left', 600);
    y += row;
  }
  const [head, rest] = status(world, open, report);
  words(ctx, head, win.x + 18, y + 24, win.w - 36, 16, GOLD);
  wrapWords(ctx, rest, win.w - 36, 13).slice(0, 3).forEach((l, i) => {
    words(ctx, l, win.x + 18, y + 44 + i * 17, win.w - 36, 13, SOFT, 'left', 600);
  });
}

function itemChip(ctx, x, y, w, [id, n]) {
  drawItemIcon(ctx, x, y, 30, id);
  words(ctx, n + ' ' + itemName(id), x + 34, y + 20, w - 36, 13);
}

function drawTalk(ctx, ui, inv, hits) {
  const open = ui.folkOpen;
  const v = villagerOf(open.kind);
  const resident = open.resident;
  const narrow = W <= H;
  const rowH = narrow ? 92 : 62;
  const trades = tradesOf(resident, open.day);
  const win = frame(ctx, ui, 108 + trades.length * (rowH + 8) + 6, resident.name ? resident.name + ' the ' + v.job : residentName(v.kind), hits);
  const lines = resident.wear != null ? EAST_LINES : v.lines;
  const say = resident.bad != null ? 'My house needs ' + resident.need + '.' : open.say || lines[open.line % lines.length];
  const bubble = { x: win.x + 12, y: win.y + 50, w: win.w - 24, h: 46 };
  box(ctx, bubble, 12, '#f2fff7');
  words(ctx, say, bubble.x + bubble.w / 2, bubble.y + 29, bubble.w - 20, 15, '#12301f', 'center', 700);
  let y = bubble.y + bubble.h + 10;
  trades.forEach((t, i) => {
    const r = { x: win.x + 12, y, w: win.w - 24, h: rowH };
    box(ctx, r, 10, '#0c2116');
    outline(ctx, r, 10, '#2f5c41', 1.5);
    const have = spareCount(inv, t.give[0]);
    const can = have >= t.give[1];
    const btn = { x: r.x + r.w - 98, y: r.y + r.h - (narrow ? 42 : 50), w: 90, h: 38 };
    const half = narrow ? (r.w - 16) / 2 : (r.w - 110) / 2;
    words(ctx, 'Give', r.x + 8, r.y + 14, 40, 11, SOFT, 'left', 600);
    itemChip(ctx, r.x + 8, r.y + 18, half - 10, t.give);
    words(ctx, 'Get', r.x + 8 + half, r.y + 14, 40, 11, GOLD, 'left', 600);
    itemChip(ctx, r.x + 8 + half, r.y + 18, half - 6, t.get);
    words(ctx, 'You have ' + have, r.x + 8, r.y + r.h - (narrow ? 18 : 6), narrow ? r.w - 114 : half, 11,
      can ? SOFT : '#ffb4a8', 'left', 600);
    if (t.next) {
      // Tall rows have room above "You have"; short ones beside it, under what you get.
      const at = narrow ? [r.x + 8, r.y + 60, r.w - 114] : [r.x + 8 + half, r.y + r.h - 6, half - 6];
      words(ctx, 'Tomorrow: ' + itemName(t.next[0]), at[0], at[1], at[2], 11, SOFT, 'left', 600);
    }
    button(ctx, btn, 'Trade', can ? 'green' : 'slate', 15);
    hits.push({ kind: 'trade', i, ...btn });
    y += rowH + 8;
  });
}

export function drawFolkPanel(ctx, world, ui, inv) {
  const hits = ui.folkHit = [];
  if (ui.folkOpen.type === 'house') drawHouse(ctx, world, ui, hits);
  else drawTalk(ctx, ui, inv, hits);
}

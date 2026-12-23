/** Draws the guide card and its arrow, the achievement banner and the Achievements window. */
import { W, H } from '../core/constants.js';
import { ACHIEVEMENTS } from '../content/milestones.js';
import { windowBox, closeButton, button, words, box, outline, shade, arrow } from './menus.js';
import { drawCached } from './hudDraw.js';
import { guideLayout, bannerRect, awardsLayout } from './guideLayout.js';
import { swipeList } from '../ui/swipe.js';

/** The card holds still, so it is painted once and copied until its words change. */
export function drawGuideCard(ctx, card) {
  const L = guideLayout(W, H, card.ask);
  const r = L.card;
  const key = [card.ask, card.title, card.how, card.done, W, H].join('|');
  drawCached(ctx, 'guide', r.x - 1, r.y - 1, r.w + 2, r.h + 2, key, (g) => paintGuideCard(g, card, L));
  return L;
}

function paintGuideCard(ctx, card, L) {
  box(ctx, L.card, 10, 'rgba(10,36,24,0.93)');
  outline(ctx, L.card, 10, '#b99c3a', 2);
  const t = L.text;
  const mid = t.y + t.h / 2;
  if (card.ask) {
    words(ctx, 'Want a quick tour?', t.x, mid + 5, t.w, 15, '#ffe9a3', 'left', 800);
    button(ctx, L.yes, 'Show me', 'green', 14);
    button(ctx, L.no, 'Skip', 'slate', 14);
    return;
  }
  words(ctx, card.title, t.x, mid - 3, t.w, 14, card.done ? '#8dffb0' : '#ffe9a3', 'left', 800);
  words(ctx, card.how, t.x, mid + 15, t.w, 12, '#e8fff0', 'left', 600);
  closeButton(ctx, L.close, []);
}

/** A gold arrow over `r` (or `inside` its left end), bobbing unless the player asked for less movement. */
export function drawArrow(ctx, r, still, inside) {
  const bob = still ? 0 : Math.sin(performance.now() / 220) * 4;
  let x = r.x + r.w / 2;
  let tip = r.y - 3 + bob;
  ctx.save();
  if (inside) {
    ctx.translate(r.x + 46 + bob, r.y + r.h / 2 - 1);
    ctx.rotate(-Math.PI / 2);
    x = 0;
    tip = 0;
  }
  ctx.beginPath();
  ctx.moveTo(x, tip);
  ctx.lineTo(x - 13, tip - 14);
  ctx.lineTo(x - 5, tip - 14);
  ctx.lineTo(x - 5, tip - 28);
  ctx.lineTo(x + 5, tip - 28);
  ctx.lineTo(x + 5, tip - 14);
  ctx.lineTo(x + 13, tip - 14);
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.strokeStyle = '#3a2800';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function drawBanner(ctx, id, alpha, drawItemIcon) {
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  const r = bannerRect(W, H);
  ctx.globalAlpha = alpha;
  box(ctx, r, 12, '#173d29');
  outline(ctx, r, 12, '#ffd23f', 2.5);
  box(ctx, { x: r.x + 7, y: r.y + 6, w: 36, h: 36 }, 8, '#0a1a13');
  drawItemIcon(ctx, r.x + 11, r.y + 10, 28, a.icon);
  words(ctx, 'Achievement!', r.x + 52, r.y + 19, r.w - 62, 11, '#ffd23f', 'left', 800);
  words(ctx, a.name, r.x + 52, r.y + 38, r.w - 62, 15, '#f2fff7', 'left', 800);
  ctx.globalAlpha = 1;
}

export function drawAwardsPanel(ctx, meta, ui, drawItemIcon) {
  const L = awardsLayout(W, H, ACHIEVEMENTS.length);
  const got = meta.milestones || {};
  const hits = ui.awardsHit = [];
  shade(ctx);
  windowBox(ctx, L.win);
  ui.panelRect = { ...L.win };
  const n = ACHIEVEMENTS.filter(a => got[a.id]).length;
  words(ctx, 'Achievements', L.win.x + 16, L.win.y + 32, L.win.w - 160, 19, '#f2fff7', 'left', 800);
  words(ctx, n + ' of ' + ACHIEVEMENTS.length, L.close.x - 12, L.win.y + 32, 100, 15, '#ffd23f', 'right', 800);
  closeButton(ctx, L.close, hits);

  ui.awardsScroll = Math.max(0, Math.min(L.maxScroll, ui.awardsScroll || 0));
  const step = L.rowH + L.gap;
  const view = { x: L.area.x, y: L.area.y, w: L.area.w, h: L.rows * step - L.gap };
  swipeList(ui, {
    key: 'awards', area: view, step, max: L.maxScroll,
    live: () => !!ui.awardsOpen, get: () => ui.awardsScroll, set: (v) => { ui.awardsScroll = v; },
  });
  const top = Math.floor(ui.awardsScroll);
  const shift = Math.round((ui.awardsScroll - top) * step);
  const start = top * L.cols;
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x - 2, view.y, view.w + 4, view.h);
  ctx.clip();
  ACHIEVEMENTS.slice(start, start + L.cols * (L.rows + (shift ? 1 : 0))).forEach((a, i) => {
    const r = {
      x: L.area.x + (i % L.cols) * (L.cellW + L.gap),
      y: L.area.y + Math.floor(i / L.cols) * step - shift,
      w: L.cellW, h: L.rowH,
    };
    const on = !!got[a.id];
    box(ctx, r, 10, on ? '#24492c' : '#0e1d16');
    if (on) outline(ctx, r, 10, '#b99c3a', 1.5);
    ctx.globalAlpha = on ? 1 : 0.35;
    drawItemIcon(ctx, r.x + 8, r.y + 9, 36, a.icon);
    ctx.globalAlpha = 1;
    words(ctx, a.name, r.x + 52, r.y + 23, r.w - 60, 14, on ? '#ffe9a3' : '#8fa89a', 'left', 800);
    words(ctx, a.line, r.x + 52, r.y + 42, r.w - 60, 12, on ? '#f2fff7' : '#b4cabd', 'left', 600);
  });
  ctx.restore();
  if (L.maxScroll > 0) {
    arrow(ctx, L.up, -1, ui.awardsScroll > 0);
    arrow(ctx, L.down, 1, ui.awardsScroll < L.maxScroll);
    hits.push({ kind: 'scroll', dir: -1, ...L.up });
    hits.push({ kind: 'scroll', dir: 1, ...L.down });
  }
}

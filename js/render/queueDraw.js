/**
 * The list of things he is making: a strip on the play screen, a row in the
 * Craft window, and the ring over the bench. The layout is pure.
 */
import { ITEM_SECS } from '../interact/craftQueue.js';
import { chromeLayout, trayEnd, STICK } from './hudLayout.js';
import { guideLayout } from './guideLayout.js';

export const QUEUE_CELL = 34;
const GAP = 3;

/** Play screen: down the left edge on a wide screen, across under the guide card on a tall one. */
export function queueStripLayout(W, H, n) {
  const menu = chromeLayout(W, H).menu;
  const step = QUEUE_CELL + GAP;
  const out = [];
  let x = menu.x;
  let y;
  let cols = n;
  if (W > H) {
    // Under the coordinates (and any opened buttons), above the thumbstick.
    const opened = trayEnd(W, H);
    y = Math.max(menu.y + menu.h + 24, opened && opened + 6);
    const rows = Math.max(1, Math.floor((H - STICK.up - STICK.r - 1 - y + GAP) / step));
    cols = Math.ceil(n / rows);
  } else {
    const card = guideLayout(W, H).card;
    y = card.y + card.h + 6;
    x = (W - (8 * step - GAP)) / 2;
  }
  for (let i = 0; i < n; i++) {
    out.push({ i, x: x + (i % cols) * step, y: y + Math.floor(i / cols) * step, w: QUEUE_CELL, h: QUEUE_CELL });
  }
  return out;
}

/** One job: its picture, how many are left, a red cross to say a tap stops it. */
export function drawQueueCell(ctx, r, job, frac, drawItemIcon) {
  ctx.fillStyle = 'rgba(8,22,14,0.86)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (frac > 0) {
    const h = Math.round((r.h - 2) * Math.min(1, frac));
    ctx.fillStyle = 'rgba(90,190,70,0.75)';
    ctx.fillRect(r.x + 1, r.y + r.h - 1 - h, r.w - 2, h);
  }
  drawItemIcon(ctx, r.x + 6, r.y + 5, r.w - 12, job.recipe.out[0]);
  ctx.strokeStyle = frac > 0 ? '#ffd85a' : 'rgba(190,230,200,0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);

  ctx.fillStyle = '#c0392b';
  ctx.fillRect(r.x + r.w - 11, r.y, 11, 11);
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(r.x + r.w - 8, r.y + 3);
  ctx.lineTo(r.x + r.w - 3, r.y + 8);
  ctx.moveTo(r.x + r.w - 3, r.y + 3);
  ctx.lineTo(r.x + r.w - 8, r.y + 8);
  ctx.stroke();

  ctx.font = '800 11px system-ui';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  const count = String(job.left * (job.recipe.out[1] || 1));
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(count, r.x + r.w - 2, r.y + r.h - 3, r.w - 4);
  ctx.fillStyle = '#fff';
  ctx.fillText(count, r.x + r.w - 2, r.y + r.h - 3, r.w - 4);
  ctx.textAlign = 'left';
}

/** The cells of `rects` filled with the queue; returns what can be tapped. */
export function drawQueueCells(ctx, rects, q, drawItemIcon, kind) {
  return rects.map((r, i) => {
    drawQueueCell(ctx, r, q.jobs[i], i ? 0 : q.prog / ITEM_SECS, drawItemIcon);
    return { kind, ...r, i };
  });
}

export function drawPlayQueue(ctx, ui, W, H, show, drawItemIcon) {
  const q = ui.craftQueue;
  ui.queueHit = show && q && q.jobs.length
    ? drawQueueCells(ctx, queueStripLayout(W, H, q.jobs.length), q, drawItemIcon, 'queued')
    : [];
}

/** How far along the thing on the bench is. */
export function drawWorkRing(ctx, x, y, frac) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(6,14,10,0.75)';
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffd85a';
  ctx.beginPath();
  ctx.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  ctx.stroke();
}

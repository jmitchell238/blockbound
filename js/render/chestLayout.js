/**
 * Pure layout for the chest window — no canvas, no browser globals, so the
 * geometry can be unit-tested in node. Landscape: chest on the left with its
 * buttons, pockets on the right. Portrait: chest on top.
 */
import { windowRect, grid } from './menuLayout.js';

const CHEST_COLS = 4;
const CHEST_ROWS = 4;
const BAG_COLS = 8;
/** A label sits this far above the first row of its grid. */
const LABEL_GAP = 16;

/**
 * @param {number} W viewport width in render units
 * @param {number} H viewport height in render units
 * @param {number} bagLen number of backpack slots
 * @param {number} hotbarLen number of hotbar slots
 */
export function chestPanelLayout(W, H, bagLen, hotbarLen) {
  const landscape = W > H;
  const panel = windowRect(W, H);
  const cell = 40;
  const chestGap = 6;
  const gap = 4;
  const span = (n, g) => n * (cell + g) - g;
  const chestSpan = span(CHEST_COLS, chestGap);
  const invSpan = span(Math.max(hotbarLen, BAG_COLS), gap);
  const top = panel.y + 52;

  const chestX = panel.x + (landscape ? (panel.w - chestSpan - 20 - invSpan) / 2 : (panel.w - invSpan) / 2);
  const chestSlotsY = top + LABEL_GAP;
  const invX = landscape ? chestX + chestSpan + 20 : chestX;
  const hotbarY = (landscape ? top : chestSlotsY + span(CHEST_ROWS, chestGap) + 10) + LABEL_GAP;
  const bagSlotsY = hotbarY + cell + 12 + LABEL_GAP;

  const buttons = landscape
    ? {
      match: { x: chestX, y: chestSlotsY + chestSpan + 8, w: chestSpan, h: 36 },
      take: { x: chestX, y: chestSlotsY + chestSpan + 48, w: chestSpan, h: 36 },
    }
    : {
      match: { x: chestX + chestSpan + 10, y: chestSlotsY, w: invSpan - chestSpan - 10, h: 44 },
      take: { x: chestX + chestSpan + 10, y: chestSlotsY + 54, w: invSpan - chestSpan - 10, h: 44 },
    };

  const gridBottom = bagSlotsY + Math.ceil(bagLen / BAG_COLS) * (cell + gap) - gap;
  const footerY = Math.min(panel.y + panel.h - 14, Math.max(gridBottom, buttons.take.y + buttons.take.h) + 24);

  return {
    landscape,
    cell,
    gap,
    panel,
    close: { x: panel.x + panel.w - 46, y: panel.y + 8, w: 36, h: 36 },
    buttons,
    chestSlots: grid(CHEST_COLS * CHEST_ROWS, chestX, chestSlotsY, CHEST_COLS, cell, chestGap),
    hotbarSlots: grid(hotbarLen, invX, hotbarY, hotbarLen, cell, gap),
    bagSlots: grid(bagLen, invX, bagSlotsY, BAG_COLS, cell, gap),
    labels: {
      title: { x: panel.x + 16, y: panel.y + 32 },
      headerHint: { x: panel.x + 90, y: panel.y + 31 },
      chest: { x: chestX, y: chestSlotsY - 5 },
      hotbar: { x: invX, y: hotbarY - 5 },
      bag: { x: invX, y: bagSlotsY - 5 },
      footer: { x: panel.x + panel.w / 2, y: footerY },
    },
  };
}

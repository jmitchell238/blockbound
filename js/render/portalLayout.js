/** Where everything in the portal window sits. Pure, like menuLayout.js. */
import { windowRect } from './menuLayout.js';

const rect = (x, y, w, h) => ({ x, y, w, h });
const CARD_H = 92;
const GAP = 8;

export function portalLayout(W, H) {
  const win = windowRect(W, H);
  const body = rect(win.x + 12, win.y + 52, win.w - 24, win.h - 60);
  const cols = body.w >= 520 ? 2 : 1;
  const cardW = (body.w - (cols - 1) * GAP) / cols;
  const here = rect(body.x, body.y, body.w, 40);
  const listY = body.y + here.h + GAP;
  const footY = body.y + body.h - 36;
  const rows = Math.max(1, Math.floor((footY - GAP - listY + GAP) / (CARD_H + GAP)));
  const cards = [];
  for (let i = 0; i < rows * cols; i++) {
    const x = body.x + (i % cols) * (cardW + GAP);
    const y = listY + Math.floor(i / cols) * (CARD_H + GAP);
    const textX = x + 94;
    const textW = cardW - 100;
    const goW = Math.round((textW - 6) * 0.52);
    cards.push({
      ...rect(x, y, cardW, CARD_H),
      picture: rect(x + 6, y + 6, 80, 80),
      textX, textW,
      go: rect(textX, y + 50, goW, 36),
      rename: rect(textX + goW + 6, y + 50, textW - goW - 6, 36),
    });
  }
  return {
    win,
    cols,
    rows,
    close: rect(win.x + win.w - 46, win.y + 8, 36, 36),
    title: { x: win.x + 16, y: win.y + 33, w: win.w - 76 },
    here,
    hereRename: rect(here.x + here.w - 106, here.y + 3, 100, 34),
    cards,
    up: rect(body.x, footY, 52, 36),
    down: rect(body.x + body.w - 52, footY, 52, 36),
    foot: { x: body.x + body.w / 2, y: footY + 23, w: body.w - 120 },
  };
}

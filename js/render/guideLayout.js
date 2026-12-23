/**
 * Where the guide card, the achievement banner, the pause panel and the
 * Achievements window sit. Pure, so drawing, taps and tests read one set.
 */
import { CHROME, chromeLayout } from './hudLayout.js';
import { windowRect } from './menuLayout.js';

const rect = (x, y, w, h) => ({ x, y, w, h });

/** The minimap and its frame take this much of the top right. */
export const MINIMAP = { w: 104, y: 32, h: 64 };

export function guideLayout(W, H, ask) {
  const landscape = W > H;
  const { menu, cheats } = chromeLayout(W, H, { cheats: CHROME.row });
  // Under the row of cheat buttons, when there is one.
  const under = cheats.length ? cheats[0].y + cheats[0].h + 6 : 0;
  let card;
  if (landscape) {
    // Between the Menu button and the minimap, above the toast.
    const left = menu.x + menu.w + 8;
    const right = W - MINIMAP.w - 8;
    const w = Math.min(460, right - left);
    card = rect(Math.max(left, Math.min(right - w, (W - w) / 2)), Math.max(4 + CHROME.top, under), w, 50);
  } else {
    // Under the toast; the top row is too narrow.
    card = rect(8, Math.max(142, menu.y + menu.h + 30, under), W - 16, 58);
  }
  const bh = 38;
  const by = card.y + (card.h - bh) / 2;
  if (ask) {
    const bw = 88;
    const no = rect(card.x + card.w - bw - 8, by, bw, bh);
    const yes = rect(no.x - bw - 6, by, bw, bh);
    return { card, yes, no, text: rect(card.x + 12, card.y, yes.x - card.x - 18, card.h) };
  }
  const close = rect(card.x + card.w - 42, by, 36, bh);
  return { card, close, text: rect(card.x + 12, card.y, close.x - card.x - 18, card.h) };
}

export function bannerRect(W, H) {
  const w = Math.min(310, W - 16);
  return rect((W - w) / 2, W > H ? 58 : 90, w, 48);
}

export function pauseLayout(W, H) {
  // Held upright, the Bag, Craft and Use buttons stand below the middle.
  const top = W > H ? H / 2 - 125 : Math.max(56, H / 2 - 240);
  const panel = rect(W / 2 - 160, top, 320, 250);
  return {
    panel,
    keep: rect(panel.x + 40, panel.y + 54, panel.w - 80, 48),
    awards: rect(panel.x + 40, panel.y + 112, panel.w - 80, 40),
    // A real button is laid here (main.js), not drawn on the canvas.
    backup: rect(panel.x + 40, panel.y + 162, panel.w - 80, 44),
  };
}

export function awardsLayout(W, H, count) {
  const landscape = W > H;
  const win = windowRect(W, H);
  const close = rect(win.x + win.w - 46, win.y + 8, 36, 36);
  const area = rect(win.x + 12, win.y + 52, win.w - 24 - 42, win.h - 62);
  const cols = landscape ? 2 : 1;
  const gap = 6;
  const rowH = 54;
  const rows = Math.max(1, Math.floor((area.h + gap) / (rowH + gap)));
  const cellW = (area.w - gap * (cols - 1)) / cols;
  const up = rect(area.x + area.w + 6, area.y, 36, 44);
  const down = rect(up.x, area.y + area.h - 44, 36, 44);
  return {
    win, close, area, cols, rows, rowH, gap, cellW, up, down,
    maxScroll: Math.max(0, Math.ceil(count / cols) - rows),
  };
}

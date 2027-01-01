/**
 * Where the guide card, the achievement banner, and the
 * Achievements window sit. Pure, so drawing, taps and tests read one set.
 */
import { CHROME, MINIMAP, chromeLayout, toastTop } from './hudLayout.js';
import { windowRect } from './menuLayout.js';

export { MINIMAP };

const rect = (x, y, w, h) => ({ x, y, w, h });

export function guideLayout(W, H, ask) {
  const landscape = W > H;
  const { menu, cheats } = chromeLayout(W, H, { cheats: CHROME.row });
  const { left: inL, right: inR } = CHROME;
  // Under the row of cheat buttons, when there is one.
  const under = cheats.length ? cheats[0].y + cheats[0].h + 6 : 0;
  let card;
  if (landscape) {
    // Between the Menu button and the minimap, above the toast.
    const left = menu.x + menu.w + 8;
    const right = W - MINIMAP.w - 8 - inR;
    const w = Math.min(460, right - left);
    card = rect(Math.max(left, Math.min(right - w, (W - w) / 2)), Math.max(4 + CHROME.top, under), w, 50);
  } else {
    // Under the toast; the top row is too narrow.
    card = rect(8 + inL, Math.max(toastTop(W, H) + 38, menu.y + menu.h + 30), W - 16 - inL - inR, 58);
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
  const { left, top, right } = CHROME;
  const w = Math.min(310, W - 16 - left - right);
  // On a tall screen the cheat buttons come first.
  const y = W > H ? 58 + top : CHROME.row || CHROME.undo ? toastTop(W, H) : 90 + top;
  return rect(left + (W - left - right - w) / 2, y, w, 48);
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

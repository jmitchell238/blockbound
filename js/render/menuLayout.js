/**
 * Where everything in the menu window sits. Pure, so drawing, hit tests and
 * unit tests all read the same rects.
 */

const rect = (x, y, w, h) => ({ x, y, w, h });

export function windowRect(W, H) {
  const landscape = W > H;
  const w = landscape ? Math.min(620, W - 16) : Math.min(374, W - 12);
  const h = landscape ? Math.min(388, H - 12) : Math.min(640, H - 12);
  return rect((W - w) / 2, (H - h) / 2, w, h);
}

/** Window, tab buttons, close button and the area below them. */
export function menuFrame(W, H, tabCount = 2) {
  const win = windowRect(W, H);
  const gap = 4;
  const tabW = Math.min(124, (win.w - 24 - 40 - gap * tabCount) / tabCount);
  const tabs = [];
  for (let i = 0; i < tabCount; i++) tabs.push(rect(win.x + 12 + i * (tabW + gap), win.y + 8, tabW, 36));
  return {
    landscape: W > H,
    win,
    tabs,
    close: rect(win.x + win.w - 46, win.y + 8, 36, 36),
    body: rect(win.x + 12, win.y + 52, win.w - 24, win.h - 60),
  };
}

export function grid(count, x, y, cols, cell, gap) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ i, x: x + (i % cols) * (cell + gap), y: y + Math.floor(i / cols) * (cell + gap), w: cell, h: cell });
  }
  return out;
}

export function craftLayout(W, H) {
  const f = menuFrame(W, H);
  const b = f.body;
  const cell = 46;
  const gap = 6;
  const detailW = f.landscape ? 226 : b.w;
  const leftW = f.landscape ? b.w - detailW - 10 : b.w;
  const next = rect(b.x, b.y, leftW, 34);
  const groupW = (leftW - 5 * 4) / 6;
  const groups = [0, 1, 2, 3, 4, 5].map(i => rect(b.x + i * (groupW + 4), b.y + 38, groupW, 40));
  const detail = f.landscape
    ? rect(b.x + leftW + 10, b.y, detailW, b.h)
    : rect(b.x, b.y + b.h - 244, b.w, 244);
  const canOnly = rect(b.x, (f.landscape ? b.y + b.h : detail.y - 4) - 34, 170, 34);
  const gridTop = b.y + 84;
  const rows = Math.max(1, Math.floor((canOnly.y - 4 - gridTop + gap) / (cell + gap)));
  const cols = Math.floor((leftW - 42 + gap) / (cell + gap));
  const area = rect(b.x, gridTop, cols * (cell + gap) - gap, rows * (cell + gap) - gap);
  const up = rect(area.x + area.w + 6, area.y, 36, 44);
  const down = rect(up.x, area.y + area.h - 44, 36, 44);

  const d = detail;
  const qtyY = d.y + d.h - 92;
  return {
    ...f,
    next, groups, canOnly, area, up, down, cell, gap, cols, rows, detail,
    picture: rect(d.x + 8, d.y + 8, 48, 48),
    back: rect(d.x + d.w - 40, d.y + 6, 34, 34),
    ingredientsY: d.y + 64,
    stationY: d.y + 134,
    chestNoteY: d.y + 148,
    minus: rect(d.x + 8, qtyY, 40, 36),
    count: rect(d.x + 52, qtyY, 48, 36),
    plus: rect(d.x + 104, qtyY, 40, 36),
    max: rect(d.x + 150, qtyY, d.w - 158, 36),
    craft: rect(d.x + 8, d.y + d.h - 50, d.w - 16, 44),
  };
}

export function bagLayout(W, H, bagLen = 24, hotbarLen = 8) {
  const f = menuFrame(W, H);
  const b = f.body;
  const cols = f.landscape ? 12 : 8;
  const gap = 4;
  const cell = Math.min(46, Math.floor((b.w - (cols - 1) * gap) / cols));
  const span = (n) => n * (cell + gap) - gap;
  const hotX = b.x + (b.w - span(hotbarLen)) / 2;
  const bagX = b.x + (b.w - span(cols)) / 2;
  const hotY = b.y + 18;
  const rowY = hotY + cell + 8;
  // A tall screen gives the buttons a row of their own, under the label.
  const btnY = f.landscape ? rowY : rowY + 18;
  const bagY = btnY + 42;
  const gridBottom = bagY + Math.ceil(bagLen / cols) * (cell + gap) - gap;
  const infoY = Math.min(gridBottom + 8, b.y + b.h - 56);
  const infoH = Math.min(112, b.y + b.h - infoY);
  // The hero stands beside the details when there is height for him.
  const heroW = infoH >= 90 ? 80 : 0;
  const right = bagX + span(cols);
  const putW = f.landscape ? 110 : right - bagX - 80 - 132 - 8;
  return {
    ...f,
    cell,
    hotbarLabel: { x: hotX, y: b.y + 12 },
    hotbarSlots: grid(hotbarLen, hotX, hotY, hotbarLen, cell, gap),
    bagLabel: { x: bagX, y: f.landscape ? rowY + 22 : rowY + 12 },
    put: rect(right - 132 - 80 - 8 - putW, btnY, putW, 36),
    sort: rect(right - 132 - 4 - 80, btnY, 80, 36),
    stow: rect(right - 132, btnY, 132, 36),
    bagSlots: grid(bagLen, bagX, bagY, cols, cell, gap),
    hero: heroW ? rect(b.x, infoY, heroW, infoH) : null,
    info: rect(b.x + (heroW ? heroW + 6 : 0), infoY, b.w - (heroW ? heroW + 6 : 0), infoH),
    half: rect(b.x + b.w - 80, infoY + infoH - 40, 74, 34),
  };
}

export function creativeLayout(W, H, bagLen = 24, hotbarLen = 8) {
  const f = menuFrame(W, H, 3);
  const b = f.body;
  const cols = f.landscape ? 12 : 8;
  const gap = 4;
  const cell = f.landscape ? 38 : 40;
  const span = (n) => n * (cell + gap) - gap;
  const bagRows = Math.ceil(bagLen / cols);
  const invH = 16 + (bagRows + 1) * (cell + gap) + 4;
  const invY = b.y + b.h - invH;
  const hotY = invY + 16;
  const up = rect(b.x, b.y, 44, 34);
  const down = rect(b.x + 50, b.y, 44, 34);
  const gridTop = b.y + 40;
  const rows = Math.max(1, Math.floor((invY - 8 - gridTop + gap) / (cell + gap)));
  const catCols = Math.floor((b.w + gap) / (cell + gap));
  const catX = b.x + (b.w - span(catCols)) / 2;
  return {
    ...f,
    cell, gap, up, down, catCols, rows,
    area: rect(catX, gridTop, span(catCols), rows * (cell + gap) - gap),
    countLabel: { x: b.x + 104, y: b.y + 22, w: b.w - 104 },
    invLabel: { x: b.x + (b.w - span(cols)) / 2, y: invY + 11 },
    hotbarSlots: grid(hotbarLen, b.x + (b.w - span(hotbarLen)) / 2, hotY, hotbarLen, cell, gap),
    bagSlots: grid(bagLen, b.x + (b.w - span(cols)) / 2, hotY + cell + gap + 4, cols, cell, gap),
  };
}

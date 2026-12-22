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

export function craftLayout(W, H, jobs = 0) {
  const f = menuFrame(W, H);
  const b = f.body;
  const cell = 46;
  const gap = 6;
  const detailW = f.landscape ? 226 : b.w;
  const leftW = f.landscape ? b.w - detailW - 10 : b.w;
  const next = rect(b.x, b.y, leftW, 34);
  const groupW = (leftW - 6 * 4) / 7;
  const groups = [0, 1, 2, 3, 4, 5, 6].map(i => rect(b.x + i * (groupW + 4), b.y + 38, groupW, 40));
  const detail = f.landscape
    ? rect(b.x + leftW + 10, b.y, detailW, b.h)
    : rect(b.x, b.y + b.h - 244, b.w, 244);
  const canOnly = rect(b.x, (f.landscape ? b.y + b.h : detail.y - 4) - 34, 170, 34);
  const gridTop = b.y + 84;
  // What is being made: between the tabs and the close button on a wide
  // screen, else above "Can make now", taking a row from the grid.
  const queued = [];
  for (let i = 0; i < jobs; i++) {
    queued.push({
      i, w: 34, h: 34,
      x: f.landscape ? f.tabs[1].x + f.tabs[1].w + 4 + i * 37 : b.x + i * 37,
      y: f.landscape ? f.win.y + 9 : canOnly.y - 38,
    });
  }
  const gridEnd = canOnly.y - (jobs && !f.landscape ? 42 : 4);
  const rows = Math.max(1, Math.floor((gridEnd - gridTop + gap) / (cell + gap)));
  const cols = Math.floor((leftW - 42 + gap) / (cell + gap));
  const area = rect(b.x, gridTop, cols * (cell + gap) - gap, rows * (cell + gap) - gap);
  const up = rect(area.x + area.w + 6, area.y, 36, 44);
  const down = rect(up.x, area.y + area.h - 44, 36, 44);

  const d = detail;
  const qtyY = d.y + d.h - 92;
  return {
    ...f,
    next, groups, canOnly, area, up, down, cell, gap, cols, rows, detail, queued,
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
  // What is worn sits with the hero: beside the details on a wide screen, in a
  // row of its own under them on a tall one.
  const slot = f.landscape ? 40 : 46;
  const pair = slot * 2 + 4;
  const wearY = f.landscape ? infoY : infoY + infoH + 8;
  const wearH = f.landscape ? infoH : Math.min(128, b.y + b.h - wearY);
  const heroW = f.landscape ? 64 : 90;
  const lookW = f.landscape ? 0 : 90;
  const wearX = f.landscape ? b.x : b.x + (b.w - (pair + 8 + heroW + 8 + lookW)) / 2;
  const slotY = wearY + Math.max(0, (wearH - pair) / 2);
  const heroX = wearX + pair + (f.landscape ? 4 : 8);
  const hero = rect(heroX, wearY, heroW, f.landscape ? wearH - 38 : wearH);
  const look = f.landscape
    ? rect(heroX, wearY + wearH - 34, heroW, 34)
    : rect(heroX + heroW + 8, wearY + (wearH - 40) / 2, lookW, 40);
  const infoX = f.landscape ? heroX + heroW + 6 : b.x;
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
    wornSlots: grid(4, wearX, slotY, 2, slot, 4),
    hero,
    look,
    info: rect(infoX, infoY, b.x + b.w - infoX, infoH),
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
  const searchH = f.landscape ? 34 : 38;
  const search = rect(b.x, b.y, f.landscape ? 240 : b.w - 96, searchH);
  const up = rect(search.x + search.w + 6, b.y, 42, searchH);
  const down = rect(up.x + 48, b.y, 42, searchH);
  // Nine group chips: one row when wide, two when tall.
  const perRow = f.landscape ? 9 : 5;
  const chipW = (b.w - (perRow - 1) * gap) / perRow;
  const chipY = b.y + searchH + 4;
  const chips = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => rect(
    b.x + (i % perRow) * (chipW + gap), chipY + Math.floor(i / perRow) * 44, chipW, 40));
  const gridTop = chipY + Math.ceil(chips.length / perRow) * 44;
  const rows = Math.max(1, Math.floor((invY - 8 - gridTop + gap) / (cell + gap)));
  const catCols = Math.floor((b.w + gap) / (cell + gap));
  const catX = b.x + (b.w - span(catCols)) / 2;
  const invX = b.x + (b.w - span(cols)) / 2;
  return {
    ...f,
    cell, gap, search, chips, up, down, catCols, rows,
    area: rect(catX, gridTop, span(catCols), rows * (cell + gap) - gap),
    invLabel: { x: invX, y: invY + 11, w: span(cols) },
    hotbarSlots: grid(hotbarLen, b.x + (b.w - span(hotbarLen)) / 2, hotY, hotbarLen, cell, gap),
    bagSlots: grid(bagLen, invX, hotY + cell + gap + 4, cols, cell, gap),
  };
}

/** The clothes page: a row of swatches for each thing, hats, and him wearing it. */
export function lookLayout(W, H) {
  const f = menuFrame(W, H);
  const b = f.body;
  const cell = 40;
  const gap = f.landscape ? 4 : 3;
  const labelW = f.landscape ? 66 : 0;
  const step = f.landscape ? 44 : 58;
  const lead = f.landscape ? 0 : 16;          // a label above each row when tall
  const rowsW = labelW + 8 * cell + 7 * gap;
  const x = f.landscape ? b.x : b.x + (b.w - rowsW) / 2;
  const text = (i) => ({ x, y: b.y + i * step + (f.landscape ? 25 : 12), w: f.landscape ? labelW - 4 : rowsW });
  const rowY = (i) => b.y + i * step + lead;
  const names = [['hair', 'Hair', 0], ['shirt', 'Shirt', 1], ['trousers', 'Pants', 2], ['boots', 'Boots', 3], ['hatColour', 'Hat color', 5]];
  const rows = names.map(([key, label, i]) => ({
    key, label, text: text(i),
    swatches: grid(8, x + labelW, rowY(i), 8, cell, gap).map(r => ({ ...r, v: r.i })),
  }));
  const hatW = (8 * cell + 7 * gap - 4 * 4) / 5;
  const hats = [0, 1, 2, 3, 4].map(v => ({ v, ...rect(x + labelW + v * (hatW + 4), rowY(4), hatW, cell) }));
  let hero, armour, done;
  if (f.landscape) {
    const sx = x + rowsW + 10;
    const w = b.x + b.w - sx;
    hero = rect(sx, b.y, w, b.h - 92);
    armour = rect(sx, b.y + b.h - 86, w, 40);
    done = rect(sx, b.y + b.h - 42, w, 40);
  } else {
    const y = b.y + 6 * step + 4;
    const h = Math.min(160, b.y + b.h - y);
    hero = rect(x, y, 120, h);
    armour = rect(x + 128, y + h / 2 - 44, rowsW - 128, 40);
    done = rect(x + 128, y + h / 2 + 4, rowsW - 128, 40);
  }
  return { ...f, rows, hats, hatText: text(4), hero, armour, done };
}

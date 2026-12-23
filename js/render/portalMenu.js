/**
 * The portal window: a card for every other portal, with a small picture of the
 * place. Clickable rects go on ui.portalHit for the controller.
 */
import { W, H } from '../core/constants.js';
import { listPortals, portalWay } from '../interact/portals.js';
import { portalLayout } from './portalLayout.js';
import { words, box, outline, button, shade, windowBox, closeButton, arrow } from './menus.js';
import { minimapPixels } from './index.js';
import { drawPortalIcon } from './portalArt.js';
import { swipeList, clipRect } from '../ui/swipe.js';

const SOFT = '#c4e6d2';
const GOLD = '#ffd873';

const VIEW_W = 24;
const VIEW_H = 24;
/** Pictures for the window that is open; a new window takes new ones. */
const pictures = new WeakMap();

/** A small map of the land round a portal. */
function picture(open, world, p) {
  let mine = pictures.get(open);
  if (!mine) pictures.set(open, mine = new Map());
  let c = mine.get(p.key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = VIEW_W;
  c.height = VIEW_H;
  const g = c.getContext('2d');
  const img = g.createImageData(VIEW_W, VIEW_H);
  const x0 = p.x + 1 - VIEW_W / 2;
  const y0 = p.y - VIEW_H / 2 - 2;
  minimapPixels(world, x0, y0, VIEW_W, VIEW_H, img.data);
  // Where there are no blocks: sky above the ground, dark rock below it.
  for (let j = 0, o = 0; j < VIEW_H; j++) {
    for (let i = 0; i < VIEW_W; i++, o += 4) {
      if (img.data[o + 3]) continue;
      const col = ((x0 + i) % world.surface.length + world.surface.length) % world.surface.length;
      const under = y0 + j > world.surface[col];
      img.data.set(under ? [38, 32, 44, 255] : [126, 190, 240, 255], o);
    }
  }
  g.putImageData(img, 0, 0);
  mine.set(p.key, c);
  return c;
}

export function drawPortalPanel(ctx, world, ui) {
  const L = portalLayout(W, H);
  const hits = ui.portalHit = [];
  const open = ui.portalOpen;
  shade(ctx);
  windowBox(ctx, L.win);
  ui.panelRect = { x: L.win.x, y: L.win.y, w: L.win.w, h: L.win.h };
  words(ctx, 'Portals', L.title.x, L.title.y, L.title.w, 19, GOLD);
  closeButton(ctx, L.close, hits);

  const all = listPortals(world);
  const here = all.find(p => p.x === open.x && p.y === open.y);
  box(ctx, L.here, 8, '#2a1f52');
  outline(ctx, L.here, 8, '#8a6ae0', 1.5);
  words(ctx, 'You are at: ' + (here ? here.name : 'a portal'), L.here.x + 10, L.here.y + 25, L.hereRename.x - L.here.x - 18, 14);
  if (here) {
    button(ctx, L.hereRename, 'Rename');
    hits.push({ kind: 'rename', x0: here.x, y0: here.y, ...L.hereRename });
  }

  const others = all.filter(p => p !== here)
    .map(p => ({ ...p, way: portalWay(open.x, open.y, p.x, p.y) }))
    .sort((a, b) => a.way.blocks - b.way.blocks);

  if (!others.length) {
    const cx = L.win.x + L.win.w / 2;
    const y = L.here.y + L.here.h + 24;
    drawPortalIcon(ctx, cx - 42, y, 84);
    words(ctx, 'This is your only portal.', cx, y + 112, L.here.w, 15, '#f2fff7', 'center');
    words(ctx, 'Make another one and put it somewhere else,', cx, y + 136, L.here.w, 13, SOFT, 'center', 600);
    words(ctx, 'then you can jump between them.', cx, y + 155, L.here.w, 13, SOFT, 'center', 600);
    return;
  }

  const per = L.cards.length;
  const rowsAll = Math.ceil(others.length / L.cols);
  const maxScroll = Math.max(0, rowsAll - L.rows);
  open.scroll = Math.max(0, Math.min(maxScroll, open.scroll || 0));
  const step = L.cards[0].h + 8;
  const view = { x: L.cards[0].x, y: L.cards[0].y, w: L.here.w, h: L.rows * step - 8 };
  swipeList(ui, {
    key: 'portals', area: view, step, max: maxScroll,
    live: () => ui.portalOpen === open, get: () => open.scroll, set: (v) => { open.scroll = v; },
  });
  const top = Math.floor(open.scroll);
  const shift = Math.round((open.scroll - top) * step);
  const first = top * L.cols;
  const tap = (kind, p, r) => {
    const part = clipRect(r, view);
    if (part) hits.push({ kind, x0: p.x, y0: p.y, ...part });
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x - 2, view.y, view.w + 4, view.h);
  ctx.clip();
  // One more row than fits shows while the list is between two.
  others.slice(first, first + per + (shift ? L.cols : 0)).forEach((p, i) => {
    const col = L.cards[i % L.cols];
    const down = Math.floor(i / L.cols) * step - shift;
    const at = (r) => ({ ...r, y: r.y + down });
    const c = { ...at(col), textX: col.textX, textW: col.textW, picture: at(col.picture), go: at(col.go), rename: at(col.rename) };
    box(ctx, c, 10, '#0c2116');
    outline(ctx, c, 10, '#2f5c41', 1.5);
    const pic = c.picture;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(picture(open, world, p), pic.x, pic.y, pic.w, pic.h);
    ctx.restore();
    // Which of the marks on the map is this one.
    drawPortalIcon(ctx, pic.x + pic.w / 2 - 17, pic.y + pic.h / 2 - 17, 34);
    outline(ctx, pic, 3, '#5d9a74', 1.5);
    words(ctx, p.name, c.textX, c.y + 19, c.textW, 14);
    words(ctx, p.way.words, c.textX, c.y + 33, c.textW, 12, SOFT, 'left', 600);
    words(ctx, p.way.detail, c.textX, c.y + 46, c.textW, 11, GOLD, 'left', 600);
    button(ctx, c.go, 'Go', 'green', 16);
    button(ctx, c.rename, 'Rename', 'slate', 12);
    tap('go', p, c.go);
    tap('rename', p, c.rename);
  });
  ctx.restore();

  if (maxScroll > 0) {
    arrow(ctx, L.up, -1, open.scroll > 0);
    arrow(ctx, L.down, 1, open.scroll < maxScroll);
    hits.push({ kind: 'scroll', dir: -1, ...L.up }, { kind: 'scroll', dir: 1, ...L.down });
    const from = Math.round(open.scroll) * L.cols;
    words(ctx, (from + 1) + '–' + Math.min(others.length, from + per) + ' of ' + others.length,
      L.foot.x, L.foot.y, L.foot.w, 12, SOFT, 'center');
  }
}

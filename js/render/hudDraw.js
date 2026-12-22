/**
 * Hotbar slots, hearts and drumsticks, and the small timers behind them.
 * Geometry comes from hudLayout; nothing here changes game state.
 */
import { TOOLS } from '../content/tools.js';
import { itemName } from '../content/items.js';
import { rarityOf } from '../content/rarity.js';
import { PIPS } from './hudLayout.js';
import { deviceScale } from './iconCache.js';

export const NAME_MS = 3000;
export const POP_MS = 160;
export const FLASH_MS = 400;

let fx = { inv: null, player: null, sel: -1, pickT: -1e9, hp: 0, hurtT: -1e9 };

/** Timers for the pop, the item name and the damage flash. `now` is in ms. */
export function hudEffects(inv, player, now) {
  if (fx.inv !== inv || fx.player !== player) {
    fx = { inv, player, sel: inv.selected, pickT: -1e9, hp: player.hp, hurtT: -1e9 };
  }
  if (inv.selected !== fx.sel) {
    fx.sel = inv.selected;
    fx.pickT = now;
  }
  // A whole point at once, or added up: lava takes a little every frame.
  if (player.hp <= fx.hp - 1) {
    fx.hp = player.hp;
    fx.hurtT = now;
  } else if (player.hp > fx.hp) {
    fx.hp = player.hp;
  }
  const age = now - fx.pickT;
  const slot = inv.hotbar[inv.selected];
  return {
    pop: age < POP_MS ? Math.sin(Math.PI * age / POP_MS) : 0,
    name: slot && age < NAME_MS ? itemName(slot.id) : '',
    id: slot ? slot.id : null,
    nameAlpha: Math.max(0, Math.min(1, (NAME_MS - age) / 300)),
    flash: now - fx.hurtT < FLASH_MS && Math.floor((now - fx.hurtT) / 100) % 2 === 0,
  };
}

const _layers = new Map();

/**
 * Draw a piece of the HUD from a canvas of its own, painted again only when
 * `key` changes. The canvas sits on whole device pixels, so the copy is exact.
 * (x, y, w, h) must hold everything `paint(g)` draws.
 */
export function drawCached(ctx, name, x, y, w, h, key, paint) {
  const m = ctx.getTransform ? ctx.getTransform() : null;
  if (!m || m.b || m.c || m.e || m.f || !(m.a > 0) || !(m.d > 0) || typeof document === 'undefined') {
    paint(ctx);
    return;
  }
  const x0 = Math.floor(x * m.a);
  const y0 = Math.floor(y * m.d);
  const pw = Math.max(1, Math.ceil((x + w) * m.a) - x0);
  const ph = Math.max(1, Math.ceil((y + h) * m.d) - y0);
  const full = key + '|' + x0 + ',' + y0 + ',' + pw + ',' + ph + ',' + m.a + ',' + m.d;
  let layer = _layers.get(name);
  if (!layer) {
    const cv = document.createElement('canvas');
    layer = { cv, g: cv.getContext('2d'), key: '' };
    _layers.set(name, layer);
  }
  if (layer.key !== full) {
    const { cv, g } = layer;
    cv.width = pw; // also clears, and forgets the last paint's state
    cv.height = ph;
    g.setTransform(m.a, 0, 0, m.d, -x0, -y0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    paint(g);
    layer.key = full;
  }
  ctx.drawImage(layer.cv, x0 / m.a, y0 / m.d, pw / m.a, ph / m.d);
}

/** Fraction of a tool left, or null when there is no wear to show. */
export function wearLeft(slot) {
  const tool = slot && TOOLS[slot.id];
  if (!tool || slot.durability == null || slot.durability >= tool.durability) return null;
  return Math.max(0, slot.durability / tool.durability);
}

/** A raised or sunk rectangle: light on two edges, dark on the other two. */
function bevel(ctx, x, y, w, h, fill, topLeft, bottomRight) {
  ctx.fillStyle = bottomRight;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = topLeft;
  ctx.fillRect(x, y, w - 2, h - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

export function drawTray(ctx, t) {
  ctx.fillStyle = '#07110c';
  ctx.fillRect(t.x, t.y + 1, t.w, t.h - 2);
  ctx.fillRect(t.x + 1, t.y, t.w - 2, t.h);
  bevel(ctx, t.x + 2, t.y + 2, t.w - 4, t.h - 4, '#2b4636', '#5d8a6c', '#162a1f');
}

export function drawHotbarSlot(ctx, r, slot, { selected, pop, number }, drawIcon) {
  const g = selected ? 2 + 3 * pop : 0;
  const x = r.x - g;
  const y = r.y - g;
  const s = r.w + g * 2;
  if (selected) {
    ctx.fillStyle = '#07110c';
    ctx.fillRect(x - 2, y - 2, s + 4, s + 4);
    ctx.fillStyle = '#f4fff6';
    ctx.fillRect(x - 1, y - 1, s + 2, s + 2);
    bevel(ctx, x + 2, y + 2, s - 4, s - 4, '#3f7452', '#73b88a', '#2a5239');
  } else {
    bevel(ctx, x, y, s, s, '#1b2d23', '#0b1610', '#6c9a7b');
  }
  if (slot) {
    const pad = 5;
    drawIcon(ctx, x + pad, y + pad, s - pad * 2, slot.id);
    drawRarity(ctx, slot.id, x + 8, y + s - 14);
    const left = wearLeft(slot);
    if (left != null) {
      ctx.fillStyle = '#07110c';
      ctx.fillRect(x + 5, y + s - 9, s - 10, 5);
      ctx.fillStyle = 'hsl(' + Math.round(left * 120) + ', 85%, 52%)';
      ctx.fillRect(x + 6, y + s - 8, Math.max(2, (s - 12) * left), 3);
    }
    if (slot.count > 1) shadowText(ctx, String(slot.count), x + s - 4, y + s - 5, '700 13px system-ui', 'right');
  }
  if (number != null) shadowText(ctx, String(number), x + 4, y + 12, '700 11px system-ui', 'left');
  if (slot && slot.fav) drawStar(ctx, x + s - 9, y + 9);
}

/** The corner mark for anything better than common, centred on (cx, cy). */
export function drawRarity(ctx, id, cx, cy, r = 4.5) {
  const { mark, color } = rarityOf(id);
  if (!mark) return;
  const pts = mark === 'triangle' ? [[0, -1], [1, 0.8], [-1, 0.8]]
    : mark === 'diamond' ? [[0, -1.2], [1.1, 0], [0, 1.2], [-1.1, 0]]
      : [[-1.2, -0.9], [-0.5, -0.1], [0, -1.2], [0.5, -0.1], [1.2, -0.9], [1, 0.9], [-1, 0.9]];
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(cx + x * r, cy + y * r);
  ctx.closePath();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#04100a';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

/** The mark on a favourite slot. */
export function drawStar(ctx, cx, cy, r = 6) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#2a1c00';
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
}

function shadowText(ctx, text, x, y, font, align) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x, y);
}

/** Outline and fill paths, in a 16 x 16 box. */
function heartPath(g) {
  g.beginPath();
  g.moveTo(8, 14.5);
  g.bezierCurveTo(3, 11, 0.8, 8.4, 0.8, 5.4);
  g.bezierCurveTo(0.8, 3, 2.6, 1.4, 4.6, 1.4);
  g.bezierCurveTo(6.2, 1.4, 7.4, 2.4, 8, 3.6);
  g.bezierCurveTo(8.6, 2.4, 9.8, 1.4, 11.4, 1.4);
  g.bezierCurveTo(13.4, 1.4, 15.2, 3, 15.2, 5.4);
  g.bezierCurveTo(15.2, 8.4, 13, 11, 8, 14.5);
  g.closePath();
}

function drumPath(g) {
  g.beginPath();
  // A round joint of meat up and to the right.
  g.moveTo(5, 8);
  g.bezierCurveTo(4.4, 3.4, 7.4, 0.8, 10.6, 0.8);
  g.bezierCurveTo(13.8, 0.8, 15.4, 3.2, 15.4, 6);
  g.bezierCurveTo(15.4, 9.6, 12.2, 12, 8.2, 11);
  g.bezierCurveTo(6.6, 10.6, 5.4, 9.6, 5, 8);
  g.closePath();
}

/** The bone sticking out of the drumstick: two knobs on a short shaft. */
function drawBone(g, color) {
  const bone = () => {
    g.beginPath();
    g.moveTo(6, 8.6);
    g.lineTo(8, 10.6);
    g.lineTo(5.4, 13);
    g.arc(4, 13.8, 1.7, -0.5, 2.6);
    g.arc(2.4, 12.2, 1.7, 0.9, 4.4);
    g.closePath();
  };
  bone();
  g.lineWidth = 1.5;
  g.strokeStyle = '#07110c';
  g.stroke();
  g.fillStyle = color;
  g.fill();
}

const PIP = {
  heart: { path: heartPath, full: '#ff3b47', shine: '#ffb3b8' },
  food: { path: drumPath, full: '#c9702c', shine: '#ffcf8a' },
};
const _pips = new Map();

/** `fill` is 0, 1 (half) or 2. Cached at device size. */
function pipCanvas(kind, fill, flash, px) {
  const key = kind + fill + (flash ? 'f' : '') + px;
  let c = _pips.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const g = c.getContext('2d');
  g.scale(px / 16, px / 16);
  const { path, full, shine } = PIP[kind];
  if (kind === 'food') drawBone(g, fill === 2 ? '#fff3dc' : '#4a3c3e');
  path(g);
  g.fillStyle = flash ? '#7a5a5e' : '#2a1f22';
  g.fill();
  if (fill) {
    g.save();
    path(g);
    g.clip();
    // A half heart keeps its left side, a half drumstick its right.
    const from = fill === 2 ? 0 : kind === 'heart' ? 0 : 8;
    g.fillStyle = full;
    g.fillRect(from, 0, fill === 2 ? 16 : 8, 16);
    g.fillStyle = shine;
    if (fill === 2 || kind === 'heart') g.fillRect(3.5, 3.5, 2.5, 2.5);
    else g.fillRect(10, 3.5, 2.5, 2.5);
    g.restore();
  }
  path(g);
  g.lineWidth = 1.5;
  g.lineJoin = 'round';
  g.strokeStyle = flash ? '#fff' : '#07110c';
  g.stroke();
  if (_pips.size > 60) _pips.clear();
  _pips.set(key, c);
  return c;
}

/** Half-steps to show out of 20 (more with extra hearts). Anything above zero shows at least a half. */
export function pipUnits(frac, total = PIPS) {
  return Math.ceil(Math.max(0, Math.min(1, frac)) * total * 2 - 1e-6);
}

/**
 * A row of up to ten across `r`. Drumsticks empty from the left, towards the screen edge's twin.
 * `total` is how many there are in all, `row` which ten of them this is.
 */
export function drawPips(ctx, r, frac, kind, { flash = false, shake = false, now = 0, total = PIPS, row = 0 } = {}) {
  const units = pipUnits(frac, total) - row * PIPS * 2;
  const count = Math.max(0, Math.min(PIPS, total - row * PIPS));
  const size = Math.min(r.h, r.w / PIPS);
  const step = (r.w - size) / (PIPS - 1);
  const px = Math.max(8, Math.round(size * deviceScale(ctx)));
  for (let i = 0; i < count; i++) {
    const fill = Math.max(0, Math.min(2, units - i * 2));
    const x = kind === 'heart' ? r.x + i * step : r.x + r.w - size - i * step;
    const dy = shake ? Math.round(Math.sin(now / 45 + i * 2.1) * 1.5) : 0;
    ctx.drawImage(pipCanvas(kind, fill, flash, px), x, r.y + dy, size, size);
  }
}

/** A small shield and how many: what the armour is worth. */
export function drawShields(ctx, r, n) {
  const x = r.x + r.w / 2 - 15;
  const y = r.y;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.quadraticCurveTo(x + 7, y - 1, x + 14, y + 2);
  ctx.quadraticCurveTo(x + 13, y + 11, x + 7, y + 15);
  ctx.quadraticCurveTo(x + 1, y + 11, x, y + 2);
  ctx.closePath();
  ctx.fillStyle = '#cfdae6';
  ctx.fill();
  ctx.strokeStyle = '#14241b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '800 12px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 3;
  ctx.strokeText(String(n), x + 17, y + 12);
  ctx.fillStyle = '#fff';
  ctx.fillText(String(n), x + 17, y + 12);
  ctx.restore();
}

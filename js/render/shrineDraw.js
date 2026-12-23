/**
 * How a shrine looks: an old forest temple. Loaded on the first visit.
 *
 * What never changes in a room (rock, carved wall, stones, leaves, sunbeams) is
 * painted once into one picture; small sprites are painted once per size. A
 * frame is those pictures plus a few lines.
 */
import { W, H, TILE } from '../core/constants.js';
import { BLOCK } from '../content/blocks.js';
import { getTile } from '../world/index.js';
import { makeCanvas, seededRng } from './tiles.js';
import { SX } from './scale.js';
import { drawHUD, drawMoveMarker, drawKidsQueue, drawPill } from './index.js';
import { drawHero } from './hero/draw.js';
import { heroGear } from './hero/gear.js';
import { shrineButtons } from './hudLayout.js';
import { clearLine, plantCells, sproutPoint, LIGHTS } from '../shrine/engine.js';

const OUT = '#1c2a22';
const TAU = Math.PI * 2;
const STEP_X = { up: 0, down: 0, left: -1, right: 1 };
const STEP_Y = { up: -1, down: 1, left: 0, right: 0 };

const STONES = ['#8fa384', '#859a7c', '#99ab8a', '#7f9478', '#a0ad8c'];
const DEEP = ['#4b5d4d', '#455648', '#506352'];
const MOSS = ['#5da83f', '#72bd47', '#4b9238'];
const LEAF = ['#3f9440', '#55ad48', '#2f7a38', '#6cc24e'];

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function oval(g, x, y, rx, ry, a, fill, line = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = OUT; g.stroke(); }
}

function box(g, x, y, w, h, r, fill, line = 0) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { g.lineWidth = line; g.strokeStyle = OUT; g.stroke(); }
}

/** A pointed leaf from (x, y) lying at angle `a`. */
function leaf(g, x, y, len, a, fill, line = 0.035) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = OUT; g.stroke(); }
  g.beginPath();
  g.moveTo(len * 0.1, 0);
  g.lineTo(len * 0.75, 0);
  g.lineWidth = 0.02;
  g.strokeStyle = 'rgba(255,255,220,0.35)';
  g.stroke();
  g.restore();
}

/** The carved sun: a disc and eight rays, in a circle of radius `r`. */
function sun(g, x, y, r, fill, line) {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16;
    const d = i % 2 ? r * 0.62 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = r * 0.12;
  g.strokeStyle = line;
  g.stroke();
  g.beginPath();
  g.arc(x, y, r * 0.42, 0, TAU);
  g.fill();
  g.stroke();
}

// ─── Sprites, painted once per size ─────────────────────────────────────────

let _sprites = new Map();
let _spritePx = 0;

/** A picture `w` x `h` tiles, painted in tile units at `px` device pixels a tile. */
function sprite(key, px, w, h, paint) {
  if (px !== _spritePx) { _sprites = new Map(); _spritePx = px; }
  let c = _sprites.get(key);
  if (!c) {
    c = makeCanvas(Math.ceil(w * px), Math.ceil(h * px));
    const g = c.getContext('2d');
    g.scale(px, px);
    g.lineJoin = g.lineCap = 'round';
    paint(g);
    _sprites.set(key, c);
  }
  return c;
}

const glowSprite = (px, key, rgb) => sprite(key, px, 3, 3, (g) => {
  const glow = g.createRadialGradient(1.5, 1.5, 0, 1.5, 1.5, 1.5);
  glow.addColorStop(0, `rgba(${rgb},0.95)`);
  glow.addColorStop(0.35, `rgba(${rgb},0.45)`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 3, 3);
});

/** One tile of vine, a little past it above and below so tiles join. */
const vineSprite = (px, v, tip) => sprite('vine' + v + tip, px, 1.4, 1.3, (g) => {
  g.translate(0.2, 0.15);
  const bend = v ? -0.2 : 0.2;
  const stem = () => {
    g.beginPath();
    if (tip) {
      g.moveTo(0.5, 1.05);
      g.bezierCurveTo(0.5 + bend, 0.7, 0.3, 0.3, 0.55, 0.22);
      g.quadraticCurveTo(0.74, 0.2, 0.66, 0.38);
    } else {
      g.moveTo(0.5, 1.05);
      g.bezierCurveTo(0.5 + bend, 0.72, 0.5 - bend, 0.28, 0.5, -0.05);
    }
    g.stroke();
  };
  g.strokeStyle = OUT; g.lineWidth = 0.22; stem();
  g.strokeStyle = '#4f9c3a'; g.lineWidth = 0.14; stem();
  g.strokeStyle = '#8fd45c'; g.lineWidth = 0.04; stem();
  const side = v ? 1 : -1;
  leaf(g, 0.5, 0.72, 0.52, side > 0 ? -0.25 : Math.PI + 0.25, '#62bd45');
  leaf(g, 0.5, 0.3, 0.45, side > 0 ? Math.PI + 0.35 : -0.35, '#4fa83c');
});

/** One tile of bridge root: flat on top, knotty underneath. Its cell starts at y 0.1. */
const rootAcross = (px, v, tip) => sprite('rootx' + v + tip, px, 1.2, 1.3, (g) => {
  g.translate(0.1, 0.1);
  const end = tip ? 0.9 : 1.04;
  // Rootlets hanging under.
  g.strokeStyle = '#5a3b22'; g.lineWidth = 0.06;
  g.beginPath();
  g.moveTo(0.25, 0.6); g.quadraticCurveTo(0.2, 0.85, 0.33 + v * 0.1, 1.02);
  g.moveTo(0.72, 0.6); g.quadraticCurveTo(0.82, 0.78, 0.7, 0.9);
  g.stroke();
  g.beginPath();
  g.moveTo(-0.04, 0.04);
  g.lineTo(end - 0.1, 0.03);
  if (tip) g.quadraticCurveTo(1.04, 0.08, 1, 0.34);
  g.quadraticCurveTo(end - 0.02, 0.62, 0.66, 0.6 + v * 0.1);
  g.quadraticCurveTo(0.45, 0.56, 0.3, 0.7 - v * 0.08);
  g.quadraticCurveTo(0.12, 0.6, -0.04, 0.66);
  g.closePath();
  g.fillStyle = '#8d5d34'; g.fill();
  // The ends are left open so tiles run together.
  g.strokeStyle = OUT; g.lineWidth = 0.07;
  g.beginPath();
  g.moveTo(-0.04, 0.04); g.lineTo(end - 0.1, 0.03);
  if (tip) g.quadraticCurveTo(1.04, 0.08, 1, 0.34);
  else g.moveTo(1.04, 0.64);
  g.quadraticCurveTo(end - 0.02, 0.62, 0.66, 0.6 + v * 0.1);
  g.quadraticCurveTo(0.45, 0.56, 0.3, 0.7 - v * 0.08);
  g.quadraticCurveTo(0.12, 0.6, -0.04, 0.66);
  g.stroke();
  g.strokeStyle = '#c08a52'; g.lineWidth = 0.09;
  g.beginPath(); g.moveTo(0, 0.13); g.quadraticCurveTo(0.5, 0.08 + v * 0.08, end - 0.14, 0.13); g.stroke();
  g.strokeStyle = '#5a3b22'; g.lineWidth = 0.045;
  g.beginPath();
  g.moveTo(0.06, 0.34); g.quadraticCurveTo(0.34, 0.24, 0.56, 0.36); g.quadraticCurveTo(0.74, 0.46, 0.94, 0.32);
  g.moveTo(0.2, 0.5); g.quadraticCurveTo(0.34, 0.44, 0.46, 0.5);
  g.stroke();
  if (v) leaf(g, 0.5, 0.05, 0.3, -2.1, '#62bd45');
});

/** One tile of standing root: thick twisted strands. */
const rootUp = (px, v, tip) => sprite('rooty' + v + tip, px, 1.2, 1.3, (g) => {
  g.translate(0.1, 0.15);
  const top = tip ? 0.14 : -0.04;
  for (const [x, w, tone, bend] of [[0.26, 0.46, '#7a4e2b', 0.14], [0.74, 0.46, '#8d5d34', -0.14], [0.5, 0.42, '#9c6a3c', v ? 0.2 : -0.2]]) {
    const path = () => {
      g.beginPath();
      g.moveTo(x, 1.04);
      g.bezierCurveTo(x + bend, 0.7, x - bend, 0.4, x + (tip ? (0.5 - x) * 0.6 : 0), top);
      g.stroke();
    };
    g.strokeStyle = OUT; g.lineWidth = w; path();
    g.strokeStyle = tone; g.lineWidth = w - 0.1; path();
  }
  g.strokeStyle = '#c08a52'; g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(0.46, 0.9); g.bezierCurveTo(0.6, 0.7, 0.34, 0.45, 0.48, 0.25); g.stroke();
  if (tip) leaf(g, 0.5, 0.18, 0.36, -0.7, '#62bd45');
});

/**
 * A sprout, in a 2 x 2 picture whose middle is where the light must reach.
 * `from` -1 or 1 grows it out of the lip on that side; 0 from a mound below.
 */
const sproutSprite = (px, lit, from) => sprite('sprout' + lit + from, px, 2.5, 2.5, (g) => {
  g.translate(1.25, 1.25);
  g.scale(1.25, 1.25);
  const stem = () => {
    g.beginPath();
    if (from) {
      g.moveTo(from * 0.6, 0.45);
      g.quadraticCurveTo(from * 0.1, 0.5, 0, 0.05);
    } else {
      g.moveTo(0, 0.45);
      g.quadraticCurveTo(-0.14, 0.25, 0, 0.02);
    }
    g.stroke();
  };
  g.strokeStyle = OUT; g.lineWidth = 0.2; stem();
  g.strokeStyle = lit ? '#6fbf45' : '#6f7f52'; g.lineWidth = 0.11; stem();
  if (!from) {
    oval(g, 0, 0.45, 0.4, 0.14, 0, '#6b4a2e', 0.05);
    oval(g, -0.14, 0.42, 0.12, 0.06, 0, '#5da83f');
  }
  if (lit) {
    leaf(g, 0, 0.05, 0.52, -2.5, '#b8dc48', 0.05);
    leaf(g, 0, 0.05, 0.52, -0.62, '#d7e65a', 0.05);
    leaf(g, 0, 0.08, 0.3, -1.57, '#e9ef7a', 0.04);
    oval(g, 0, -0.04, 0.17, 0.17, 0, '#ffd23f', 0.05);
    oval(g, -0.05, -0.09, 0.06, 0.06, 0, '#fff7c2');
  } else {
    leaf(g, 0, 0.14, 0.3, -2.8, '#7d8f55', 0.045);
    // A curled fiddlehead, waiting.
    const curl = () => {
      g.beginPath();
      g.moveTo(0, 0.06);
      g.bezierCurveTo(-0.02, -0.34, 0.38, -0.36, 0.34, -0.04);
      g.bezierCurveTo(0.31, 0.14, 0.08, 0.08, 0.14, -0.06);
      g.stroke();
    };
    g.strokeStyle = OUT; g.lineWidth = 0.19; curl();
    g.strokeStyle = '#8a9c5c'; g.lineWidth = 0.1; curl();
  }
});

/** The staff, grip two thirds of the way down, the sun at the top. */
function paintStaff(g, size) {
  g.save();
  g.scale(size, size);
  g.lineCap = 'round';
  g.strokeStyle = OUT; g.lineWidth = 0.13;
  g.beginPath(); g.moveTo(0.5, 1.02); g.lineTo(0.5, 0.3); g.stroke();
  g.strokeStyle = '#a8713d'; g.lineWidth = 0.07;
  g.beginPath(); g.moveTo(0.5, 1.02); g.lineTo(0.5, 0.3); g.stroke();
  sun(g, 0.5, 0.18, 0.24, '#ffd23f', '#8a5a14');
  g.restore();
}

const staffSprite = (px) => sprite('staff', px, 1.4, 1.4, (g) => paintStaff(g, 1.4));

const pedestalSprite = (px) => sprite('pedestal', px, 1.4, 0.9, (g) => {
  box(g, 0.3, 0.3, 0.8, 0.56, 0.06, '#a9b592', 0.06);
  box(g, 0.12, 0.14, 1.16, 0.22, 0.08, '#c3cca6', 0.06);
  box(g, 0.18, 0.7, 1.04, 0.19, 0.06, '#97a583', 0.06);
  sun(g, 0.7, 0.52, 0.14, '#e8c766', '#6d5a22');
});

/** The exit: a stone arch with a sun over it, dark when shut and golden when open. */
const doorSprite = (px, open) => sprite('door' + open, px, 2.2, 3, (g) => {
  const arch = (x0, x1, spring, foot) => {
    g.beginPath();
    g.moveTo(x0, foot);
    g.lineTo(x0, spring);
    g.arc((x0 + x1) / 2, spring, (x1 - x0) / 2, Math.PI, TAU);
    g.lineTo(x1, foot);
    g.closePath();
  };
  arch(0.12, 2.08, 1.3, 2.98);
  g.fillStyle = '#b4bd9a'; g.fill();
  g.lineWidth = 0.08; g.strokeStyle = OUT; g.stroke();
  g.lineWidth = 0.035; g.strokeStyle = '#6f7a60';
  g.beginPath();
  for (const y of [1.75, 2.2, 2.65]) {
    g.moveTo(0.13, y); g.lineTo(0.45, y);
    g.moveTo(1.75, y); g.lineTo(2.07, y);
  }
  for (const a of [1.14, 1.32, 1.68, 1.86]) {
    g.moveTo(1.1 + Math.cos(Math.PI * a) * 0.66, 1.3 + Math.sin(Math.PI * a) * 0.66);
    g.lineTo(1.1 + Math.cos(Math.PI * a) * 0.97, 1.3 + Math.sin(Math.PI * a) * 0.97);
  }
  g.stroke();
  arch(0.45, 1.75, 1.34, 2.96);
  const inside = g.createLinearGradient(0, 0.7, 0, 3);
  inside.addColorStop(0, open ? '#fffbe0' : '#6a6150');
  inside.addColorStop(1, open ? '#ffb733' : '#453f34');
  g.fillStyle = inside; g.fill();
  g.lineWidth = 0.07; g.strokeStyle = OUT; g.stroke();
  if (!open) {
    g.lineWidth = 0.05; g.strokeStyle = '#2e2a22';
    g.beginPath();
    g.moveTo(1.1, 0.72); g.lineTo(1.1, 2.94);
    g.moveTo(0.47, 1.9); g.lineTo(1.73, 1.9);
    g.stroke();
  }
  // The sun on the keystone.
  oval(g, 1.1, 0.48, 0.42, 0.42, 0, open ? '#ffe9a0' : '#98a082', 0.06);
  sun(g, 1.1, 0.48, 0.34, open ? '#ffd23f' : '#7b836a', open ? '#a0620c' : '#4a5140');
  leaf(g, 0.2, 1.25, 0.34, -2.2, '#55ad48');
  leaf(g, 0.2, 1.25, 0.3, 2.3, '#3f9440');
});

const mistSprite = (px) => sprite('mist', px, 4, 1.4, (g) => {
  for (const [x, y, rx, ry, a] of [[1.2, 0.8, 1.2, 0.5, 0.2], [2.4, 0.65, 1.3, 0.55, 0.22], [3, 0.9, 0.95, 0.42, 0.18]]) {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const puff = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    puff.addColorStop(0, `rgba(160,205,210,${a})`);
    puff.addColorStop(1, 'rgba(160,205,210,0)');
    g.fillStyle = puff;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
});

// ─── The rock round a room, and the room itself ─────────────────────────────

let _rock = null;

/** Dark calm rock over the whole screen. Nothing past the room is ever seen. */
function rock() {
  const w = Math.round(W * SX);
  const h = Math.round(H * SX);
  if (_rock && _rock.width === w && _rock.height === h) return _rock;
  _rock = makeCanvas(w, h);
  const g = _rock.getContext('2d');
  g.scale(w / W, h / H);
  g.fillStyle = '#17211e';
  g.fillRect(0, 0, W, H);
  const rng = seededRng(77);
  for (let i = 0; i < W * H / 1400; i++) {
    const r = 8 + rng() * 22;
    oval(g, rng() * W, rng() * H, r, r * (0.55 + rng() * 0.25), rng() - 0.5,
      pick(rng, ['rgba(54,74,62,0.22)', 'rgba(6,10,9,0.28)', 'rgba(44,60,56,0.2)']));
  }
  return _rock;
}

const DYNAMIC = new Set([BLOCK.AIR, BLOCK.SHRINE_VINE, BLOCK.ROOT, BLOCK.SHRINE_DOOR]);

/** Carved mossy masonry behind everything that is open. */
function backWall(g, room, open, rng) {
  const { w, h } = room;
  const wash = g.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, '#587866');
  wash.addColorStop(0.6, '#45644f');
  wash.addColorStop(1, '#2f483c');
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  // Big old stones, hardly there.
  for (let y = 0, row = 0; y < h; y += 1.25, row++) {
    for (let x = -(row % 2) - rng(); x < w;) {
      const len = 1.6 + rng() * 1.4;
      box(g, x + 0.04, y + 0.04, len - 0.08, 1.17, 0.16,
        pick(rng, ['rgba(255,255,230,0.035)', 'rgba(0,20,10,0.07)', 'rgba(255,255,230,0.015)']));
      g.lineWidth = 0.035; g.strokeStyle = 'rgba(14,34,24,0.28)'; g.stroke();
      x += len;
    }
  }
  // Carved columns, standing back.
  for (let x = 2.2; x < w - 2; x += 5.4) {
    g.fillStyle = 'rgba(10,30,22,0.2)';
    g.fillRect(x + 0.9, 0, 0.28, h);
    g.fillStyle = 'rgba(190,214,170,0.13)';
    g.fillRect(x, 0, 0.9, h);
    g.fillStyle = 'rgba(14,34,24,0.22)';
    g.fillRect(x + 0.24, 0, 0.09, h);
    g.fillRect(x + 0.57, 0, 0.09, h);
    for (let y = 1.6; y < h; y += 4.2) box(g, x - 0.16, y, 1.22, 0.36, 0.1, 'rgba(196,220,176,0.17)');
  }
  // A carved sun or two, in relief.
  for (let x = 4.9; x < w - 2; x += 5.4) {
    const y = h * 0.3 + rng() * 1.5;
    oval(g, x, y, 1.05, 1.05, 0, 'rgba(14,34,24,0.2)');
    sun(g, x, y, 0.82, 'rgba(196,216,156,0.16)', 'rgba(16,38,26,0.35)');
  }
  // Moss patches and little ferns on the floors.
  for (const { x, y } of open) {
    if (rng() < 0.07) {
      for (let i = 0; i < 9; i++) oval(g, x + rng(), y + rng() * 0.8, 0.14 + rng() * 0.16, 0.1 + rng() * 0.1, 0, 'rgba(92,156,72,0.2)');
    }
  }
}

/** Slanting light from above, only ever on the back wall. */
function sunbeams(g, room, rng) {
  const { w, h } = room;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const at of [0.18, 0.48, 0.8]) {
    const x = w * at + rng() * 1.5;
    const wide = 1 + rng() * 1.2;
    const fade = g.createLinearGradient(0, 0, 0, h * 0.95);
    fade.addColorStop(0, 'rgba(255,236,150,0.17)');
    fade.addColorStop(1, 'rgba(255,236,150,0)');
    g.fillStyle = fade;
    for (const [edge, grow] of [[0, 1], [0.3, 0.45]]) {
      g.beginPath();
      g.moveTo(x + edge, 0);
      g.lineTo(x + edge + wide * grow, 0);
      g.lineTo(x + edge + wide * grow - h * 0.32 + 0.9, h);
      g.lineTo(x + edge - h * 0.32 - 0.2, h);
      g.fill();
    }
  }
  g.restore();
}

/** Paint the room, in tiles, its top left at (0, 0). */
function paintRoom(g, world, room) {
  const rng = seededRng(room.x0 * 31 + room.w);
  const at = (x, y) => (x < 0 || y < 0 || x >= room.w || y >= room.h
    ? BLOCK.SHRINE_WALL : getTile(world, room.x0 + x, room.y0 + y));
  const isWall = (x, y) => at(x, y) === BLOCK.SHRINE_WALL;
  const air = (x, y) => DYNAMIC.has(at(x, y));
  const pit = new Set(room.pits.map(p => p.x - room.x0));
  // Below the floor beside it, a pit column is a long way down.
  const floorRow = room.pits.length ? room.pits[0].y - room.y0 - 2 : room.h;

  const open = [];
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) if (!isWall(x, y)) open.push({ x, y });
  g.save();
  g.beginPath();
  for (const c of open) g.rect(c.x - 0.01, c.y - 0.01, 1.02, 1.02);
  g.clip();
  backWall(g, room, open, rng);
  sunbeams(g, room, rng);
  // Stones stand out from the wall: shade under ceilings and beside walls.
  for (const { x, y } of open) {
    for (const [dx, dy, x0, y0, x1, y1] of [[0, -1, 0, 0, 0, 0.75], [-1, 0, 0, 0, 0.5, 0], [1, 0, 1, 0, 0.5, 0]]) {
      if (!isWall(x + dx, y + dy)) continue;
      const shade = g.createLinearGradient(x + x0, y + y0, x + (x1 || x0), y + (y1 || y0));
      shade.addColorStop(0, 'rgba(6,18,14,0.45)');
      shade.addColorStop(1, 'rgba(6,18,14,0)');
      g.fillStyle = shade;
      g.fillRect(x, y, 1, 1);
    }
  }
  for (const x of pit) {
    const deep = g.createLinearGradient(0, floorRow - 0.2, 0, floorRow + 3);
    deep.addColorStop(0, 'rgba(8,20,30,0)');
    deep.addColorStop(0.35, 'rgba(9,20,34,0.8)');
    deep.addColorStop(1, '#050a14');
    g.fillStyle = deep;
    g.fillRect(x - 0.02, floorRow - 0.2, 1.04, 3.2);
  }
  g.restore();

  // Stones. Those on the edge of a room are dressed and light; deep ones dim.
  const faced = (x, y) => [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => !isWall(x + dx, y + dy)));
  for (let y = -1; y <= room.h; y++) {
    for (let x = -1; x <= room.w;) {
      if (!isWall(x, y)) { x++; continue; }
      const edge = faced(x, y);
      const long = rng() < 0.55 && x < room.w && isWall(x + 1, y) && faced(x + 1, y) === edge ? 2 : 1;
      g.fillStyle = edge ? '#5b6d55' : '#35453a';
      g.fillRect(x, y, long + 0.02, 1.02);
      const tone = pick(rng, edge ? STONES : DEEP);
      box(g, x + 0.06, y + 0.06, long - 0.12, 0.88, 0.2, tone);
      if (edge) {
        g.fillStyle = 'rgba(255,255,225,0.24)';
        g.fillRect(x + 0.2, y + 0.11, long - 0.4, 0.09);
        g.fillStyle = 'rgba(20,35,20,0.2)';
        g.fillRect(x + 0.18, y + 0.77, long - 0.36, 0.12);
        if (rng() < 0.16) {
          g.strokeStyle = 'rgba(30,45,30,0.55)'; g.lineWidth = 0.035;
          g.beginPath();
          const cx = x + 0.2 + rng() * (long - 0.4);
          g.moveTo(cx, y + 0.1); g.lineTo(cx + 0.12, y + 0.36); g.lineTo(cx - 0.04, y + 0.55);
          g.stroke();
        } else if (rng() < 0.1) sun(g, x + long / 2, y + 0.5, 0.24, 'rgba(230,220,150,0.3)', 'rgba(50,66,40,0.55)');
        for (let i = 0; i < 3; i++) if (rng() < 0.45) oval(g, x + rng() * long, y + 0.2 + rng() * 0.65, 0.05, 0.04, 0, 'rgba(40,60,40,0.35)');
      }
      x += long;
    }
  }

  // The outline of the room, and moss along every top.
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = OUT;
  g.lineWidth = 0.11;
  g.beginPath();
  for (const { x, y } of open) {
    if (isWall(x, y - 1)) { g.moveTo(x, y); g.lineTo(x + 1, y); }
    if (isWall(x, y + 1)) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); }
    if (isWall(x - 1, y)) { g.moveTo(x, y); g.lineTo(x, y + 1); }
    if (isWall(x + 1, y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); }
  }
  g.stroke();
  for (let y = 0; y <= room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      if (!isWall(x, y) || isWall(x, y - 1) || at(x, y - 1) === BLOCK.SHRINE_LEAVES || pit.has(x) && y > floorRow) continue;
      const tone = pick(rng, MOSS);
      g.beginPath();
      g.moveTo(x - 0.03, y - 0.04);
      g.lineTo(x + 1.03, y - 0.04);
      g.lineTo(x + 1.03, y + 0.16);
      for (let i = 3; i >= 0; i--) {
        const deep = 0.14 + rng() * (rng() < 0.2 ? 0.5 : 0.18);
        g.quadraticCurveTo(x + i * 0.25 + 0.125, y + deep + 0.08, x + i * 0.25, y + 0.14);
      }
      g.closePath();
      g.fillStyle = tone; g.fill();
      g.lineWidth = 0.05; g.stroke();
      g.fillStyle = 'rgba(226,255,150,0.55)';
      g.fillRect(x + 0.08, y + 0.02, 0.8, 0.055);
      if (rng() < 0.3) {
        const tx = x + 0.2 + rng() * 0.6;
        for (const a of [-2.2, -1.6, -0.9]) leaf(g, tx, y, 0.22, a, tone, 0.025);
        if (rng() < 0.3) oval(g, tx + 0.08, y - 0.17, 0.07, 0.07, 0, pick(rng, ['#fff4b0', '#f6c7e0', '#ffffff']), 0.025);
      }
    }
  }

  // A bough runs through each row of leaves and into the nearest wall.
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      if (at(x, y) !== BLOCK.SHRINE_LEAVES || at(x - 1, y) === BLOCK.SHRINE_LEAVES) continue;
      let end = x;
      while (at(end, y) === BLOCK.SHRINE_LEAVES) end++;
      let from = x;
      while (air(from - 1, y)) from--;
      let to = end;
      while (air(to, y)) to++;
      if (x - from <= to - end) to = end - 0.4;
      else from = x + 0.4;
      for (const [width, color] of [[0.3, OUT], [0.2, '#7a4e2b'], [0.05, '#b07c48']]) {
        g.strokeStyle = color; g.lineWidth = width;
        g.beginPath();
        g.moveTo(from, y + 0.4);
        for (let i = from; i < to; i++) g.quadraticCurveTo(i + 0.5, y + 0.4 + (Math.floor(i) % 2 ? 0.16 : -0.16), Math.min(to, i + 1), y + 0.45);
        g.stroke();
      }
    }
  }

  // Leaf blocks: thick clumps that no light gets through.
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      if (at(x, y) !== BLOCK.SHRINE_LEAVES) continue;
      box(g, x - 0.04, y + 0.02, 1.08, 0.96, 0.32, '#245c2d', 0.08);
      for (let i = 0; i < 9; i++) {
        leaf(g, x + 0.12 + rng() * 0.76, y + 0.16 + rng() * 0.66, 0.34 + rng() * 0.22, rng() * TAU, pick(rng, LEAF));
      }
    }
  }
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      if (at(x, y) !== BLOCK.SHRINE_LEAVES) continue;
      for (let i = 0; i < 2; i++) leaf(g, x + 0.2 + rng() * 0.6, y + 0.85, 0.32 + rng() * 0.2, 1 + rng() * 1.1, pick(rng, LEAF));
      if (at(x, y - 1) !== BLOCK.SHRINE_LEAVES) leaf(g, x + rng(), y + 0.2, 0.4, -1 - rng() * 1.2, '#7ccb52');
    }
  }

  // Leaves hanging from the ceilings: short, so none looks like something to climb.
  for (const { x, y } of open) {
    if (!isWall(x, y - 1) || !air(x, y) || rng() > 0.55) continue;
    const cx = x + 0.2 + rng() * 0.6;
    const long = 0.15 + rng() * 0.45;
    g.strokeStyle = '#2f5a2c'; g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + 0.1, y + long * 0.5, cx, y + long); g.stroke();
    for (let i = 0; i < 5; i++) {
      leaf(g, cx + (rng() - 0.5) * 0.2, y + rng() * long, 0.26 + rng() * 0.14, Math.PI / 2 + (rng() - 0.5) * 2.4, pick(rng, LEAF), 0.028);
    }
  }
}

let _room = null;

/** The room's picture, one tile of rock round it, at `px` device pixels a tile. */
function roomPicture(world, room, px) {
  if (_room && _room.room === room && _room.world === world && _room.px === px) return _room.c;
  const c = makeCanvas((room.w + 2) * px, (room.h + 2) * px);
  const g = c.getContext('2d');
  g.scale(px, px);
  g.translate(1, 1);
  paintRoom(g, world, room);
  // The rock fades into the dark round it.
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y, w, h, x1, y1] of [
    [-1, -1, room.w + 2, 1, -1, 0], [-1, room.h, room.w + 2, 1, -1, room.h],
    [-1, -1, 1, room.h + 2, 0, -1], [room.w, -1, 1, room.h + 2, room.w, -1]]) {
    const out = w > h ? g.createLinearGradient(0, y1 === 0 ? -1 : room.h + 1, 0, y1 === 0 ? 0 : room.h)
      : g.createLinearGradient(x1 === 0 ? -1 : room.w + 1, 0, x1 === 0 ? 0 : room.w, 0);
    out.addColorStop(0, 'rgba(0,0,0,1)');
    out.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = out;
    g.fillRect(x, y, w, h);
  }
  _room = { room, world, px, c };
  return c;
}

// ─── A frame ────────────────────────────────────────────────────────────────

let _at = 0;
let _clock = 0;

export function drawShrine(ctx, s) {
  const { world, player: p, cam, ui } = s;
  const sh = s.shrine;
  const { engine } = sh;
  const room = sh.rooms[sh.room];
  const now = performance.now();
  const dt = ui.frozen ? 0 : Math.min(0.05, Math.max(0, (now - _at) / 1000));
  _at = now;
  _clock += dt;
  const still = !!ui.reducedMotion;
  const t = still ? 0 : _clock;

  const ts = TILE * cam.zoom;
  // Sprites and the room picture are made at screen pixels, whole ones a tile.
  const px = Math.max(8, Math.min(72, Math.round(ts * SX)));
  const X = (x) => (x - cam.x) * ts + W / 2;
  const Y = (y) => (y - cam.y) * ts + H / 2;
  /** Draw a sprite of `w` x `h` tiles with its top left at tile (x, y). */
  const put = (c, x, y, w, h) => ctx.drawImage(c, X(x), Y(y), w * ts, h * ts);
  const glow = (x, y, size, alpha, rgb = '255,214,90', key = 'gold') => {
    ctx.globalAlpha = alpha;
    put(glowSprite(px, key, rgb), x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  };

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(rock(), 0, 0, W, H);
  put(roomPicture(world, room, px), room.x0 - 1, room.y0 - 1, room.w + 2, room.h + 2);

  // Mist lying in the pits.
  if (room.pits.length) {
    const xs = room.pits.map(q => q.x);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs) + 1;
    const y = room.pits[0].y;
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(lo), Y(y - 2), (hi - lo) * ts, 3 * ts);
    ctx.clip();
    for (let i = 0; i * 2.6 < hi - lo + 2; i++) {
      put(mistSprite(px), lo - 1.4 + i * 2.6 + Math.sin(t * 0.4 + i * 2) * 0.7, y - 0.5 + (i % 2) * 0.35, 4, 1.4);
    }
    ctx.restore();
  }

  // The door, standing on the floor under its two cells.
  const ex = room.exit.x;
  const foot = room.exit.y + 1;
  if (engine.open) glow(ex + 0.5, foot - 1.2, 4.6, 0.55);
  put(doorSprite(px, engine.open), ex - 0.6, foot - 3, 2.2, 3);

  // Plants, from the tiles, so what is seen is what can be stood on.
  for (const plant of engine.sprouts) {
    const vine = plant.grows === 'vine';
    const id = vine ? BLOCK.SHRINE_VINE : BLOCK.ROOT;
    const across = plant.dir === 'left' || plant.dir === 'right';
    const cells = plantCells(plant);
    const n = engine.grown[plant.id];
    for (let i = 0; i < n; i++) {
      const c = cells[i];
      if (getTile(world, c.x, c.y) !== id) continue;
      // A tapering end only where there is open air past it.
      const tip = i === n - 1 && getTile(world, 2 * c.x - (cells[i - 1] || plant).x + (i ? 0 : STEP_X[plant.dir]),
        2 * c.y - (cells[i - 1] || plant).y + (i ? 0 : STEP_Y[plant.dir])) === BLOCK.AIR;
      const v = i % 2;
      if (vine) put(vineSprite(px, v, tip), c.x - 0.2, c.y - 0.15, 1.4, 1.3);
      else if (!across) put(rootUp(px, v, tip), c.x - 0.1, c.y - 0.15, 1.2, 1.3);
      else if (plant.dir === 'right') put(rootAcross(px, v, tip), c.x - 0.1, c.y - 0.1, 1.2, 1.3);
      else {
        ctx.save();
        ctx.translate(X(c.x + 0.5), 0);
        ctx.scale(-1, 1);
        ctx.drawImage(rootAcross(px, v, tip), -0.6 * ts, Y(c.y - 0.1), 1.2 * ts, 1.3 * ts);
        ctx.restore();
      }
    }
  }

  // Sprouts, and a soft glow on those the staff can reach from here.
  const eye = { x: p.x, y: p.y - 1.1 };
  for (const plant of engine.sprouts) {
    const lit = engine.lit.includes(plant.id);
    const at = sproutPoint(plant);
    const can = engine.staff && !lit && clearLine(world, eye, at, plantCells(plant));
    if (can) glow(at.x, at.y, 2.4, still ? 0.55 : 0.45 + Math.sin(_clock * 3) * 0.2, '255,240,150', 'can');
    if (lit) glow(at.x, at.y, 2, 0.7);
    const from = plant.grows === 'root' && plant.dir === 'right' ? -1 : plant.grows === 'root' && plant.dir === 'left' ? 1 : 0;
    const sway = lit && !still ? Math.sin(_clock * 2 + plant.x) * 0.03 : 0;
    // A bud under a grown bridge would be walked through: it lies on top of it.
    const lift = lit && from ? -0.12 : 0;
    put(sproutSprite(px, lit, from), at.x - 1.25 + sway, at.y - 1.25 + lift, 2.5, 2.5);
  }

  if (!engine.staff) {
    const q = engine.pedestal;
    const bob = still ? 0 : Math.sin(_clock * 2.2) * 0.1;
    glow(q.x + 0.5, q.y - 0.4 + bob, 3.4, 0.6);
    put(pedestalSprite(px), q.x - 0.2, q.y + 0.1, 1.4, 0.9);
    put(staffSprite(px), q.x - 0.2, q.y - 1.3 + bob, 1.4, 1.4);
  }

  if (ui.kidsQueue?.length) drawKidsQueue(ctx, ui.kidsQueue, cam, ts);
  else if (ui.moveMarker) drawMoveMarker(ctx, ui.moveMarker, cam, ts);

  const h = p.h * ts * 1.12;
  drawHero(ctx, p, {
    x: X(p.x), y: Y(p.y + (p.lift || 0)), h, dt,
    item: engine.staff ? { draw: paintStaff, size: h * 0.82, kind: 'item', gripX: 0.5, gripY: 0.66, restAngle: 0.8 } : null,
    gear: heroGear(p.look, s.inv.worn),
  });

  if (sh.beam) {
    // From the sun on the staff, which leans out in front of him.
    const { from } = sh.beam;
    const lean = Math.abs(sh.beam.to.x - from.x) > 1 ? p.facing * 0.65 : 0;
    drawBeam(ctx, { ...sh.beam, from: { x: from.x + lean, y: from.y + 0.1 } }, X, Y, ts, glow);
  }

  // Motes of light, drifting.
  const rng = seededRng(room.x0);
  for (let i = 0; i < 22; i++) {
    const x = room.x0 + 1 + rng() * (room.w - 2) + Math.sin(t * 0.5 + i) * 0.5;
    const up = (rng() * (room.h - 3) - t * (0.08 + rng() * 0.12)) % (room.h - 3);
    const y = room.y0 + 1 + (up < 0 ? up + room.h - 3 : up);
    glow(x, y, 0.22 + rng() * 0.22, still ? 0.6 : 0.4 + Math.sin(_clock * 1.7 + i * 3) * 0.35, '255,245,170', 'mote');
  }

  if (!ui.hideHud) {
    drawHUD(ctx, p, s.inv, world, cam, ui, { day: 1 });
    drawShrineHud(ctx, s, X, Y);
  }
}

function drawBeam(ctx, beam, X, Y, ts, glow) {
  const { from, to, t, did } = beam;
  const fade = Math.max(0, Math.min(1, (0.6 - t) / 0.3));
  // It shoots out, then lingers.
  const k = Math.min(1, t / 0.12);
  const x = from.x + (to.x - from.x) * k;
  const y = from.y + (to.y - from.y) * k;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, color] of did === 'dark'
    ? [[0.4, 'rgba(150,200,255,0.3)'], [0.1, 'rgba(225,240,255,0.95)']]
    : [[0.5, 'rgba(255,200,60,0.35)'], [0.24, 'rgba(255,224,100,0.75)'], [0.09, '#fffbe2']]) {
    ctx.globalAlpha = fade;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * ts;
    ctx.beginPath();
    ctx.moveTo(X(from.x), Y(from.y));
    ctx.lineTo(X(x), Y(y));
    ctx.stroke();
  }
  ctx.restore();
  if (k < 1) return;
  glow(to.x, to.y, 1.8, fade);
  if (did !== 'blocked') return;
  // Stopped: a burst against what is in the way.
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineCap = 'round';
  for (const [width, color] of [[0.22, OUT], [0.11, '#fff1a8']]) {
    ctx.lineWidth = width * ts;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.3;
      const near = 0.22 + t * 0.4;
      ctx.moveTo(X(to.x) + Math.cos(a) * near * ts, Y(to.y) + Math.sin(a) * near * ts);
      ctx.lineTo(X(to.x) + Math.cos(a) * (near + 0.3) * ts, Y(to.y) + Math.sin(a) * (near + 0.3) * ts);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** The two suns, the room's name, the one line of help and the last door's sign. */
function drawShrineHud(ctx, s, X, Y) {
  const sh = s.shrine;
  const { engine } = sh;
  const room = sh.rooms[sh.room];
  const { menu } = shrineButtons(W, H);
  // Between the buttons, level with them on a tall screen.
  const cy = W > H ? menu.y + 15 : menu.y + menu.h / 2;
  if (engine.staff) {
    ctx.save();
    ctx.lineJoin = 'round';
    box(ctx, W / 2 - 35, cy - 16, 70, 32, 16, 'rgba(6,14,10,0.7)');
    for (let i = 0; i < LIGHTS; i++) {
      const ready = i < LIGHTS - engine.lit.length;
      sun(ctx, W / 2 - 15 + i * 30, cy, 12.5, ready ? '#ffd23f' : '#4d5a50', ready ? '#8a5a14' : '#232b25');
    }
    ctx.restore();
  }
  let y = (W > H ? cy + 20 : menu.y + menu.h + 6);
  const line = (text, size, alpha) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `800 ${size}px system-ui`;
    drawPill(ctx, text, W / 2, y, size + 12, W - 40, 'rgba(6,14,10,0.78)');
    ctx.restore();
    y += size + 16;
  };
  if (sh.banner > 0) line(`${sh.room + 1}. ${room.name}`, 16, sh.banner * 2);
  if (sh.hint > 0) line((s.ui.showTouch ? 'Tap' : 'Click') + ' a sprout to light it', 15, sh.hint * 2);
  if (sh.atEnd) {
    ctx.font = '800 14px system-ui';
    const x = Math.max(96, Math.min(W - 96, X(room.exit.x + 0.5)));
    drawPill(ctx, 'More rooms are coming', x, Y(room.exit.y - 3.2), 26, 184, 'rgba(6,14,10,0.82)', '#ffe9a0');
  }
}

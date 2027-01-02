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
import { drawHUD, drawMoveMarker, drawKidsQueue, drawPill, fitText } from './index.js';
import { drawHero } from './hero/draw.js';
import { heroGear } from './hero/gear.js';
import { shrineButtons, CHROME } from './hudLayout.js';
import { drawParticles } from '../particles/particles.js';
import {
  clearLine, plantCells, sproutPoint, pressed, isOn, crystalDir, riding, LIGHTS,
} from '../shrine/engine.js';
import { words, pointAt } from '../shrine/help.js';
import { SKIP_AFTER } from '../shrine/session.js';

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

/** A heavy round of log, one tile, seen end on. */
const logSprite = (px) => sprite('log', px, 1.2, 1.2, (g) => {
  g.translate(0.1, 0.1);
  box(g, 0.01, 0.02, 0.98, 0.97, 0.34, '#6e4526', 0.08);
  // Ridged bark round the outside.
  g.strokeStyle = '#4a2d18'; g.lineWidth = 0.05;
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + 0.2;
    g.moveTo(0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4);
    g.lineTo(0.5 + Math.cos(a + 0.1) * 0.49, 0.5 + Math.sin(a + 0.1) * 0.49);
  }
  g.stroke();
  oval(g, 0.5, 0.5, 0.37, 0.37, 0, '#e3b977', 0.05);
  g.strokeStyle = '#a8743f'; g.lineWidth = 0.035;
  for (const r of [0.26, 0.15, 0.05]) {
    g.beginPath();
    g.ellipse(0.51, 0.51, r, r * 0.94, 0.4, 0, TAU);
    g.stroke();
  }
  g.beginPath(); g.moveTo(0.52, 0.48); g.lineTo(0.72, 0.24); g.stroke();
  g.strokeStyle = 'rgba(255,245,200,0.7)'; g.lineWidth = 0.05;
  g.beginPath(); g.arc(0.5, 0.5, 0.31, 3.5, 4.6); g.stroke();
  leaf(g, 0.18, 0.1, 0.28, -2.4, '#62bd45');
});

/** The mark shared by a plate and the gate it opens. */
function mark(g, x, y, r, kind) {
  if (kind === 'sprout') { sun(g, x, y, r * 1.25, '#ffd23f', '#8a5a14'); return; }
  oval(g, x, y, r, r, 0, '#f08c3c', 0.05);
  oval(g, x, y, r * 0.45, r * 0.45, 0, '#ffd9a0', 0.035);
}

/** A round stone plate on the floor, standing proud until something is on it. */
const plateSprite = (px, down) => sprite('plate' + down, px, 1.4, 0.8, (g) => {
  const top = down ? 0.53 : 0.2;
  box(g, 0.1, 0.6, 1.2, 0.18, 0.06, '#5d6a52', 0.06);
  if (!down) box(g, 0.3, top + 0.1, 0.8, 0.34, 0.05, '#97a583', 0.05);
  box(g, 0.14, top, 1.12, 0.18, 0.08, down ? '#f6c27a' : '#f08c3c', 0.06);
  g.fillStyle = 'rgba(255,255,225,0.65)';
  g.fillRect(0.26, top + 0.035, 0.88, 0.045);
});

/** A stone gate two tiles high, unlike the arch of the way out. */
const gateSprite = (px, kind) => sprite('gate' + kind, px, 1.2, 2.1, (g) => {
  g.translate(0.1, 0.05);
  box(g, 0.02, 0, 0.96, 2, 0.08, '#7d8b6e', 0.08);
  for (const x of [0.2, 0.5, 0.8]) {
    box(g, x - 0.09, 0.08, 0.18, 1.86, 0.06, '#a3b08c', 0.045);
    g.fillStyle = 'rgba(255,255,225,0.35)';
    g.fillRect(x - 0.05, 0.14, 0.035, 1.72);
  }
  for (const y of [0.3, 1.55]) box(g, 0, y, 1, 0.2, 0.05, '#5a4a32', 0.055);
  oval(g, 0.5, 1, 0.34, 0.34, 0, '#c3cca6', 0.06);
  mark(g, 0.5, 1, 0.2, kind);
});

/** The stone slot over an open gate, so it is seen where the gate will drop. */
const lintelSprite = (px, kind) => sprite('lintel' + kind, px, 1.2, 0.6, (g) => {
  g.translate(0.1, 0.05);
  box(g, -0.04, 0, 1.08, 0.3, 0.07, '#7d8b6e', 0.07);
  for (const x of [0.2, 0.5, 0.8]) box(g, x - 0.09, 0.28, 0.18, 0.12, 0.04, '#a3b08c', 0.04);
  mark(g, 0.5, 0.15, 0.09, kind);
});

/** A sun flower: a shut bud until the light is on it. Its head is where the light goes. */
const flowerSprite = (px, lit) => sprite('flower' + lit, px, 2, 2, (g) => {
  g.translate(1, 1);
  g.strokeStyle = OUT; g.lineWidth = 0.17;
  g.beginPath(); g.moveTo(0, 0.5); g.quadraticCurveTo(-0.1, 0.25, 0, 0); g.stroke();
  g.strokeStyle = lit ? '#6fbf45' : '#6f7f52'; g.lineWidth = 0.09; g.stroke();
  leaf(g, -0.04, 0.34, 0.34, -2.8, lit ? '#62bd45' : '#7d8f55', 0.045);
  leaf(g, -0.04, 0.34, 0.34, -0.35, lit ? '#62bd45' : '#7d8f55', 0.045);
  if (lit) {
    for (let i = 0; i < 10; i++) leaf(g, 0, -0.04, 0.48, i * TAU / 10, i % 2 ? '#ffc62e' : '#ffe15a', 0.04);
    oval(g, 0, -0.04, 0.2, 0.2, 0, '#8a5a20', 0.055);
    oval(g, -0.05, -0.09, 0.06, 0.06, 0, '#ffe9a0');
  } else {
    for (const a of [-2.1, -1.04]) leaf(g, 0, 0.1, 0.34, a, '#8a9c5c', 0.045);
    oval(g, 0, -0.08, 0.16, 0.22, 0, '#c9a532', 0.055);
    leaf(g, 0, 0.14, 0.34, -1.57, '#7d8f55', 0.045);
  }
});

const AIM = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

/**
 * A crystal on a round stone, with a long point the way it sends light and a
 * small dot for each other way it can turn. `dirs` is "down,right" and so on.
 */
const crystalSprite = (px, dirs, dir, lit) => sprite('crystal' + dirs + dir + lit, px, 2.2, 2.2, (g) => {
  g.translate(1.1, 1.1);
  oval(g, 0, 0, 0.52, 0.52, 0, '#97a583', 0.08);
  oval(g, 0, 0, 0.4, 0.4, 0, '#5d6a52', 0.04);
  for (const d of dirs.split(',')) {
    if (d !== dir) oval(g, Math.cos(AIM[d]) * 0.66, Math.sin(AIM[d]) * 0.66, 0.09, 0.09, 0, '#cfe8e0', 0.045);
  }
  g.save();
  g.rotate(AIM[dir]);
  const shape = (points, fill, line) => {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = OUT; g.stroke(); }
  };
  const body = lit ? '#fff0a0' : '#9fe6f0';
  shape([[-0.34, 0], [-0.14, -0.28], [0.34, -0.22], [0.9, 0], [0.34, 0.22], [-0.14, 0.28]], body, 0.07);
  shape([[-0.14, -0.28], [0.34, -0.22], [0.9, 0], [0.1, -0.03]], lit ? '#fffdea' : '#e4fbff');
  shape([[-0.34, 0], [0.1, -0.03], [0.9, 0], [0.34, 0.22], [-0.14, 0.28]], lit ? '#ffd23f' : '#5cbfd8');
  g.restore();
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

/** The knot that raises a lifting root: two leaves pointing up. */
const budSprite = (px, lit) => sprite('bud' + lit, px, 2, 2, (g) => {
  g.translate(1, 1);
  oval(g, 0, 0, 0.5, 0.5, 0, '#6b4526', 0.08);
  oval(g, 0, 0, 0.36, 0.36, 0, lit ? '#ffd23f' : '#8d5d34', 0.045);
  g.strokeStyle = OUT; g.lineWidth = 0.17;
  const arrows = () => {
    g.beginPath();
    for (const y of [-0.1, 0.14]) { g.moveTo(-0.19, y + 0.05); g.lineTo(0, y - 0.13); g.lineTo(0.19, y + 0.05); }
    g.stroke();
  };
  arrows();
  g.strokeStyle = lit ? '#fffbe2' : '#b8e07a'; g.lineWidth = 0.075;
  arrows();
  leaf(g, -0.42, 0.24, 0.34, 2.5, lit ? '#62bd45' : '#7d8f55', 0.04);
  leaf(g, 0.42, 0.24, 0.34, 0.6, lit ? '#62bd45' : '#7d8f55', 0.04);
});

/** The flat top of a lifting root, ringed like a cut trunk, its surface at y 0.1. */
const capSprite = (px, lit) => sprite('cap' + lit, px, 1.3, 0.55, (g) => {
  g.translate(0.15, 0.1);
  g.beginPath();
  g.moveTo(-0.08, 0.02);
  g.lineTo(1.08, 0.02);
  g.quadraticCurveTo(1.12, 0.3, 0.86, 0.3);
  g.quadraticCurveTo(0.66, 0.42, 0.5, 0.3);
  g.quadraticCurveTo(0.3, 0.42, 0.14, 0.3);
  g.quadraticCurveTo(-0.12, 0.3, -0.08, 0.02);
  g.closePath();
  g.fillStyle = '#8d5d34'; g.fill();
  g.lineWidth = 0.07; g.strokeStyle = OUT; g.stroke();
  box(g, -0.04, 0, 1.08, 0.13, 0.06, lit ? '#f2d38a' : '#d3a86a', 0.045);
  g.strokeStyle = '#a8743f'; g.lineWidth = 0.025;
  g.beginPath(); g.moveTo(0.1, 0.065); g.lineTo(0.42, 0.065); g.moveTo(0.58, 0.065); g.lineTo(0.9, 0.065); g.stroke();
  leaf(g, 0.02, 0.2, 0.26, 2.3, '#62bd45', 0.035);
  leaf(g, 0.98, 0.2, 0.26, 0.8, '#62bd45', 0.035);
});

const chestSprite = (px, open) => sprite('chest' + open, px, 1.4, 1.4, (g) => {
  g.translate(0.2, 0.35);
  if (open) {
    g.save();
    g.translate(0.5, 0.16);
    box(g, -0.45, -0.44, 0.9, 0.34, 0.14, '#7a4e2b', 0.07);
    box(g, -0.36, -0.36, 0.72, 0.18, 0.08, '#4a2d18');
    g.restore();
    oval(g, 0.5, 0.26, 0.4, 0.12, 0, '#ffe15a', 0.04);
    for (const [x, y] of [[0.32, 0.2], [0.52, 0.16], [0.7, 0.22]]) oval(g, x, y, 0.09, 0.08, 0, '#ffd23f', 0.035);
  } else {
    box(g, 0.05, 0.08, 0.9, 0.36, 0.17, '#a8713d', 0.07);
    g.fillStyle = 'rgba(255,240,190,0.4)';
    g.fillRect(0.18, 0.15, 0.64, 0.05);
  }
  box(g, 0.05, 0.3, 0.9, 0.35, 0.07, '#8d5d34', 0.07);
  for (const x of [0.17, 0.74]) box(g, x, 0.31, 0.09, 0.33, 0.02, '#e8c766', 0.03);
  box(g, 0.42, 0.27, 0.16, 0.19, 0.04, '#ffd23f', 0.04);
  oval(g, 0.5, 0.36, 0.028, 0.04, 0, OUT);
});

/** The small stone shutter that hides a one-tile hollow. */
const shutterSprite = (px, kind) => sprite('shutter' + kind, px, 1.2, 1.15, (g) => {
  g.translate(0.1, 0.07);
  box(g, 0.02, 0, 0.96, 1, 0.1, '#7d8b6e', 0.08);
  for (const x of [0.2, 0.8]) box(g, x - 0.09, 0.08, 0.18, 0.84, 0.06, '#a3b08c', 0.045);
  oval(g, 0.5, 0.5, 0.33, 0.33, 0, '#c3cca6', 0.06);
  mark(g, 0.5, 0.5, 0.2, kind);
});

// ─── The great tree ─────────────────────────────────────────────────────────

/** A canvas over the whole room, in tiles, painted only where the room is open. */
function overRoom(world, room, px, paint) {
  const c = makeCanvas(room.w * px, room.h * px);
  const g = c.getContext('2d');
  g.scale(px, px);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) if (getTile(world, room.x0 + x, room.y0 + y) !== BLOCK.SHRINE_WALL) g.rect(x, y, 1.01, 1.01);
  }
  g.clip();
  paint(g);
  return c;
}

const wakers = (room) => room.parts.filter(p => p.keeps);

/** Where the bough to a flower runs: from the fork of the trunk to the flower. */
function bough(room, p) {
  const fx = room.tree.x - room.x0 + 0.5;
  const fy = room.h * 0.52;
  const x = p.x - room.x0 + 0.5;
  const y = p.y - room.y0 + 0.5;
  return { fx, fy, x, y, mx: fx + (x - fx) * 0.25, my: Math.min(fy, y) - 1.2 };
}

function boughPath(g, b) {
  g.beginPath();
  g.moveTo(b.fx, b.fy);
  g.quadraticCurveTo(b.mx, b.my, b.x, b.y);
  g.stroke();
}

/** The tree asleep: bare, faint, part of the back wall. */
function sleepingTree(g, room) {
  const x = room.tree.x - room.x0 + 0.5;
  const foot = room.tree.y - room.y0;
  const fork = room.h * 0.52;
  const trunk = () => {
    g.beginPath();
    g.moveTo(x - 2.1, foot);
    g.quadraticCurveTo(x - 0.7, foot - 0.6, x - 0.7, fork + 1.5);
    g.quadraticCurveTo(x - 0.7, fork, x - 0.35, fork - 0.3);
    g.lineTo(x + 0.35, fork - 0.3);
    g.quadraticCurveTo(x + 0.7, fork, x + 0.7, fork + 1.5);
    g.quadraticCurveTo(x + 0.7, foot - 0.6, x + 2.1, foot);
    g.closePath();
  };
  g.strokeStyle = '#33412f';
  for (const p of wakers(room)) {
    const b = bough(room, p);
    g.lineWidth = 0.62; boughPath(g, b);
    // Twigs.
    g.lineWidth = 0.2;
    for (const [at, dx, dy] of [[0.45, -0.9, -1.1], [0.7, 0.8, -0.9]]) {
      const q = 1 - at;
      const tx = q * q * b.fx + 2 * q * at * b.mx + at * at * b.x;
      const ty = q * q * b.fy + 2 * q * at * b.my + at * at * b.y;
      g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + dx * 0.3, ty + dy * 0.7, tx + dx, ty + dy); g.stroke();
    }
  }
  g.lineWidth = 0.34;
  for (const dx of [-2.6, 1.4, 2.8]) {
    g.beginPath(); g.moveTo(x + dx * 0.2, foot - 0.8); g.quadraticCurveTo(x + dx * 0.6, foot - 0.2, x + dx, foot); g.stroke();
  }
  trunk();
  g.fillStyle = '#3b4a35'; g.fill();
  g.lineWidth = 0.09; g.strokeStyle = 'rgba(14,30,20,0.6)'; g.stroke();
  g.lineWidth = 0.07;
  for (const dx of [-0.35, 0.05, 0.4]) {
    g.beginPath(); g.moveTo(x + dx, foot - 0.3); g.quadraticCurveTo(x + dx * 0.4 + 0.15, foot - 2.5, x + dx * 0.7, fork + 0.2); g.stroke();
  }
  // A sleeping face in the bark.
  g.strokeStyle = 'rgba(12,26,18,0.75)'; g.lineWidth = 0.08;
  g.beginPath();
  for (const dx of [-0.3, 0.3]) g.arc(x + dx, fork + 1.1, 0.16, 0.25, Math.PI - 0.25);
  g.stroke();
}

/** What one flower wakes: sap up the trunk and its bough, and a crown of leaves. */
function wakeLayer(world, room, part, px) {
  return overRoom(world, room, px, (g) => {
    const rng = seededRng(part.x * 17 + part.y);
    const b = bough(room, part);
    const foot = room.tree.y - room.y0;
    for (const [width, color] of [[0.3, 'rgba(255,214,90,0.2)'], [0.1, 'rgba(255,236,150,0.7)']]) {
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath(); g.moveTo(b.fx, foot - 0.2); g.lineTo(b.fx, b.fy); g.stroke();
      boughPath(g, b);
    }
    for (let i = 0; i < 90; i++) {
      const a = rng() * TAU;
      const d = Math.sqrt(rng());
      const x = b.x + Math.cos(a) * d * 3.1;
      const y = b.y + Math.sin(a) * d * 2.1;
      leaf(g, x, y, 0.36 + rng() * 0.3, rng() * TAU, pick(rng, LEAF), 0.03);
    }
    for (let i = 0; i < 14; i++) {
      oval(g, b.x + (rng() - 0.5) * 5, b.y + (rng() - 0.5) * 3.2, 0.09, 0.09, 0, pick(rng, ['#fff4b0', '#ffd23f', '#ffffff']), 0.025);
    }
  });
}

/** The face opens once all of them are awake. */
function eyes(ctx, room, X, Y, ts) {
  const x = room.tree.x + 0.5;
  const y = room.y0 + room.h * 0.52 + 1.15;
  for (const dx of [-0.3, 0.3]) {
    oval(ctx, X(x + dx), Y(y), 0.17 * ts, 0.14 * ts, 0, '#ffe9a0', 0.05 * ts);
    oval(ctx, X(x + dx), Y(y), 0.06 * ts, 0.08 * ts, 0, OUT);
  }
}

let _wake = null;

/** The waking crowns, each painted once, then only faded in. */
function drawTree(ctx, world, engine, room, px, dt, still, put, X, Y, ts) {
  if (!_wake || _wake.engine !== engine || _wake.px !== px) _wake = { engine, px, c: {}, shown: {} };
  let all = true;
  for (const p of wakers(room)) {
    const awake = engine.woke.has(p.id);
    all &&= awake;
    const was = _wake.shown[p.id] || 0;
    const now = !awake ? 0 : still ? 1 : Math.min(1, was + dt * 0.8);
    _wake.shown[p.id] = now;
    if (!now) continue;
    _wake.c[p.id] ||= wakeLayer(world, room, p, px);
    ctx.globalAlpha = now;
    put(_wake.c[p.id], room.x0, room.y0, room.w, room.h);
    ctx.globalAlpha = 1;
  }
  if (all) eyes(ctx, room, X, Y, ts);
}

/** A dark mouth in the wall with a grate: what goes in comes out again. */
function drain(g, x, y) {
  g.fillStyle = '#0a1214';
  g.beginPath();
  g.moveTo(x + 0.06, y + 1);
  g.lineTo(x + 0.06, y + 0.42);
  g.quadraticCurveTo(x + 0.5, y - 0.1, x + 0.94, y + 0.42);
  g.lineTo(x + 0.94, y + 1);
  g.fill();
  g.lineWidth = 0.09; g.strokeStyle = OUT; g.stroke();
  g.lineWidth = 0.05; g.strokeStyle = '#5d6a52';
  g.beginPath();
  for (const dx of [0.3, 0.5, 0.7]) { g.moveTo(x + dx, y + 0.24); g.lineTo(x + dx, y + 0.98); }
  g.stroke();
}

/** Where each lifting root will go: a worn groove up the wall, and its own root from the knot. */
function liftMarks(g, room) {
  for (const p of room.parts) {
    if (p.grows !== 'lift') continue;
    const x = p.at.x - room.x0;
    const foot = p.at.y - room.y0 + 1;
    box(g, x + 0.08, foot - p.len, 0.84, p.len, 0.2, 'rgba(8,24,16,0.28)');
    g.strokeStyle = 'rgba(196,220,150,0.3)'; g.lineWidth = 0.05;
    g.beginPath();
    for (let y = foot - p.len + 0.45; y < foot; y += 1) { g.moveTo(x + 0.3, y + 0.14); g.lineTo(x + 0.5, y - 0.06); g.lineTo(x + 0.7, y + 0.14); }
    g.stroke();
    const bx = p.x - room.x0 + 0.5;
    const by = p.y - room.y0 + 0.5;
    for (const [width, color] of [[0.2, OUT], [0.11, '#7a4e2b']]) {
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath();
      g.moveTo(bx, by);
      g.bezierCurveTo(bx, foot - 0.1, x + 0.5 + (bx > x ? 1.4 : -1.4), by + 0.4, x + 0.5, foot - 0.02);
      g.stroke();
    }
  }
}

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

const DYNAMIC = new Set([
  BLOCK.AIR, BLOCK.SHRINE_VINE, BLOCK.ROOT, BLOCK.SHRINE_DOOR, BLOCK.SHRINE_LOG, BLOCK.SHRINE_CRYSTAL, BLOCK.SHRINE_LIFT,
]);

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

/** The shaft of sun from a part, through a gap, to a bright pool on the floor. */
function shaft(g, room) {
  const part = room.parts.find(p => p.id === room.shaft.from);
  const ax = part.x - room.x0 + 0.5;
  const ay = part.y - room.y0 + 0.5;
  const bx = room.shaft.x - room.x0;
  const by = room.shaft.y - room.y0;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [wide, alpha] of [[0.75, 0.14], [0.45, 0.14], [0.18, 0.12]]) {
    g.fillStyle = `rgba(255,232,130,${alpha})`;
    g.beginPath();
    g.moveTo(ax - wide * 0.6, ay);
    g.lineTo(ax + wide * 0.6, ay);
    g.lineTo(bx + wide, by);
    g.lineTo(bx - wide, by);
    g.fill();
  }
  g.restore();
}

/** Where the shaft lands: drawn over the stones, so the floor itself is lit. */
function pool(g, room) {
  const x = room.shaft.x - room.x0;
  const y = room.shaft.y - room.y0;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [rx, ry, alpha] of [[1.1, 0.42, 0.22], [0.75, 0.26, 0.3], [0.42, 0.13, 0.4]]) {
    oval(g, x, y, rx, ry, 0, `rgba(255,230,120,${alpha})`);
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
  // Where a shaft of light is the clue, it is the only one.
  if (room.shaft) shaft(g, room);
  else sunbeams(g, room, rng);
  if (room.tree) sleepingTree(g, room);
  liftMarks(g, room);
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
  // A pit under a stone roof is a drain in the wall, not a drop.
  const roofed = (q) => isWall(q.x - room.x0, q.y - room.y0 - 1);
  for (const q of room.pits) if (roofed(q)) drain(g, q.x - room.x0, q.y - room.y0);
  for (const x of room.pits.filter(q => !roofed(q)).map(q => q.x - room.x0)) {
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

  if (room.shaft) pool(g, room);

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
  if (room.tree) drawTree(ctx, world, engine, room, px, dt, still, put, X, Y, ts);

  // Mist lying in the pits, each run of columns on its own.
  const runs = [];
  for (const q of room.pits) {
    if (getTile(world, q.x, q.y - 1) === BLOCK.SHRINE_WALL) continue;
    const run = runs.at(-1);
    if (run && q.x === run.hi && q.y === run.y) run.hi++;
    else runs.push({ lo: q.x, hi: q.x + 1, y: q.y });
  }
  for (const { lo, hi, y } of runs) {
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

  // Gates, sliding up out of the way and dropping back.
  for (const d of engine.doors) {
    const opener = room.parts.find(q => q.opens === d.id);
    const kind = opener?.type || 'button';
    d.shown = still || d.shown == null ? +!d.open : d.shown + Math.max(-dt * 5, Math.min(dt * 5, +!d.open - d.shown));
    const top = d.y - d.tall + 1;
    if (d.shown > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(X(d.x - 0.2), Y(top), 1.4 * ts, d.tall * ts);
      ctx.clip();
      const y = top - 0.05 - (1 - d.shown) * d.tall;
      if (d.tall === 1) put(shutterSprite(px, kind), d.x - 0.1, y - 0.02, 1.2, 1.15);
      else put(gateSprite(px, kind), d.x - 0.1, y, 1.2, 2.1);
      ctx.restore();
    }
    if (d.shown < 1) put(lintelSprite(px, kind), d.x - 0.1, top - 0.05, 1.2, 0.6);
    // A door that wants them all counts them.
    if (d.needs === 'all') {
      const openers = room.parts.filter(q => q.opens === d.id);
      openers.forEach((q, i) => {
        const x = d.x + 0.5 + (i - (openers.length - 1) / 2) * 0.55;
        sun(ctx, X(x), Y(top - 0.45), 0.25 * ts, engine.woke.has(q.id) ? '#ffd23f' : '#4d5a50', engine.woke.has(q.id) ? '#8a5a14' : '#1c2a22');
      });
    }
  }

  for (const b of engine.buttons) put(plateSprite(px, pressed(engine, b, p)), b.x - 0.2, b.y + 0.22, 1.4, 0.8);

  // Lifting roots, drawn to where they have got, and the logs that ride them.
  const low = new Map();
  for (const q of engine.lifts) {
    const h = engine.high[q.id];
    for (const b of riding(engine, q)) low.set(b.id, engine.grown[q.id] - h);
    const foot = q.at.y + 1;
    if (h > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(X(q.at.x - 0.1), Y(foot - h), 1.2 * ts, h * ts);
      ctx.clip();
      for (let i = 0; i < Math.ceil(h); i++) put(rootUp(px, i % 2, false), q.at.x - 0.1, foot - h + i - 0.15, 1.2, 1.3);
      ctx.restore();
    }
    put(capSprite(px, isOn(engine, q.id)), q.at.x - 0.15, foot - h - (h < 0.1 ? 0.2 : 0.1), 1.3, 0.55);
  }

  for (const b of engine.blocks) {
    const k = still ? 1 : b.slid;
    put(logSprite(px), b.from.x + (b.x - b.from.x) * k - 0.1, b.from.y + (b.y - b.from.y) * k - 0.1 + (low.get(b.id) || 0), 1.2, 1.2);
  }

  const chest = engine.chest;
  if (chest) {
    if (!engine.found) glow(chest.x + 0.5, chest.y + 0.55, 1.6, still ? 0.3 : 0.22 + Math.sin(_clock * 2.4) * 0.14);
    put(chestSprite(px, engine.found), chest.x - 0.2, chest.y - 0.01, 1.4, 1.4);
  }

  // The light a crystal sends on, whole, from its middle to where it ends.
  for (const r of engine.rays) {
    ctx.save();
    ctx.lineCap = 'round';
    const wob = still ? 1 : 1 + Math.sin(_clock * 4) * 0.08;
    for (const [width, color] of [[0.4, 'rgba(255,200,60,0.28)'], [0.18, 'rgba(255,224,100,0.7)'], [0.06, '#fffbe2']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * ts * wob;
      ctx.beginPath();
      ctx.moveTo(X(r.from.x), Y(r.from.y));
      ctx.lineTo(X(r.to.x), Y(r.to.y));
      ctx.stroke();
    }
    ctx.restore();
    glow(r.to.x, r.to.y, 1.3, 0.7);
  }

  // Plants, from the tiles, so what is seen is what can be stood on.
  for (const plant of engine.sprouts) {
    const vine = plant.grows === 'vine';
    const id = vine ? BLOCK.SHRINE_VINE : BLOCK.ROOT;
    const across = plant.dir === 'left' || plant.dir === 'right';
    const cells = plantCells(plant);
    const n = plant.grows === 'lift' ? 0 : engine.grown[plant.id];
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

  // Sprouts, flowers and crystals, with a soft glow on those the staff can reach.
  const eye = { x: p.x, y: p.y - 1.1 };
  const reach = (at, own) => {
    if (!engine.staff || !clearLine(world, eye, at, own)) return;
    glow(at.x, at.y, 2.4, still ? 0.55 : 0.45 + Math.sin(_clock * 3) * 0.2, '255,240,150', 'can');
  };
  for (const c of engine.crystals) {
    const at = { x: c.x + 0.5, y: c.y + 0.5 };
    const lit = engine.lit.includes(c.id);
    if (!lit) reach(at, [c]);
    else glow(at.x, at.y, 2.6, 0.8);
    put(crystalSprite(px, c.dirs.join(), crystalDir(engine, c), lit), c.x - 0.6, c.y - 0.6, 2.2, 2.2);
  }
  for (const plant of engine.sprouts) {
    const lit = isOn(engine, plant.id);
    const at = sproutPoint(plant);
    if (!lit) reach(at, plantCells(plant));
    else glow(at.x, at.y, plant.grows === 'flower' ? 2.8 : 2, 0.7);
    if (plant.grows === 'lift') {
      put(budSprite(px, lit), at.x - 1, at.y - 1, 2, 2);
      continue;
    }
    if (plant.grows === 'flower') {
      put(flowerSprite(px, lit), at.x - 1, at.y - 1, 2, 2);
      continue;
    }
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

  drawParticles(ctx, s.particles, cam, ts);

  // The third help: what to tap, or the way to where to stand.
  if (sh.help.step === 3 && sh.help.t > 0 && !sh.ending) {
    drawPointer(ctx, pointAt(sh.help, engine), p, X, Y, ts, t, glow);
  }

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

  if (sh.ending) drawEnding(ctx, s, still);
  else if (!ui.hideHud) {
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

/** A gold ring round a thing to tap, or a path of lights to a place to stand. */
function drawPointer(ctx, at, p, X, Y, ts, t, glow) {
  const beat = 1 + Math.sin(t * 5) * 0.09;
  const ring = (x, y, rx, ry) => {
    for (const [width, color] of [[0.3, OUT], [0.17, '#ffd23f'], [0.05, '#fffbe2']]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.lineWidth = width * ts;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  };
  if (at.ring) {
    glow(at.ring.x, at.ring.y, 3.2, 0.7);
    ring(X(at.ring.x), Y(at.ring.y), 0.95 * ts * beat, 0.95 * ts * beat);
    return;
  }
  const dx = at.spot.x - p.x;
  const dy = at.spot.y - p.y;
  const n = Math.floor(Math.hypot(dx, dy) / 0.7);
  for (let i = 0; i < n; i++) {
    const k = (i + (t * 1.6) % 1) / n;
    const x = X(p.x + dx * k);
    const y = Y(p.y + dy * k - 0.4);
    oval(ctx, x, y, 0.15 * ts, 0.15 * ts, 0, '#ffe566', 0.06 * ts);
  }
  glow(at.spot.x, at.spot.y - 0.5, 3, 0.7);
  ring(X(at.spot.x), Y(at.spot.y - 0.08), 0.75 * ts * beat, 0.26 * ts * beat);
  // And an arrow bobbing over it.
  const top = Y(at.spot.y - 2.1 + Math.sin(t * 4) * 0.15);
  ctx.beginPath();
  const x = X(at.spot.x);
  for (const [ax, ay] of [[-0.2, -0.55], [0.2, -0.55], [0.2, -0.1], [0.45, -0.1], [0, 0.4], [-0.45, -0.1], [-0.2, -0.1]]) {
    ctx.lineTo(x + ax * ts, top + ay * ts);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 0.09 * ts;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

/** `text` in as few lines as fit `maxW` at the current type. */
export function wrap(ctx, text, maxW) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    const longer = lines[last] ? lines[last] + ' ' + word : word;
    if (lines[last] && ctx.measureText(longer).width > maxW) lines.push(word);
    else lines[last] = longer;
  }
  return lines;
}

/**
 * Where the light's words may go: under the pads on a tall screen; on a wide one
 * under the top row, or `low`, at the bottom.
 */
export function helpBubble(ctx, text, low) {
  const wide = W > H;
  const w = wide ? Math.min(400, W - 260) : W - 24;
  ctx.font = '800 17px system-ui';
  const lines = wrap(ctx, text, w - 28);
  const h = lines.length * 22 + 18;
  const y = !wide ? H - h - 16 - CHROME.bottom : low ? H - h - 10 - CHROME.bottom : shrineButtons(W, H).help.y + shrineButtons(W, H).help.h + 8;
  return { x: (W - w) / 2, y, w, h, lines };
}

function drawHelpWords(ctx, s, X, Y) {
  const sh = s.shrine;
  const { engine } = sh;
  const room = sh.rooms[sh.room];
  let text = words(sh.help, room);
  if (!text) return;
  if (!s.ui.showTouch) text = text.replace('Tap', 'Click').replace(' tap ', ' click ');
  // Where it hides the least: above all not what it points at.
  const at = pointAt(sh.help, engine);
  const things = [[at.ring || at.spot, sh.help.step === 3 ? 10 : 0], [s.player, 4], [{ x: room.exit.x + 0.5, y: room.exit.y }, 1],
    ...[...engine.sprouts, ...engine.crystals].map(q => [{ x: q.x + 0.5, y: q.y + 0.5 }, 3])];
  const hides = (r) => things.reduce((sum, [q, much]) => sum
    + (X(q.x) > r.x - 12 && X(q.x) < r.x + r.w + 12 && Y(q.y) > r.y - 12 && Y(q.y) < r.y + r.h + 12 ? much : 0), 0);
  const top = helpBubble(ctx, text, false);
  const low = helpBubble(ctx, text, true);
  const r = hides(low) < hides(top) ? low : top;
  ctx.save();
  box(ctx, r.x, r.y, r.w, r.h, 14, 'rgba(6,14,10,0.9)');
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffd23f';
  ctx.stroke();
  ctx.font = '800 17px system-ui';
  ctx.fillStyle = '#fff6cf';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  r.lines.forEach((line, i) => fitText(ctx, line, W / 2, r.y + 20 + i * 22, r.w - 20));
  ctx.restore();
}

/** The two suns, the room's name, the one line of help and the light's words. */
function drawShrineHud(ctx, s, X, Y) {
  const sh = s.shrine;
  const { engine } = sh;
  const room = sh.rooms[sh.room];
  const { menu, more, debug, help } = shrineButtons(W, H);
  // Between the buttons, level with them on a tall screen, clear of the light.
  const cy = W > H ? menu.y + 15 : menu.y + menu.h / 2;
  const cx = W > H ? W / 2 : (more.x + more.w + help.x) / 2;
  if (engine.staff) {
    ctx.save();
    ctx.lineJoin = 'round';
    box(ctx, cx - 35, cy - 16, 70, 32, 16, 'rgba(6,14,10,0.7)');
    for (let i = 0; i < LIGHTS; i++) {
      const ready = i < LIGHTS - engine.lit.length;
      sun(ctx, cx - 15 + i * 30, cy, 12.5, ready ? '#ffd23f' : '#4d5a50', ready ? '#8a5a14' : '#232b25');
    }
    ctx.restore();
  }
  // On a tall screen the words go under Debug while it is out.
  let y = (W > H ? cy + 20 : (CHROME.row ? debug.y + debug.h : menu.y + menu.h) + 6);
  // Level with the light on a wide screen, the words stop short of it.
  const widest = W > H && sh.help.ready ? 2 * (help.x - W / 2) - 8 : W - 40;
  const line = (text, size, alpha) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `800 ${size}px system-ui`;
    drawPill(ctx, text, W / 2, y, size + 12, widest, 'rgba(6,14,10,0.78)');
    ctx.restore();
    y += size + 16;
  };
  if (sh.cheer > 0) line('You found a hidden chest!', 16, sh.cheer * 2);
  if (sh.banner > 0) line(`${sh.room + 1}. ${room.name}`, 16, sh.banner * 2);
  if (sh.hint > 0) {
    const tip = room.tip || 'Tap a sprout to light it';
    line(s.ui.showTouch ? tip : tip.replace('Tap', 'Click').replace(' tap ', ' click '), 15, sh.hint * 2);
  }
  drawHelpWords(ctx, s, X, Y);
}

// ─── The ending ─────────────────────────────────────────────────────────────

/** A time as a child would say it. */
export function saidTime(t) {
  const min = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return min ? `${min} min ${sec} sec` : `${sec} sec`;
}

/** The heart piece: a cut stone the shape of a heart, with one broken side. */
function paintHeart(g, lit) {
  const shape = () => {
    g.beginPath();
    g.moveTo(0.5, 0.94);
    g.bezierCurveTo(0.16, 0.7, 0.02, 0.52, 0.04, 0.32);
    g.bezierCurveTo(0.08, 0.02, 0.42, 0.02, 0.5, 0.24);
    g.bezierCurveTo(0.6, 0.04, 0.86, 0.04, 0.93, 0.24);
    // Where the other pieces fit.
    for (const [x, y] of [[0.8, 0.34], [0.95, 0.44], [0.78, 0.55], [0.84, 0.66]]) g.lineTo(x, y);
    g.bezierCurveTo(0.74, 0.76, 0.62, 0.86, 0.5, 0.94);
    g.closePath();
  };
  const facet = (points, color) => {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  const c = lit ? ['#4fc46a', '#8fe66f', '#2e9a52', '#d9ffa8', '#ffe566'] : ['#5b6d62', '#6b7d70', '#47564d', '#7d8e81', '#8a9488'];
  shape();
  g.fillStyle = c[0];
  g.fill();
  g.save();
  g.clip();
  facet([[0, 0], [0.5, 0.24], [0.3, 0.44], [0, 0.36]], c[1]);
  facet([[0.5, 0.24], [1, 0], [1, 0.3], [0.68, 0.44]], c[1]);
  facet([[0, 0.36], [0.3, 0.44], [0.5, 1], [0, 1]], c[2]);
  facet([[0.68, 0.44], [1, 0.3], [1, 1], [0.5, 1]], c[2]);
  facet([[0.5, 0.24], [0.68, 0.44], [0.5, 0.64], [0.3, 0.44]], c[3]);
  facet([[0.5, 0.4], [0.57, 0.46], [0.5, 0.53], [0.43, 0.46]], c[4]);
  g.strokeStyle = 'rgba(255,255,230,0.55)';
  g.lineWidth = 0.014;
  g.beginPath();
  for (const [x1, y1, x2, y2] of [[0.3, 0.44, 0.5, 0.94], [0.68, 0.44, 0.5, 0.94], [0.3, 0.44, 0.04, 0.32], [0.68, 0.44, 0.93, 0.24], [0.5, 0.64, 0.5, 0.94]]) {
    g.moveTo(x1, y1); g.lineTo(x2, y2);
  }
  g.stroke();
  oval(g, 0.22, 0.25, 0.09, 0.05, -0.6, lit ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.25)');
  g.restore();
  shape();
  g.lineJoin = 'round';
  g.lineWidth = 0.04;
  g.strokeStyle = OUT;
  g.stroke();
}

let _hearts = null;

function hearts(size) {
  const px = Math.ceil(size * SX);
  if (_hearts?.px !== px) {
    const make = (lit) => {
      const c = makeCanvas(px, px);
      const g = c.getContext('2d');
      g.scale(px, px);
      paintHeart(g, lit);
      return c;
    };
    _hearts = { px, dim: make(false), lit: make(true) };
  }
  return _hearts;
}

/** The heart piece lights, and what he did is said. */
function drawEnding(ctx, s, still) {
  const { t, result } = s.shrine.ending;
  const k = Math.max(0, Math.min(1, (t - 0.3) / 0.9));
  const size = Math.min(132, H * 0.3);
  const cx = W / 2;
  const cy = Math.round(H * 0.34);
  ctx.save();
  ctx.fillStyle = `rgba(4,12,8,${Math.min(0.78, t * 2)})`;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 1.5);
  glow.addColorStop(0, `rgba(255,232,130,${0.75 * k})`);
  glow.addColorStop(0.45, `rgba(150,230,110,${0.3 * k})`);
  glow.addColorStop(1, 'rgba(150,230,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - size * 1.5, cy - size * 1.5, size * 3, size * 3);
  ctx.fillStyle = `rgba(255,240,170,${0.16 * k})`;
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + (still ? 0 : t * 0.25);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 1.25, a, a + 0.2);
    ctx.fill();
  }

  // It swells a little as it takes the light.
  const big = size * (1 + (still ? 0 : Math.sin(Math.min(1, k) * Math.PI) * 0.14));
  const art = hearts(size);
  ctx.drawImage(art.dim, cx - big / 2, cy - big / 2, big, big);
  ctx.globalAlpha = k;
  ctx.drawImage(art.lit, cx - big / 2, cy - big / 2, big, big);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const far = size * (0.55 + (i % 3) * 0.17);
    const twinkle = still ? 1 : 0.6 + Math.sin(t * 5 + i * 2) * 0.4;
    sun(ctx, cx + Math.cos(a) * far, cy + Math.sin(a) * far * 0.8, (3 + (i % 3) * 1.5) * twinkle, '#fff4b0', 'rgba(150,110,20,0.8)');
  }
  ctx.globalAlpha = 1;

  let y = cy + size * 0.68;
  const line = (text, px, ink, gap = 8) => {
    ctx.font = `800 ${px}px system-ui`;
    drawPill(ctx, text, cx, y, px + 16, W - 24, 'rgba(6,14,10,0.85)', ink);
    y += px + 16 + gap;
  };
  line('You woke the Forest Shrine!', 24, '#fff6cf', 10);
  if (result.full) line('Your time: ' + saidTime(result.time), 18, '#f2fff7');
  if (result.newBest) line('New best time!', 20, '#ffd23f');
  else if (result.best) line('Best time: ' + saidTime(result.best), 18, '#ffe9a0');
  if (t >= SKIP_AFTER) {
    ctx.font = '700 14px system-ui';
    ctx.fillStyle = 'rgba(232,255,240,0.85)';
    ctx.textAlign = 'center';
    fitText(ctx, (s.ui.showTouch ? 'Tap' : 'Click') + ' to go home', cx, H - 18 - CHROME.bottom, W - 40);
  }
  ctx.restore();
}

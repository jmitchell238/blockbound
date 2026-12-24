/**
 * Placed furniture, torches and lanterns, painted as vectors.
 *
 * Furniture is painted in unit coordinates (one tile = 1). The static part is
 * rasterised once per size and light bucket and darkened in that cached copy
 * (ctx.filter is far too slow for this). Flames are drawn live on top and are
 * never darkened, because they are the light.
 */
import { BLOCK, PORTAL_CELLS, WOODS, WOODEN, inWood, oakOf, isCrop, isDecor, isBed, isTrapDoor, footOf, STAINED } from '../content/blocks.js';
import { WOOD, inTone } from './woodTones.js';
import { CROP_PAINTERS } from './crops.js';
import { DECOR_PAINTERS } from './decorArt.js';
import { paintPortalFrame } from './portalArt.js';
import { deviceScale } from './iconCache.js';

const OUTLINE = '#3a2418';
const LINE = 0.035;
const LIGHT_STEPS = 8;
const MAX_ENTRIES = 220;
const cache = new Map();

const STONE = { light: '#bcc4d0', base: '#8f98a7', shade: '#687082' };
const IRON = { light: '#c3cbd6', base: '#7d8796', shade: '#4c5565' };

function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function shape(g, build, fill, line) {
  g.beginPath();
  build(g);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line !== 0) {
    g.lineWidth = line || LINE;
    g.strokeStyle = OUTLINE;
    g.lineJoin = 'round';
    g.stroke();
  }
}

function box(g, x, y, w, h, r, fill, line) {
  shape(g, (c) => rr(c, x, y, w, h, r), fill, line);
}

function stroke(g, build, color, width) {
  g.beginPath();
  build(g);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.stroke();
}

function seg(g, x0, y0, x1, y1, color, width) {
  stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, color, width);
}

function dot(g, x, y, r, fill, line) {
  shape(g, (c) => c.arc(x, y, r, 0, Math.PI * 2), fill, line);
}

// ─── Static painters ────────────────────────────────────────────────────────

/** One tall door in a 1 x 2 space; each half shows its own slice. */
function paintDoor(g, half, open) {
  if (open === 'icon') {
    // The whole door in one square, for the hotbar and menus.
    g.translate(0.24, 0.01);
    g.scale(0.52, 0.49);
    half = 0;
    open = false;
  } else if (open === 'short') {
    // An old one-tile door with no upper half.
    g.scale(1, 0.5);
    half = 0;
    open = false;
  }
  g.translate(0, -half);
  // frame
  box(g, 0.08, 0.02, 0.84, 1.98, 0.09, WOOD.deep);
  if (open) {
    box(g, 0.16, 0.1, 0.68, 1.9, 0.05, '#2a1b14');
    // warm floor inside the doorway keeps it from reading as a hole
    box(g, 0.18, 1.82, 0.64, 0.17, 0.02, '#4a3020', 0);
    // leaf swung back against the hinge side, seen nearly edge-on
    shape(g, (c) => { c.moveTo(0.16, 0.1); c.lineTo(0.36, 0.2); c.lineTo(0.36, 1.88); c.lineTo(0.16, 1.99); c.closePath(); }, WOOD.base);
    seg(g, 0.215, 0.2, 0.215, 1.88, WOOD.light, 0.03);
    seg(g, 0.305, 0.27, 0.305, 1.82, WOOD.shade, 0.025);
    dot(g, 0.31, 1.15, 0.035, '#f4c542', 0.02);
    return;
  }
  box(g, 0.15, 0.09, 0.7, 1.91, 0.06, WOOD.base);
  seg(g, 0.19, 0.16, 0.19, 1.94, WOOD.light, 0.035);
  seg(g, 0.81, 0.16, 0.81, 1.94, WOOD.shade, 0.045);
  // rounded window in the top half
  shape(g, (c) => { c.moveTo(0.29, 0.66); c.lineTo(0.29, 0.44); c.bezierCurveTo(0.29, 0.17, 0.71, 0.17, 0.71, 0.44); c.lineTo(0.71, 0.66); c.closePath(); }, '#9fd8f4', 0.045);
  seg(g, 0.36, 0.55, 0.47, 0.34, '#e8f8ff', 0.05);
  seg(g, 0.5, 0.25, 0.5, 0.66, WOOD.deep, 0.035);
  seg(g, 0.29, 0.47, 0.71, 0.47, WOOD.deep, 0.035);
  // lower panels, the middle one bridging the tile join
  for (const [y, h] of [[0.8, 0.46], [1.38, 0.46]]) {
    box(g, 0.27, y, 0.46, h, 0.05, WOOD.shade, 0.02);
    box(g, 0.305, y + 0.035, 0.405, h - 0.06, 0.035, WOOD.light, 0);
    box(g, 0.32, y + 0.055, 0.39, h - 0.08, 0.03, WOOD.base, 0);
  }
  // hinges and handle
  box(g, 0.15, 0.3, 0.09, 0.07, 0.02, IRON.shade, 0.015);
  box(g, 0.15, 1.6, 0.09, 0.07, 0.02, IRON.shade, 0.015);
  dot(g, 0.76, 1.32, 0.048, '#f4c542', 0.025);
  dot(g, 0.747, 1.305, 0.015, '#fff4b0', 0);
}

const BED_LOOKS = {
  plain: { cover: '#e8607a', hi: '#ff9db0', low: '#b83f5c', fold: '#fbe3e8' },
  soft: { cover: '#5a86d8', hi: '#a4c4f4', low: '#3c62a8', fold: '#eaf2ff' },
  gold: { frame: '#f2b422', lit: '#fff1a8', rail: '#c8881a', cover: '#8a4ac0', hi: '#c090e8', low: '#62308c', fold: '#ffe27a' },
};

function paintBed(g, kind) {
  const k = { frame: WOOD.base, lit: WOOD.light, rail: WOOD.shade, ...(BED_LOOKS[kind] || BED_LOOKS.plain) };
  // A pine or spruce one is bulkier, so its wood shows from across the room.
  const bulk = kind === 'timber' ? 0.06 : 0;
  // headboard and foot board
  box(g, 0.02, 0.24 - bulk, 0.15 + bulk / 2, 0.74 + bulk, 0.07, k.frame);
  seg(g, 0.06, 0.32 - bulk, 0.06, 0.86, k.lit, 0.03);
  box(g, 0.87 - bulk / 2, 0.5 - bulk, 0.11 + bulk / 2, 0.48 + bulk, 0.05, k.frame);
  // base rail
  box(g, 0.13, 0.76, 0.78, 0.13, 0.03, k.rail);
  // mattress
  box(g, 0.14, 0.56, 0.76, 0.23, 0.07, '#f6efe4');
  // pillow
  box(g, 0.16, 0.43, 0.27, 0.19, 0.09, '#ffffff');
  seg(g, 0.21, 0.57, 0.38, 0.57, '#cfdbee', 0.035);
  // blanket
  shape(g, (c) => {
    c.moveTo(0.4, 0.54); c.quadraticCurveTo(0.6, 0.47, 0.84, 0.52); c.quadraticCurveTo(0.91, 0.55, 0.9, 0.64);
    c.lineTo(0.9, 0.77); c.lineTo(0.4, 0.77); c.closePath();
  }, k.cover);
  seg(g, 0.55, 0.53, 0.82, 0.55, k.hi, 0.045);
  seg(g, 0.47, 0.73, 0.86, 0.73, k.low, 0.045);
  box(g, 0.39, 0.52, 0.11, 0.26, 0.04, k.fold, 0.025);
  if (kind === 'soft') {
    // a second, puffy pillow
    box(g, 0.19, 0.3, 0.22, 0.17, 0.08, '#cfe0ff');
  } else if (kind === 'gold') {
    dot(g, 0.095, 0.21, 0.08, '#ffd84a', 0.03);
    dot(g, 0.925, 0.47, 0.065, '#ffd84a', 0.03);
    dot(g, 0.68, 0.64, 0.055, '#ffd84a', 0.02);
  } else if (kind === 'timber') {
    // a plank side board in front of the mattress
    box(g, 0.14, 0.72, 0.76, 0.2, 0.03, k.frame);
    seg(g, 0.18, 0.765, 0.84, 0.765, k.lit, 0.03);
    seg(g, 0.18, 0.855, 0.84, 0.855, WOOD.shade, 0.025);
  }
}

/**
 * A wide bed in one piece, `len` tiles long with the head at the left. Each tile
 * draws its own half of this, so there is no seam in the middle.
 */
function paintWideBed(g, kind, len = 2) {
  const k = { frame: WOOD.base, lit: WOOD.light, rail: WOOD.shade, ...(BED_LOOKS[kind] || BED_LOOKS.plain) };
  const bulk = kind === 'timber' ? 0.06 : 0;
  const end = len - 0.04;
  // headboard and foot board, down to the floor
  box(g, 0.04, 0.24 - bulk, 0.16 + bulk / 2, 0.74 + bulk, 0.07, k.frame);
  seg(g, 0.085, 0.32 - bulk, 0.085, 0.9, k.lit, 0.03);
  box(g, end - 0.14 - bulk / 2, 0.5 - bulk, 0.14 + bulk / 2, 0.48 + bulk, 0.06, k.frame);
  seg(g, end - 0.095, 0.57 - bulk, end - 0.095, 0.9, k.lit, 0.03);
  // side rail and mattress
  box(g, 0.19, 0.75, end - 0.32, 0.14, 0.03, k.rail);
  box(g, 0.19, 0.57, end - 0.32, 0.22, 0.07, '#f6efe4');
  // pillow
  box(g, 0.23, 0.42, 0.42, 0.2, 0.09, '#ffffff');
  seg(g, 0.3, 0.565, 0.58, 0.565, '#cfdbee', 0.035);
  // blanket
  shape(g, (c) => {
    c.moveTo(0.64, 0.53); c.quadraticCurveTo(len * 0.55, 0.46, end - 0.2, 0.52);
    c.quadraticCurveTo(end - 0.11, 0.55, end - 0.11, 0.65); c.lineTo(end - 0.11, 0.78); c.lineTo(0.64, 0.78); c.closePath();
  }, k.cover);
  seg(g, 0.87, 0.545, end - 0.27, 0.56, k.hi, 0.045);
  seg(g, 0.75, 0.735, end - 0.17, 0.735, k.low, 0.045);
  box(g, 0.63, 0.51, 0.13, 0.28, 0.04, k.fold, 0.025);
  if (kind === 'soft') {
    // a second, puffy pillow
    box(g, 0.27, 0.29, 0.32, 0.17, 0.08, '#cfe0ff');
  } else if (kind === 'gold') {
    dot(g, 0.12, 0.2, 0.085, '#ffd84a', 0.03);
    dot(g, end - 0.07, 0.46, 0.07, '#ffd84a', 0.03);
    for (const t of [0.3, 0.55, 0.8]) dot(g, 0.76 + (end - 0.87) * t, 0.64, 0.05, '#ffd84a', 0.02);
  } else if (kind === 'timber') {
    // a plank side board in front of the mattress
    box(g, 0.19, 0.72, end - 0.32, 0.19, 0.03, k.frame);
    seg(g, 0.24, 0.765, end - 0.19, 0.765, k.lit, 0.03);
    seg(g, 0.24, 0.85, end - 0.19, 0.85, WOOD.shade, 0.025);
  }
}

/** The small bed of old worlds, the head half of a wide one, or its slot picture. */
function paintHead(g, kind, shape) {
  if (shape === 'icon') {
    // Shorter than it is placed, so it stands taller in a slot.
    const k = 0.97 / 1.4;
    g.translate(0.02, 0.5 - 0.6 * k);
    g.scale(k, k);
    paintWideBed(g, kind, 1.4);
  } else if (shape) paintWideBed(g, kind);
  else paintBed(g, kind);
}

function paintFoot(g, kind) {
  g.translate(-1, 0);
  paintWideBed(g, kind);
}

/** A treasure chest nobody has opened has gold bands and a glint. */
function paintChest(g, treasure) {
  const band = treasure ? '#f2b422' : IRON.base;
  const stud = treasure ? '#fff1a8' : IRON.light;
  const body = WOOD.base;
  box(g, 0.08, 0.5, 0.84, 0.46, 0.06, body);
  shape(g, (c) => { c.moveTo(0.08, 0.54); c.lineTo(0.08, 0.45); c.bezierCurveTo(0.1, 0.18, 0.9, 0.18, 0.92, 0.45); c.lineTo(0.92, 0.54); c.closePath(); }, WOOD.light);
  seg(g, 0.2, 0.34, 0.45, 0.28, WOOD.hi, 0.04);
  seg(g, 0.14, 0.73, 0.86, 0.73, WOOD.shade, 0.022);
  seg(g, 0.13, 0.91, 0.87, 0.91, WOOD.shade, 0.05);
  // iron bands
  for (const x of [0.18, 0.73]) {
    shape(g, (c) => { c.moveTo(x, 0.96); c.lineTo(x, 0.31); c.quadraticCurveTo(x + 0.045, 0.27, x + 0.09, 0.265); c.lineTo(x + 0.09, 0.96); c.closePath(); }, band, 0.025);
    dot(g, x + 0.045, 0.62, 0.018, stud, 0);
    dot(g, x + 0.045, 0.85, 0.018, stud, 0);
  }
  box(g, 0.07, 0.49, 0.86, 0.075, 0.03, band, 0.025);
  box(g, 0.42, 0.48, 0.16, 0.2, 0.04, '#ffcb2e', 0.03);
  dot(g, 0.5, 0.565, 0.028, OUTLINE, 0);
  seg(g, 0.5, 0.57, 0.5, 0.625, OUTLINE, 0.028);
  seg(g, 0.445, 0.51, 0.445, 0.63, '#fff4b0', 0.02);
  if (!treasure) return;
  seg(g, 0.33, 0.24, 0.33, 0.42, '#fffbe0', 0.035);
  seg(g, 0.24, 0.33, 0.42, 0.33, '#fffbe0', 0.035);
}

function paintHeartCrystal(g) {
  const gem = (x, top, half, fill, lit) => {
    shape(g, (c) => { c.moveTo(x, 0.96); c.lineTo(x - half, 0.72); c.lineTo(x - half * 0.75, top + 0.12); c.lineTo(x, top); c.lineTo(x + half * 0.75, top + 0.12); c.lineTo(x + half, 0.72); c.closePath(); }, fill);
    seg(g, x - half * 0.4, top + 0.17, x - half * 0.45, 0.66, lit, 0.04);
  };
  gem(0.25, 0.5, 0.15, '#e0407f', '#ff9cc4');
  gem(0.76, 0.56, 0.14, '#e0407f', '#ff9cc4');
  gem(0.5, 0.18, 0.22, '#ff5c9a', '#ffd0e4');
}

function crystalGlow(g, t) {
  glow(g, 0.5, 0.58, 1.15, '255,92,154', 0.24 + 0.08 * Math.sin(t * 2.2));
}

function paintFurnace(g) {
  box(g, 0.69, 0.02, 0.18, 0.25, 0.03, STONE.shade);
  box(g, 0.66, 0.02, 0.24, 0.08, 0.03, STONE.base);
  shape(g, (c) => { c.moveTo(0.05, 0.98); c.lineTo(0.05, 0.42); c.bezierCurveTo(0.07, 0.1, 0.93, 0.1, 0.95, 0.42); c.lineTo(0.95, 0.98); c.closePath(); }, STONE.base);
  // a few fitted stones
  box(g, 0.13, 0.3, 0.23, 0.13, 0.05, STONE.light, 0.018);
  box(g, 0.39, 0.22, 0.22, 0.13, 0.05, STONE.light, 0.018);
  box(g, 0.64, 0.3, 0.22, 0.13, 0.05, STONE.shade, 0.018);
  box(g, 0.08, 0.6, 0.13, 0.15, 0.05, STONE.shade, 0.018);
  box(g, 0.8, 0.58, 0.12, 0.17, 0.05, STONE.light, 0.018);
  box(g, 0.08, 0.79, 0.14, 0.15, 0.05, STONE.light, 0.018);
  box(g, 0.79, 0.79, 0.13, 0.15, 0.05, STONE.shade, 0.018);
  // mouth
  shape(g, (c) => { c.moveTo(0.23, 0.87); c.lineTo(0.23, 0.66); c.bezierCurveTo(0.25, 0.41, 0.75, 0.41, 0.77, 0.66); c.lineTo(0.77, 0.87); c.closePath(); }, '#2a1814', 0.05);
  box(g, 0.19, 0.86, 0.62, 0.09, 0.03, IRON.base, 0.028);
}

function paintWorkbench(g) {
  // legs and lower shelf
  box(g, 0.12, 0.34, 0.14, 0.64, 0.035, WOOD.shade);
  box(g, 0.74, 0.34, 0.14, 0.64, 0.035, WOOD.shade);
  box(g, 0.2, 0.72, 0.6, 0.1, 0.02, WOOD.base);
  box(g, 0.34, 0.54, 0.3, 0.18, 0.03, '#c9523f');
  seg(g, 0.4, 0.595, 0.58, 0.595, '#f08a6a', 0.025);
  // apron and top
  box(g, 0.08, 0.34, 0.84, 0.16, 0.03, WOOD.base);
  box(g, 0.01, 0.24, 0.98, 0.14, 0.045, WOOD.light);
  seg(g, 0.08, 0.285, 0.5, 0.285, '#efcc92', 0.028);
  seg(g, 0.55, 0.34, 0.9, 0.34, WOOD.shade, 0.022);
  dot(g, 0.18, 0.43, 0.022, IRON.shade, 0);
  dot(g, 0.82, 0.43, 0.022, IRON.shade, 0);
  // hammer and saw resting on top
  seg(g, 0.16, 0.2, 0.42, 0.2, OUTLINE, 0.085);
  seg(g, 0.16, 0.2, 0.42, 0.2, WOOD.base, 0.045);
  box(g, 0.37, 0.09, 0.12, 0.16, 0.03, IRON.base);
  shape(g, (c) => { c.moveTo(0.58, 0.23); c.lineTo(0.92, 0.23); c.lineTo(0.92, 0.19); c.lineTo(0.62, 0.08); c.closePath(); }, IRON.light, 0.025);
  box(g, 0.53, 0.08, 0.13, 0.16, 0.05, '#c9523f', 0.028);
}

/** Sits at the top of its tile because that is where feet land. */
function paintPlatform(g) {
  // brackets
  for (const [x, d] of [[0.08, 1], [0.92, -1]]) {
    shape(g, (c) => { c.moveTo(x - 0.035 * d, 0.18); c.lineTo(x + 0.14 * d, 0.18); c.quadraticCurveTo(x + 0.04 * d, 0.23, x + 0.035 * d, 0.37); c.lineTo(x - 0.035 * d, 0.37); c.closePath(); }, WOOD.shade, 0.028);
  }
  // no end caps: neighbours must read as one long shelf
  g.fillStyle = WOOD.base;
  g.fillRect(0, 0, 1, 0.21);
  g.fillStyle = WOOD.light;
  g.fillRect(0, 0, 1, 0.07);
  g.fillStyle = WOOD.shade;
  g.fillRect(0, 0.16, 1, 0.05);
  seg(g, 0, 0.012, 1, 0.012, OUTLINE, 0.028);
  seg(g, 0, 0.215, 1, 0.215, OUTLINE, 0.032);
  seg(g, 0.5, 0.02, 0.5, 0.2, WOOD.deep, 0.022);
  seg(g, 0.14, 0.115, 0.34, 0.115, WOOD.shade, 0.018);
  seg(g, 0.64, 0.105, 0.86, 0.105, WOOD.shade, 0.018);
  dot(g, 0.43, 0.11, 0.018, IRON.shade, 0);
  dot(g, 0.57, 0.11, 0.018, IRON.shade, 0);
}

function paintCampfire(g) {
  // crossed logs
  for (const [x0, y0, x1, y1, col] of [[0.2, 0.9, 0.74, 0.65, WOOD.shade], [0.8, 0.9, 0.26, 0.65, '#875530']]) {
    seg(g, x0, y0, x1, y1, OUTLINE, 0.165);
    seg(g, x0, y0, x1, y1, col, 0.105);
    seg(g, x0, y0 - 0.025, x1, y1 - 0.025, WOOD.base, 0.025);
    dot(g, x0, y0, 0.062, WOOD.light, 0.025);
    dot(g, x0, y0, 0.026, WOOD.shade, 0);
  }
  // ring of stones
  const stones = [[0.115, 0.9, 0.088, STONE.base], [0.3, 0.94, 0.085, STONE.light], [0.5, 0.935, 0.095, STONE.base], [0.71, 0.94, 0.085, STONE.shade], [0.885, 0.9, 0.088, STONE.base]];
  for (const [x, y, r, col] of stones) {
    shape(g, (c) => c.ellipse(x, y, r + 0.015, r * 0.68, 0, 0, Math.PI * 2), col, 0.028);
    seg(g, x - r * 0.45, y - r * 0.26, x + r * 0.05, y - r * 0.38, STONE.light, 0.022);
  }
}

/** drawSignText centres words at y = 0.37, so the board is centred there. */
function paintSign(g) {
  box(g, 0.43, 0.55, 0.14, 0.45, 0.03, WOOD.shade);
  seg(g, 0.47, 0.68, 0.47, 0.96, WOOD.base, 0.025);
  box(g, 0.05, 0.11, 0.9, 0.52, 0.08, WOOD.base);
  box(g, 0.1, 0.16, 0.8, 0.42, 0.05, WOOD.board, 0.018);
  seg(g, 0.16, 0.22, 0.6, 0.22, WOOD.boardHi, 0.025);
  seg(g, 0.2, 0.37, 0.52, 0.37, WOOD.boardLine, 0.018);
  seg(g, 0.56, 0.47, 0.82, 0.47, WOOD.boardLine, 0.018);
  for (const [x, y] of [[0.135, 0.195], [0.865, 0.195], [0.135, 0.545], [0.865, 0.545]]) dot(g, x, y, 0.02, IRON.shade, 0);
}

/** Rungs are evenly spaced so stacked ladders tile without a seam. */
function paintLadder(g) {
  for (const y of [0.125, 0.375, 0.625, 0.875]) {
    seg(g, 0.22, y, 0.78, y, OUTLINE, 0.11);
    seg(g, 0.22, y, 0.78, y, WOOD.base, 0.065);
    seg(g, 0.3, y - 0.014, 0.66, y - 0.014, WOOD.light, 0.022);
  }
  for (const x of [0.2, 0.8]) {
    g.fillStyle = OUTLINE;
    g.fillRect(x - 0.075, 0, 0.15, 1);
    g.fillStyle = WOOD.base;
    g.fillRect(x - 0.045, 0, 0.09, 1);
    g.fillStyle = WOOD.light;
    g.fillRect(x - 0.035, 0, 0.028, 1);
    for (const y of [0.125, 0.375, 0.625, 0.875]) dot(g, x, y, 0.022, WOOD.deep, 0);
  }
}

/** `joins`: 1 = a neighbour on the left, 2 = on the right. */
function paintFence(g, joins) {
  const bar = (x0, x1, y) => {
    box(g, x0, y, x1 - x0, 0.14, 0, WOOD.base, 0);
    seg(g, x0, y, x1, y, OUTLINE, 0.035);
    seg(g, x0, y + 0.14, x1, y + 0.14, OUTLINE, 0.035);
    seg(g, x0, y + 0.035, x1, y + 0.035, WOOD.light, 0.025);
  };
  for (const y of [0.28, 0.62]) {
    if (joins & 1) bar(0, 0.5, y);
    if (joins & 2) bar(0.5, 1, y);
  }
  // Stacked posts run past the tile, so the clip leaves one tall post with no join.
  const above = joins & 4;
  const below = joins & 8;
  const top = above ? -0.2 : 0.1;
  const foot = below ? 1.2 : 1;
  box(g, 0.37, top, 0.26, foot - top, 0.08, WOOD.base);
  seg(g, 0.43, above ? -0.2 : 0.18, 0.43, below ? 1.2 : 0.92, WOOD.light, 0.04);
  seg(g, 0.56, above ? -0.2 : 0.2, 0.56, below ? 1.2 : 0.94, WOOD.shade, 0.05);
}

/**
 * A gate between two slim posts, with the fence's rails at the fence's height, a
 * brace and a latch. Open, the leaf is swung back and seen edge on.
 */
function paintGate(g, open) {
  const post = (x) => {
    box(g, x, 0.1, 0.13, 0.9, 0.05, WOOD.base);
    seg(g, x + 0.04, 0.18, x + 0.04, 0.92, WOOD.light, 0.03);
  };
  post(0.005);
  post(0.865);
  if (open) {
    shape(g, (c) => { c.moveTo(0.14, 0.22); c.lineTo(0.3, 0.14); c.lineTo(0.3, 0.86); c.lineTo(0.14, 0.94); c.closePath(); }, WOOD.shade);
    seg(g, 0.22, 0.24, 0.22, 0.84, WOOD.light, 0.035);
    return;
  }
  for (const y of [0.28, 0.62]) box(g, 0.14, y, 0.72, 0.14, 0.02, WOOD.light);
  seg(g, 0.19, 0.68, 0.81, 0.35, OUTLINE, 0.13);
  seg(g, 0.19, 0.68, 0.81, 0.35, WOOD.light, 0.07);
  for (const x of [0.16, 0.76]) box(g, x, 0.25, 0.08, 0.55, 0.02, WOOD.light);
  box(g, 0.74, 0.44, 0.22, 0.09, 0.03, IRON.light, 0.025);
}

/**
 * A trap door. Shut it is a thick hatch lying along the top of its tile, its
 * underside shaded below; open it hangs down the right side (flipped, the left one).
 */
function paintHatch(g, open, iron) {
  const tone = iron ? { light: IRON.light, base: '#98a2b2', shade: IRON.base, deep: IRON.shade }
    : { light: WOOD.light, base: WOOD.base, shade: WOOD.shade, deep: WOOD.deep };
  const metal = iron ? '#3c4452' : IRON.shade;
  const hinge = (x, y, w, h) => box(g, x, y, w, h, 0.02, metal, 0.022);
  if (open) {
    box(g, 0.66, 0.02, 0.32, 0.96, 0.04, tone.base);
    for (const x of [0.765, 0.87]) seg(g, x, 0.07, x, 0.93, tone.deep, 0.022);
    seg(g, 0.7, 0.07, 0.7, 0.93, tone.light, 0.03);
    for (const y of [0.16, 0.76]) {
      box(g, 0.68, y, 0.28, 0.08, 0.02, iron ? tone.deep : tone.shade, 0.022);
    }
    stroke(g, (c) => c.arc(0.72, 0.5, 0.085, 0, Math.PI * 2), metal, 0.045);
    for (const y of [0.06, 0.34]) hinge(0.85, y, 0.14, 0.07);
    return;
  }
  // One thick hatch filling its tile: the lit face on top, its shaded underside below.
  box(g, 0.01, 0.01, 0.98, 0.98, 0.05, tone.deep);
  for (const y of [0.7, 0.86]) seg(g, 0.07, y, 0.93, y, tone.shade, 0.06);
  box(g, 0.01, 0.01, 0.98, 0.6, 0.05, tone.shade);
  box(g, 0.01, 0.01, 0.98, 0.46, 0.05, tone.base);
  seg(g, 0.07, 0.07, 0.93, 0.07, tone.light, 0.05);
  for (const x of [0.34, 0.66]) seg(g, x, 0.04, x, 0.45, tone.deep, 0.025);
  // Ring handle near the free edge, hinges on the other.
  stroke(g, (c) => c.ellipse(0.2, 0.28, 0.1, 0.09, 0, 0, Math.PI * 2), metal, 0.045);
  box(g, 0.165, 0.14, 0.07, 0.08, 0.02, metal, 0.018);
  for (const y of [0.13, 0.31]) hinge(0.72, y, 0.27, 0.07);
  if (iron) for (const x of [0.08, 0.5, 0.92]) for (const y of [0.15, 0.39, 0.54]) dot(g, x, y, 0.025, tone.light, 0.015);
}

// Better benches keep the shape and gain a new top, trim and level pips.
function paintBetterBench(g, level) {
  paintWorkbench(g);
  const top = level === 2 ? STONE : { light: '#ffe57a', shade: '#d98f10', base: '#ffc928' };
  const trim = level === 2 ? '#e07a40' : IRON.light;
  box(g, 0.01, 0.24, 0.98, 0.15, 0.045, level === 2 ? top.light : top.base);
  seg(g, 0.08, 0.285, 0.55, 0.285, level === 2 ? '#ffffff' : top.light, 0.03);
  for (const x of [0.1, 0.72]) {
    box(g, x, 0.36, 0.18, 0.14, 0.03, trim, 0.025);
    box(g, x + 0.02, 0.86, 0.14, 0.12, 0.02, trim, 0.025);
  }
  // one pip per level
  for (let i = 0; i < level; i++) dot(g, 0.5 + (i - (level - 1) / 2) * 0.11, 0.44, 0.045, level === 2 ? '#e07a40' : '#ffd23f', 0.02);
  if (level === 3) {
    shape(g, (c) => { c.moveTo(0.83, 0.02); c.lineTo(0.9, 0.11); c.lineTo(0.83, 0.2); c.lineTo(0.76, 0.11); c.closePath(); }, '#6fe6ff', 0.025);
  }
}

function paintStained(g, hex) {
  g.save();
  g.globalAlpha = 0.62;
  g.fillStyle = hex;
  g.fillRect(0, 0, 1, 1);
  g.restore();
  seg(g, 0.14, 0.42, 0.42, 0.14, 'rgba(255,255,255,0.75)', 0.07);
  seg(g, 0.5, 0.05, 0.5, 0.95, 'rgba(58,36,24,0.55)', 0.035);
  seg(g, 0.05, 0.5, 0.95, 0.5, 'rgba(58,36,24,0.55)', 0.035);
  for (const [x0, y0, x1, y1] of [[0.04, 0.04, 0.96, 0.04], [0.96, 0.04, 0.96, 0.96], [0.96, 0.96, 0.04, 0.96], [0.04, 0.96, 0.04, 0.04]]) {
    seg(g, x0, y0, x1, y1, '#f4fbff', 0.07);
  }
}

const PAINTERS = {
  [BLOCK.FENCE]: paintFence,
  [BLOCK.FENCE_GATE]: paintGate,
  [BLOCK.TRAPDOOR]: (g, open) => paintHatch(g, open, false),
  [BLOCK.IRON_TRAPDOOR]: (g, open) => paintHatch(g, open, true),
  [BLOCK.DOOR]: (g, open) => paintDoor(g, 1, open),
  [BLOCK.DOOR_TOP]: (g, open) => paintDoor(g, 0, open),
  [BLOCK.BED]: (g, shape) => paintHead(g, 'plain', shape),
  [BLOCK.SOFT_BED]: (g, shape) => paintHead(g, 'soft', shape),
  [BLOCK.GOLD_BED]: (g, shape) => paintHead(g, 'gold', shape),
  [BLOCK.BED_FOOT]: (g) => paintFoot(g, 'plain'),
  [BLOCK.SOFT_BED_FOOT]: (g) => paintFoot(g, 'soft'),
  [BLOCK.GOLD_BED_FOOT]: (g) => paintFoot(g, 'gold'),
  [BLOCK.CHEST]: paintChest,
  [BLOCK.HEART_CRYSTAL]: paintHeartCrystal,
  [BLOCK.FURNACE]: paintFurnace,
  [BLOCK.WORKBENCH]: paintWorkbench,
  [BLOCK.PLATFORM]: paintPlatform,
  [BLOCK.CAMPFIRE]: paintCampfire,
  [BLOCK.SIGN]: paintSign,
  [BLOCK.LADDER]: paintLadder,
  [BLOCK.BENCH2]: (g) => paintBetterBench(g, 2),
  [BLOCK.BENCH3]: (g) => paintBetterBench(g, 3),
};
STAINED.forEach((c, i) => { PAINTERS[BLOCK.RED_GLASS + i] = (g) => paintStained(g, c.hex); });

// Each cell of a portal shows its own slice of the 2 x 3 arch.
for (let i = 0; i < PORTAL_CELLS; i++) {
  PAINTERS[BLOCK.PORTAL + i] = (g) => {
    g.translate(-(i % 2), Math.floor(i / 2) - 2);
    paintPortalFrame(g);
  };
}

// Crops share the cache and the night darkening; their second argument is the stage.
Object.assign(PAINTERS, CROP_PAINTERS);
// Their second argument is the variant: joins, or what is in a pot.
Object.assign(PAINTERS, DECOR_PAINTERS);

// Pine and spruce: the oak painter in that wood's colors.
for (const wood of WOODS.slice(1)) {
  for (const oak of WOODEN) {
    const paint = oak === BLOCK.BED ? (g, shape) => paintHead(g, 'timber', shape)
      : PAINTERS[oak];
    if (paint) PAINTERS[inWood(oak, wood)] = (g, arg) => inTone(wood, () => paint(g, arg));
  }
}

// Their feet, the same way (the soft and gold ones are above).
for (const wood of WOODS.slice(1)) {
  PAINTERS[footOf(inWood(BLOCK.BED, wood))] = (g) => inTone(wood, () => paintFoot(g, 'timber'));
}

export const FURNITURE_IDS = Object.keys(PAINTERS).map(Number);

// ─── Flames ─────────────────────────────────────────────────────────────────

/** Flame tongue with its base at (x, y); h is negative-up in canvas space. */
function flame(g, x, y, w, h, sway, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x + sway, y - h);
  g.bezierCurveTo(x + w * 0.2 + sway * 0.4, y - h * 0.65, x + w * 1.15, y - h * 0.3, x + w * 0.62, y - h * 0.02);
  g.quadraticCurveTo(x, y + w * 0.55, x - w * 0.62, y - h * 0.02);
  g.bezierCurveTo(x - w * 1.15, y - h * 0.34, x - w * 0.15 + sway * 0.3, y - h * 0.6, x + sway, y - h);
  g.fill();
}

const glowSprites = new Map();

/** Soft radial glow, pre-rendered once per colour. */
function glow(ctx, x, y, r, rgb, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  let c = glowSprites.get(rgb);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, `rgba(${rgb},1)`);
      grad.addColorStop(0.45, `rgba(${rgb},0.45)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      glowSprites.set(rgb, c);
    }
  }
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * a;
  if (c && glowSprites.has(rgb)) ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
  else {
    ctx.fillStyle = `rgba(${rgb},0.3)`;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = prev;
}

function campfireFlames(ctx, t) {
  glow(ctx, 0.5, 0.6, 0.62, '255,150,40', 0.45 + 0.08 * Math.sin(t * 9));
  const tongues = [[0.36, 0.78, 0.13, 0.4, 0], [0.65, 0.79, 0.12, 0.36, 2.1], [0.5, 0.8, 0.2, 0.62, 4.2]];
  for (const [x, y, w, h, ph] of tongues) {
    const hh = h * (0.86 + 0.14 * Math.sin(t * 8.3 + ph) + 0.06 * Math.sin(t * 17 + ph));
    flame(ctx, x, y, w, hh, 0.055 * Math.sin(t * 5.2 + ph), '#ff6a1f');
  }
  flame(ctx, 0.5, 0.8, 0.135, 0.42 + 0.05 * Math.sin(t * 11), 0.04 * Math.sin(t * 6.1 + 1), '#ffb32e');
  flame(ctx, 0.5, 0.8, 0.075, 0.25 + 0.03 * Math.sin(t * 14), 0.025 * Math.sin(t * 7.7), '#fff2a0');
  ctx.fillStyle = '#ffd25a';
  for (let i = 0; i < 4; i++) {
    const p = (t * 0.55 + i * 0.27) % 1;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * (1 - p);
    ctx.beginPath();
    ctx.arc(0.5 + Math.sin(i * 2.4 + p * 5) * 0.16, 0.5 - p * 0.46, 0.016, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = prev;
  }
}

function furnaceFlames(ctx, t) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0.255, 0.855);
  ctx.lineTo(0.255, 0.66);
  ctx.bezierCurveTo(0.27, 0.45, 0.73, 0.45, 0.745, 0.66);
  ctx.lineTo(0.745, 0.855);
  ctx.closePath();
  ctx.clip();
  glow(ctx, 0.5, 0.84, 0.36, '255,120,30', 0.85 + 0.1 * Math.sin(t * 6));
  for (const [x, h, ph] of [[0.37, 0.24, 0], [0.63, 0.22, 2], [0.5, 0.31, 4]]) {
    flame(ctx, x, 0.84, 0.095, h * (0.85 + 0.18 * Math.sin(t * 9 + ph)), 0.03 * Math.sin(t * 6 + ph), '#ff7a1f');
  }
  flame(ctx, 0.5, 0.845, 0.085, 0.19 + 0.03 * Math.sin(t * 13), 0.02 * Math.sin(t * 8), '#ffd83a');
  ctx.restore();
  // grate bars sit in front of the fire
  for (const x of [0.385, 0.5, 0.615]) seg(ctx, x, 0.73, x, 0.86, OUTLINE, 0.028);
  seg(ctx, 0.27, 0.77, 0.73, 0.77, OUTLINE, 0.028);
}

const FLAMES = {
  [BLOCK.CAMPFIRE]: campfireFlames,
  [BLOCK.FURNACE]: furnaceFlames,
  [BLOCK.HEART_CRYSTAL]: crystalGlow,
};

// ─── Cache ──────────────────────────────────────────────────────────────────

function cachedPiece(id, open, px, bucket, flip) {
  if (typeof document === 'undefined') return null;
  const key = `${id}|${open || 0}|${px}|${bucket}|${flip ? 1 : 0}`;
  let c = cache.get(key);
  if (c) {
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  if (!g) return null;
  g.save();
  g.scale(px, px);
  if (flip) mirror(g);
  PAINTERS[id](g, open);
  g.restore();
  if (bucket < LIGHT_STEPS) {
    // cool darkening, confined to the painted pixels
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(9,10,30,${((1 - bucket / LIGHT_STEPS) * 0.9).toFixed(3)})`;
    g.fillRect(0, 0, px, px);
  }
  cache.set(key, c);
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return c;
}

/** Left and right swapped, for a chair or bed turned to face left. */
function mirror(g) {
  g.translate(1, 0);
  g.scale(-1, 1);
}

/**
 * Draw one furniture tile. Returns false for ids this module does not paint.
 * @param {{light?: number, doorOpen?: boolean, seed?: number, now?: number}} [opts]
 */
export function drawFurniturePiece(ctx, sx, sy, ts, id, opts) {
  if (!PAINTERS[id] || !(ts > 0)) return false;
  const o = opts || {};
  const light = Number.isFinite(o.light) ? Math.max(0, Math.min(1, o.light)) : 1;
  const bucket = Math.round(light * LIGHT_STEPS);
  const oak = oakOf(id);
  // With no variant it is an icon or a drop: a flat rug would not show there.
  const open = isDecor(id) ? o.variant ?? (id === BLOCK.RUG ? 4 : 0)
    : isCrop(id) ? o.stage | 0
    : oak === BLOCK.FENCE ? (o.joins == null ? 3 : o.joins)
    : oak === BLOCK.CHEST ? !!o.treasure
    : oak === BLOCK.FENCE_GATE || isTrapDoor(id) ? !!o.doorOpen
    : isBed(id) ? o.bed
    : (oak === BLOCK.DOOR || oak === BLOCK.DOOR_TOP) && (o.doorOpen ? true : o.doorShape);
  const px = Math.max(8, Math.min(384, Math.round(ts * deviceScale(ctx))));
  const c = cachedPiece(id, open, px, bucket, o.flip);
  if (c) {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c, sx, sy, ts, ts);
    ctx.imageSmoothingEnabled = smooth;
  } else {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(ts, ts);
    ctx.beginPath();
    ctx.rect(0, 0, 1, 1);
    ctx.clip();
    if (o.flip) mirror(ctx);
    PAINTERS[id](ctx, open);
    ctx.restore();
  }
  if (FLAMES[id]) {
    const now = Number.isFinite(o.now) ? o.now : performance.now();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(ts, ts);
    FLAMES[id](ctx, now * 0.001 + (o.seed || 0) * 1.7);
    ctx.restore();
  }
  return true;
}

// ─── Torch and lantern ──────────────────────────────────────────────────────

/** Procedural torch: upright on floor, angled off walls, hanging from ceiling. */
export function drawTorchSprite(ctx, sx, sy, ts, facing, seed) {
  const t = performance.now() * 0.001 + (seed || 0);
  const flicker = 0.88 + 0.1 * Math.sin(t * 7.1) + 0.06 * Math.sin(t * 15.3 + 1.7);
  // base and tip match the previous sprite, so mounts still line up
  let bx = 0.5, by = 0.9, tx = 0.5, ty = 0.38;
  if (facing === 'wall') { by = 0.76; ty = 0.34; }
  else if (facing === 'left') { bx = 0.1; by = 0.66; tx = 0.46; ty = 0.34; }
  else if (facing === 'right') { bx = 0.9; by = 0.66; tx = 0.54; ty = 0.34; }
  else if (facing === 'ceil') { bx = 0.5; by = 0.08; tx = 0.5; ty = 0.6; }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(ts, ts);
  const up = facing !== 'ceil';
  const fy = up ? ty : ty + 0.1;
  glow(ctx, tx, fy - 0.08, 0.55, '255,160,50', 0.4 * flicker);

  if (facing === 'left' || facing === 'right') {
    const wx = facing === 'left' ? 0 : 0.91;
    box(ctx, wx, 0.56, 0.09, 0.22, 0.03, IRON.shade, 0.025);
  } else if (facing === 'ceil') {
    box(ctx, 0.38, 0, 0.24, 0.09, 0.03, IRON.shade, 0.025);
  } else if (facing === 'wall') {
    box(ctx, 0.38, 0.6, 0.24, 0.2, 0.04, IRON.shade, 0.025);
  }
  seg(ctx, bx, by, tx, ty, OUTLINE, 0.15);
  seg(ctx, bx, by, tx, ty, '#a9713f', 0.09);
  // cloth wrap under the flame
  const mx = bx * 0.25 + tx * 0.75;
  const my = by * 0.25 + ty * 0.75;
  seg(ctx, mx, my, tx, ty, OUTLINE, 0.19);
  seg(ctx, mx, my, tx, ty, '#c9523f', 0.13);

  // Flames rise even on a ceiling torch
  const sway = 0.035 * Math.sin(t * 5.3);
  const tall = up ? 1 : 0.85;
  flame(ctx, tx, fy, 0.14, 0.33 * flicker * tall, sway, '#ff6a1f');
  flame(ctx, tx, fy, 0.095, 0.23 * flicker * tall, sway * 0.7, '#ffb32e');
  flame(ctx, tx, fy, 0.05, 0.13, sway * 0.4, '#fff2a0');
  ctx.restore();
}

/**
 * Hanging or floor lantern.
 * @param {'hang'|'floor'} mode
 */
export function drawLanternSprite(ctx, sx, sy, ts, mode, seed) {
  const t = performance.now() * 0.001 + (seed || 0);
  const flicker = 0.9 + 0.1 * Math.sin(t * 9);
  const hang = mode !== 'floor';
  const top = hang ? 0.34 : 0.3;
  const fy = top + 0.36;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(ts, ts);
  glow(ctx, 0.5, top + 0.24, 0.72, '255,180,60', 0.5 * flicker);

  if (hang) {
    box(ctx, 0.36, 0, 0.28, 0.07, 0.025, IRON.shade, 0.025);
    for (const [y, rx] of [[0.11, 0.05], [0.18, 0.03], [0.25, 0.05]]) {
      stroke(ctx, (c) => c.ellipse(0.5, y, rx, 0.055, 0, 0, Math.PI * 2), OUTLINE, 0.055);
      stroke(ctx, (c) => c.ellipse(0.5, y, rx, 0.055, 0, 0, Math.PI * 2), IRON.light, 0.022);
    }
  } else {
    stroke(ctx, (c) => c.arc(0.5, top - 0.02, 0.13, Math.PI, Math.PI * 2), OUTLINE, 0.06);
    stroke(ctx, (c) => c.arc(0.5, top - 0.02, 0.13, Math.PI, Math.PI * 2), IRON.light, 0.028);
    box(ctx, 0.27, 0.9, 0.46, 0.09, 0.03, IRON.shade, 0.03);
    box(ctx, 0.4, 0.82, 0.2, 0.1, 0.02, IRON.base, 0.03);
  }
  // glass
  box(ctx, 0.3, top + 0.08, 0.4, 0.42, 0.1, '#ffc24a', 0.03);
  glow(ctx, 0.5, fy - 0.07, 0.2, '255,252,200', 0.95 * flicker);
  flame(ctx, 0.5, fy, 0.065, 0.2 * flicker, 0.012 * Math.sin(t * 6), '#ff8a1f');
  flame(ctx, 0.5, fy, 0.035, 0.11, 0, '#fff6c0');
  // cage
  seg(ctx, 0.39, top + 0.1, 0.39, top + 0.48, IRON.shade, 0.03);
  seg(ctx, 0.61, top + 0.1, 0.61, top + 0.48, IRON.shade, 0.03);
  seg(ctx, 0.345, top + 0.18, 0.345, top + 0.3, 'rgba(255,255,255,0.8)', 0.028);
  // cap and base plate
  shape(ctx, (c) => { c.moveTo(0.24, top + 0.11); c.quadraticCurveTo(0.34, top - 0.06, 0.5, top - 0.06); c.quadraticCurveTo(0.66, top - 0.06, 0.76, top + 0.11); c.closePath(); }, IRON.base, 0.03);
  seg(ctx, 0.35, top + 0.04, 0.46, top - 0.015, IRON.light, 0.028);
  box(ctx, 0.27, top + 0.46, 0.46, 0.09, 0.03, IRON.base, 0.03);
  ctx.restore();
}

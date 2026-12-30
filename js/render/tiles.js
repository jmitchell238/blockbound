/**
 * Terrain art, painted by code at load time.
 *
 * Each material is a PATCH × PATCH tile canvas that wraps toroidally and is
 * sampled by world x,y, so neighbouring ground reads as one continuous surface
 * instead of the same square stamped over and over. Edges, fringes, leaves and
 * water are separate cached pieces. Nothing here touches the DOM at import time.
 */
import { POLISHED, BLOCK, WOODS, LOG_OF, isLeaves, isLog, oakOf, woodOf, inWood } from '../content/blocks.js';
import { WALL, WALL_TYPES } from '../content/walls.js';
import { ORES } from '../content/materials.js';
import { paintEastWall } from './eastArt.js';
import { TONES, ART } from './woodTones.js';

export const TILE_PX = 128;
export const PATCH = 4;
const P = TILE_PX;
const SIZE = TILE_PX * PATCH;

/** Exposed-side bits. */
export const N = 1;
export const E = 2;
export const S = 4;
export const WEST = 8;

// ─── Pure helpers ───────────────────────────────────────────────────────────

export function mod(a, n) { return ((a % n) + n) % n; }

/**
 * Which cell of a material patch a world tile shows. World widths are all
 * multiples of PATCH, so this is also continuous across the wrap seam.
 */
export function patchCell(wx, ty) {
  return { u: mod(wx, PATCH), v: mod(ty, PATCH) };
}

/**
 * Bitmask of sides whose neighbour does not cover this tile.
 * @param {(x:number,y:number)=>number} getId must wrap x itself
 * @param {(id:number,side:number)=>boolean} covers
 */
export function neighbourMask(getId, tx, ty, covers) {
  let m = 0;
  if (!covers(getId(tx, ty - 1), N)) m |= N;
  if (!covers(getId(tx + 1, ty), E)) m |= E;
  if (!covers(getId(tx, ty + 1), S)) m |= S;
  if (!covers(getId(tx - 1, ty), WEST)) m |= WEST;
  return m;
}

/** Small seeded generator: the same material paints the same way every load. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Canvas helpers ─────────────────────────────────────────────────────────

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Run a shape at every toroidal copy that can touch a w × h canvas. */
function wrapped(w, h, x, y, r, fn) {
  for (let dx = -w; dx <= w; dx += w) {
    if (x + dx + r < 0 || x + dx - r > w) continue;
    for (let dy = -h; dy <= h; dy += h) {
      if (y + dy + r < 0 || y + dy - r > h) continue;
      fn(x + dx, y + dy);
    }
  }
}

/** Closed smooth curve through jittered points around a centre. */
function blobPath(c, x, y, pts) {
  const n = pts.length;
  c.beginPath();
  const mid = (i) => {
    const a = pts[i % n];
    const b = pts[(i + 1) % n];
    return [x + (a[0] + b[0]) / 2, y + (a[1] + b[1]) / 2];
  };
  const s = mid(n - 1);
  c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    c.quadraticCurveTo(x + pts[i][0], y + pts[i][1], m[0], m[1]);
  }
  c.closePath();
}

function blobPoints(rng, rx, ry, n, jitter) {
  const pts = [];
  const off = rng() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    const j = 1 - jitter / 2 + rng() * jitter;
    pts.push([Math.cos(a) * rx * j, Math.sin(a) * ry * j]);
  }
  return pts;
}

function circle(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Jittered grid positions over the patch: even cover without visible rows. */
function scatter(rng, step, fn) {
  const n = Math.round(SIZE / step);
  const s = SIZE / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      fn((i + 0.15 + rng() * 0.7 + (j % 2) * 0.5) * s, (j + 0.15 + rng() * 0.7) * s);
    }
  }
}

/** Rounded pebble lit from the upper left. */
function pebble(c, rng, x, y, rx, ry, base, light, shade) {
  const pts = blobPoints(rng, rx, ry, 7, 0.3);
  wrapped(SIZE, SIZE, x, y, rx * 1.4, (px, py) => {
    c.fillStyle = shade;
    blobPath(c, px + rx * 0.12, py + ry * 0.22, pts);
    c.fill();
    c.fillStyle = base;
    blobPath(c, px, py, pts);
    c.fill();
    c.fillStyle = light;
    c.beginPath();
    c.ellipse(px - rx * 0.24, py - ry * 0.3, rx * 0.42, ry * 0.26, -0.45, 0, Math.PI * 2);
    c.fill();
  });
}

/** Large, faint tonal blotches: variation without noise. */
function blotches(c, rng, step, r, colors) {
  scatter(rng, step, (x, y) => {
    const col = colors[(rng() * colors.length) | 0];
    const rx = r * (0.7 + rng() * 0.7);
    const pts = blobPoints(rng, rx, rx * 0.62, 8, 0.45);
    wrapped(SIZE, SIZE, x, y, rx * 1.4, (px, py) => {
      c.fillStyle = col;
      blobPath(c, px, py, pts);
      c.fill();
    });
  });
}

/** Horizontal wavy band that wraps in x (whole number of periods). */
function wave(c, y, amp, periods, phase, width, color) {
  for (const dy of [-SIZE, 0, SIZE]) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let x = -8; x <= SIZE + 8; x += 8) {
      const yy = y + dy + Math.sin((x / SIZE) * Math.PI * 2 * periods + phase) * amp;
      if (x === -8) c.moveTo(x, yy);
      else c.lineTo(x, yy);
    }
    c.stroke();
  }
}

// ─── Materials ──────────────────────────────────────────────────────────────

function fill(c, color) {
  c.fillStyle = color;
  c.fillRect(0, 0, SIZE, SIZE);
}

function paintDirt(c) {
  const rng = seededRng(11);
  fill(c, '#8a5830');
  blotches(c, rng, 128, 62, ['rgba(165,112,63,0.45)', 'rgba(109,67,36,0.38)', 'rgba(165,112,63,0.3)']);
  scatter(rng, 102, (x, y) => {
    const r = 9 + rng() * 11;
    pebble(c, rng, x, y, r, r * 0.72, '#a5703f', '#c08b57', '#6d4324');
  });
  scatter(rng, 73, (x, y) => {
    c.fillStyle = rng() < 0.5 ? 'rgba(75,45,22,0.55)' : 'rgba(192,139,87,0.55)';
    wrapped(SIZE, SIZE, x, y, 6, (px, py) => circle(c, px, py, 2.5 + rng() * 2));
  });
}

/** Stone is shared by every ore so ore tiles sit invisibly inside it. */
function paintStone(c) {
  const rng = seededRng(23);
  fill(c, '#808897');
  blotches(c, rng, 170, 90, ['rgba(163,171,184,0.3)', 'rgba(104,112,130,0.3)']);
  scatter(rng, 102, (x, y) => {
    const rx = 36 + rng() * 22;
    const ry = rx * (0.58 + rng() * 0.2);
    const pts = blobPoints(rng, rx, ry, 8, 0.28);
    const tone = rng();
    wrapped(SIZE, SIZE, x, y, rx * 1.4, (px, py) => {
      c.fillStyle = '#6b7385';
      blobPath(c, px + 3, py + 6, pts);
      c.fill();
      c.fillStyle = '#a3abb8';
      blobPath(c, px - 1, py - 2, pts);
      c.fill();
      c.fillStyle = tone < 0.33 ? '#8f97a6' : tone < 0.66 ? '#878f9f' : '#949cab';
      blobPath(c, px + 1, py + 2, pts);
      c.fill();
    });
  });
  c.lineCap = 'round';
  scatter(rng, 171, (x, y) => {
    const dx = 14 + rng() * 18;
    const dy = (rng() - 0.5) * 22;
    wrapped(SIZE, SIZE, x, y, 40, (px, py) => {
      c.strokeStyle = 'rgba(70,78,96,0.45)';
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(px - dx, py - dy);
      c.quadraticCurveTo(px, py + 8, px + dx, py + dy);
      c.stroke();
    });
  });
}

function paintSand(c) {
  const rng = seededRng(37);
  fill(c, '#e4c478');
  blotches(c, rng, 128, 66, ['rgba(243,220,154,0.55)', 'rgba(201,163,90,0.22)']);
  for (let i = 0; i < 6; i++) {
    const y = (i + 0.4) * (SIZE / 6);
    const ph = rng() * 6;
    wave(c, y, 6 + rng() * 8, 1 + (i % 3), ph, 12, 'rgba(243,220,154,0.5)');
    wave(c, y + 10, 6 + rng() * 8, 1 + (i % 3), ph, 3, 'rgba(184,144,74,0.2)');
  }
  scatter(rng, 171, (x, y) => {
    const r = 5 + rng() * 6;
    pebble(c, rng, x, y, r, r * 0.7, '#d3ad62', '#fbeab4', '#b8904a');
  });
}

function paintSnow(c) {
  const rng = seededRng(41);
  fill(c, '#e8f3fc');
  scatter(rng, 128, (x, y) => {
    const r = 42 + rng() * 30;
    wrapped(SIZE, SIZE, x, y, r * 1.3, (px, py) => {
      c.fillStyle = 'rgba(191,214,234,0.34)';
      c.beginPath();
      c.ellipse(px + 3, py + 6, r, r * 0.56, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.beginPath();
      c.ellipse(px, py, r, r * 0.56, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(232,243,252,0.7)';
      c.beginPath();
      c.ellipse(px + 3, py + 4, r * 0.82, r * 0.42, 0, 0, Math.PI * 2);
      c.fill();
    });
  });
  c.fillStyle = '#ffffff';
  scatter(rng, 171, (x, y) => wrapped(SIZE, SIZE, x, y, 5, (px, py) => circle(c, px, py, 3.5)));
}

function paintClay(c) {
  const rng = seededRng(43);
  fill(c, '#b07560');
  for (let i = 0; i < 8; i++) {
    const y = (i + 0.5) * (SIZE / 8);
    const ph = rng() * 6;
    wave(c, y, 8, 2, ph, 24 + rng() * 14, i % 2 ? 'rgba(204,142,114,0.65)' : 'rgba(146,88,74,0.5)');
    wave(c, y + 20, 8, 2, ph, 3, 'rgba(100,66,60,0.35)');
  }
  scatter(rng, 128, (x, y) => {
    const r = 7 + rng() * 7;
    pebble(c, rng, x, y, r, r * 0.65, '#c4866e', '#dfa68c', '#8a5446');
  });
}

/** Bark colors: ground, dark groove, lit ridge, knot (or mark) and its heart. */
/** Each wood's bark has its own marks; `plain` is grain and knots. */
const BARKS = {
  plain(c, rng, x0, w, [, groove, ridge, knot, heart]) {
    grain(c, rng, x0, w, groove, ridge, 6, 6, 3);
    knotHoles(c, rng, x0, w, knot, heart);
  },
  // Deep, broken furrows.
  ridge(c, rng, x0, w, [, groove, ridge, knot]) {
    grain(c, rng, x0, w, groove, ridge, 5, 9, 4);
    for (let k = 0; k < 9; k++) {
      dash(c, x0 + w * rng(), rng() * SIZE, 10 + rng() * 16, 5, knot, -0.5);
    }
  },
  // White, with short dark marks lying across.
  birch(c, rng, x0, w, [, soft, lit, mark, heart]) {
    grain(c, rng, x0, w, soft, lit, 3, 3, 3);
    for (let k = 0; k < 11; k++) {
      const y = (k + rng() * 0.7) * (SIZE / 11);
      const x = x0 + w * rng();
      dash(c, x, y, 14 + rng() * 30, 4 + rng() * 6, mark, 0);
      dash(c, x + 4, y + 1, 8 + rng() * 10, 3, heart, 0);
    }
  },
  // Rings all the way up, with fibres between them.
  ring(c, rng, x0, w, [, groove, ridge, knot]) {
    for (let k = 0; k < 90; k++) dash(c, x0 + w * rng(), rng() * SIZE, 2.5, 8 + rng() * 14, k % 2 ? knot : ridge, 0);
    for (let y = 0; y < SIZE; y += P / 4) {
      c.fillStyle = groove;
      c.beginPath();
      c.moveTo(x0, y + 4);
      c.quadraticCurveTo(x0 + w / 2, y + 16, x0 + w, y + 4);
      c.lineTo(x0 + w, y + 10);
      c.quadraticCurveTo(x0 + w / 2, y + 24, x0, y + 10);
      c.fill();
      c.fillStyle = ridge;
      c.fillRect(x0 + w * 0.12, y + 2, w * 0.7, 3);
    }
  },
  // Dark and sleek, crossed by short pale lines.
  smooth(c, rng, x0, w, [, groove, ridge, line, heart]) {
    grain(c, rng, x0, w, groove, ridge, 2, 2, 2);
    for (let k = 0; k < 14; k++) {
      const y = (k + rng() * 0.6) * (SIZE / 14);
      const x = x0 + w * rng();
      const long = 16 + rng() * 22;
      dash(c, x, y + 3, long, 3, heart, 0);
      dash(c, x, y, long, 3, line, 0);
    }
  },
};

/** A short round-ended mark, wrapped so the patch repeats. */
function dash(c, x, y, w, h, color, turn) {
  wrapped(SIZE, SIZE, x, y, Math.max(w, h), (px, py) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(px, py, w / 2, h / 2, turn, 0, Math.PI * 2);
    c.fill();
  });
}

// Vertical grain: whole sine periods over the patch height so it repeats.
function grain(c, rng, x0, w, groove, ridge, lines, wide, narrow) {
  for (let g = 0; g < lines; g++) {
    const gx = x0 + w * (0.1 + g * (0.96 / lines) + rng() * 0.05);
    const periods = 2 + ((rng() * 3) | 0);
    const ph = rng() * 6;
    const amp = 2 + rng() * 5;
    for (const [off, lw, style] of [[0, wide, groove], [5, narrow, ridge]]) {
      c.strokeStyle = style;
      c.lineWidth = lw;
      c.beginPath();
      for (let y = -8; y <= SIZE + 8; y += 8) {
        const xx = gx + off + Math.sin((y / SIZE) * Math.PI * 2 * periods + ph) * amp;
        if (y === -8) c.moveTo(xx, y);
        else c.lineTo(xx, y);
      }
      c.stroke();
    }
  }
}

function knotHoles(c, rng, x0, w, knot, heart) {
  for (let k = 0; k < 3; k++) {
    const ky = rng() * SIZE;
    const kx = x0 + w * (0.25 + rng() * 0.45);
    wrapped(SIZE, SIZE, kx, ky, 26, (px, py) => {
      c.fillStyle = knot;
      c.beginPath();
      c.ellipse(px, py, 12, 19, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = heart;
      c.beginPath();
      c.ellipse(px + 1, py + 1, 7, 12, 0, 0, Math.PI * 2);
      c.fill();
    });
  }
}

function paintWood(c, bark = ART.oak.bark) {
  const [ground] = bark.colors;
  const rng = seededRng(47);
  c.lineCap = 'round';
  for (let col = 0; col < PATCH; col++) {
    const x0 = col * P + P * 0.07;
    const w = P * 0.86;
    c.save();
    c.beginPath();
    c.rect(x0, 0, w, SIZE);
    c.clip();
    c.fillStyle = ground;
    c.fillRect(x0, 0, w, SIZE);
    BARKS[bark.style || 'plain'](c, rng, x0, w, bark.colors);
    // Round the column: lit left, cool shade right.
    const g = c.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(50,28,14,0.55)');
    g.addColorStop(0.08, 'rgba(50,28,14,0)');
    g.addColorStop(0.24, 'rgba(255,214,160,0.22)');
    g.addColorStop(0.5, 'rgba(255,214,160,0)');
    g.addColorStop(0.92, 'rgba(36,18,24,0.45)');
    g.addColorStop(1, 'rgba(36,18,24,0.72)');
    c.fillStyle = g;
    c.fillRect(x0, 0, w, SIZE);
    c.restore();
  }
}

function rounded(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function paintPlanks(c, t = ART.oak.planks) {
  const rng = seededRng(53);
  fill(c, t.gap);
  const h = P / 2;
  for (let row = 0; row < PATCH * 2; row++) {
    const y = row * h;
    let x = (row * 0.37 % 1) * SIZE;
    const lens = [1.5, 1.25, 1.25];
    for (let i = 0; i < lens.length; i++) {
      const w = lens[i] * P;
      const tone = t.boards[(rng() * 3) | 0];
      const k = rng();
      wrapped(SIZE, SIZE, x + w / 2, y + h / 2, w / 2 + 4, (cx, cy) => {
        const bx = cx - w / 2;
        const by = cy - h / 2;
        c.fillStyle = tone;
        rounded(c, bx + 2, by + 2, w - 4, h - 4, 9);
        c.fill();
        c.fillStyle = t.lit;
        rounded(c, bx + 6, by + 4, w - 12, 7, 3.5);
        c.fill();
        c.strokeStyle = t.grain;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(bx + 18, by + h * 0.5);
        c.bezierCurveTo(bx + w * 0.3, by + h * (0.3 + k * 0.3), bx + w * 0.6, by + h * 0.75, bx + w - 20, by + h * 0.55);
        c.stroke();
        c.fillStyle = t.nail;
        circle(c, bx + 13, by + h * 0.62, 3.5);
        circle(c, bx + w - 13, by + h * 0.62, 3.5);
      });
      x += w;
    }
  }
}

function paintBrick(c) {
  const rng = seededRng(59);
  fill(c, '#d8c3a8');
  const h = P / 2;
  const w = P;
  for (let row = 0; row < PATCH * 2; row++) {
    for (let i = 0; i < PATCH; i++) {
      const x = i * w + (row % 2) * w * 0.5;
      const y = row * h;
      const tone = ['#b95442', '#ad4a3b', '#c25f48', '#b04f40'][(rng() * 4) | 0];
      wrapped(SIZE, SIZE, x + w / 2, y + h / 2, w / 2 + 4, (cx, cy) => {
        const bx = cx - w / 2;
        const by = cy - h / 2;
        c.fillStyle = '#83342b';
        rounded(c, bx + 4, by + 5, w - 7, h - 8, 11);
        c.fill();
        c.fillStyle = tone;
        rounded(c, bx + 4, by + 4, w - 9, h - 11, 10);
        c.fill();
        c.fillStyle = 'rgba(255,186,150,0.45)';
        rounded(c, bx + 10, by + 8, w * 0.55, 6, 3);
        c.fill();
      });
    }
  }
}

function facets(c, rng, step, r, fills) {
  scatter(rng, step, (x, y) => {
    const rx = r * (0.75 + rng() * 0.5);
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng() * 0.5;
      pts.push([Math.cos(a) * rx, Math.sin(a) * rx * 0.75]);
    }
    const tone = fills[(rng() * fills.length) | 0];
    wrapped(SIZE, SIZE, x, y, rx * 1.3, (px, py) => {
      c.fillStyle = tone;
      c.beginPath();
      for (let i = 0; i < pts.length; i++) c.lineTo(px + pts[i][0], py + pts[i][1]);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(160,165,200,0.22)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(px + pts[3][0], py + pts[3][1]);
      c.lineTo(px + pts[4][0], py + pts[4][1]);
      c.lineTo(px + pts[5][0], py + pts[5][1]);
      c.stroke();
    });
  });
}

function paintBedrock(c) {
  const rng = seededRng(61);
  fill(c, '#1d1d27');
  facets(c, rng, 102, 62, ['#2a2a36', '#323240', '#232330', '#3a3a4a']);
}

/**
 * Chunky nuggets set into the stone patch. They stay inside their own tile so
 * an ore tile next to plain stone never shows a nugget sliced in half.
 */
export function paintOre(c, seed, tones) {
  paintStone(c);
  const rng = seededRng(seed);
  const layouts = [
    [[0.3, 0.3], [0.7, 0.55], [0.34, 0.74]],
    [[0.68, 0.28], [0.3, 0.52], [0.66, 0.76]],
    [[0.46, 0.34], [0.72, 0.72], [0.24, 0.72]],
    [[0.28, 0.26], [0.62, 0.46], [0.74, 0.8]],
  ];
  for (let j = 0; j < PATCH; j++) {
    for (let i = 0; i < PATCH; i++) {
      const spots = layouts[(rng() * layouts.length) | 0];
      for (let k = 0; k < spots.length; k++) {
        const x = (i + spots[k][0] + (rng() - 0.5) * 0.08) * P;
        const y = (j + spots[k][1] + (rng() - 0.5) * 0.08) * P;
        const r = P * (k === 2 ? 0.14 : 0.19) * (0.92 + rng() * 0.16);
        nugget(c, rng, x, y, r, tones);
      }
    }
  }
}

function nugget(c, rng, x, y, r, t) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI * 0.85 + rng() * 0.35;
    const rr = r * (0.9 + rng() * 0.22);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.9]);
  }
  const poly = (list) => {
    c.beginPath();
    for (const p of list) c.lineTo(p[0], p[1]);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.fillStyle = 'rgba(40,44,60,0.4)';
  c.save();
  c.translate(3, 5);
  poly(pts);
  c.fill();
  c.restore();
  c.fillStyle = t.base;
  c.strokeStyle = t.line;
  c.lineWidth = 5;
  poly(pts);
  c.stroke();
  c.fill();
  const mid = [x - r * 0.08, y - r * 0.08];
  c.fillStyle = t.light;
  poly([pts[0], pts[1], pts[2], mid]);
  c.fill();
  c.fillStyle = t.shade;
  poly([pts[3], pts[4], pts[5], mid]);
  c.fill();
  c.fillStyle = t.glint;
  circle(c, x - r * 0.3, y - r * 0.38, r * 0.14);
  if (t.fleck && rng() < 0.7) {
    c.fillStyle = t.fleck;
    circle(c, x + r * 0.28, y + r * 0.22, r * 0.2);
    circle(c, x + r * 0.05, y + r * 0.42, r * 0.12);
  }
}

export const ORE_TONES = {
  [BLOCK.COAL]: { base: '#2f313a', light: '#565a69', shade: '#1b1c23', line: '#121318', glint: '#c9d2ea' },
  ...Object.fromEntries(ORES.map(m => [m.ore.block, m.ore.tones])),
};

function cracks(c, rng, list) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  scatter(rng, 128, (x, y) => {
    const pts = [[0, 0]];
    let a = rng() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      a += (rng() - 0.5) * 1.5;
      const l = pts[pts.length - 1];
      pts.push([l[0] + Math.cos(a) * 30, l[1] + Math.sin(a) * 30]);
    }
    wrapped(SIZE, SIZE, x, y, 130, (px, py) => {
      for (const [lw, style] of list) {
        c.strokeStyle = style;
        c.lineWidth = lw;
        c.beginPath();
        for (const p of pts) c.lineTo(px + p[0], py + p[1]);
        c.stroke();
      }
    });
  });
}

function paintMagma(c) {
  const rng = seededRng(67);
  fill(c, '#43201b');
  facets(c, rng, 102, 58, ['#54261d', '#3a1a17', '#5e2c20']);
  cracks(c, seededRng(68), [[14, 'rgba(190,60,20,0.55)'], [7, '#ff7a1a'], [2.5, '#ffd166']]);
}

/** Transparent overlay pulsed over magma so the cracks breathe. */
function paintMagmaGlow(c) {
  cracks(c, seededRng(68), [[22, 'rgba(255,120,20,0.25)'], [8, 'rgba(255,190,70,0.8)'], [3, '#fff0b0']]);
}

function paintLava(c) {
  const rng = seededRng(71);
  fill(c, '#e8480f');
  blotches(c, rng, 128, 70, ['rgba(255,122,20,0.85)', 'rgba(190,36,8,0.6)']);
  blotches(c, rng, 170, 36, ['rgba(255,166,34,0.8)']);
}

function paintLavaGlow(c) {
  const rng = seededRng(73);
  scatter(rng, 128, (x, y) => {
    const r = 14 + rng() * 24;
    wrapped(SIZE, SIZE, x, y, r * 1.5, (px, py) => {
      c.fillStyle = 'rgba(255,170,40,0.55)';
      c.beginPath();
      c.ellipse(px, py, r * 1.4, r * 0.9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffd94a';
      c.beginPath();
      c.ellipse(px - 3, py - 3, r * 0.72, r * 0.45, 0, 0, Math.PI * 2);
      c.fill();
    });
  });
}

/** Soft bands of pressed sand. */
function paintSandstone(c) {
  const rng = seededRng(71);
  fill(c, '#d3b56c');
  for (let i = 0; i < PATCH * 4; i++) {
    c.fillStyle = i % 2 ? 'rgba(160,120,62,0.28)' : 'rgba(244,222,160,0.35)';
    c.fillRect(0, i * (P / 4) + rng() * 6, SIZE, 7 + rng() * 14);
  }
  for (let i = 0; i < 500; i++) {
    c.fillStyle = rng() < 0.5 ? 'rgba(120,90,48,0.3)' : 'rgba(255,240,196,0.4)';
    c.fillRect(rng() * SIZE, rng() * SIZE, 4, 4);
  }
}

/**
 * A smooth stone: one polished face to a tile (`courses` of them for brick), a
 * fine light bevel round each and a soft sheen across it.
 */
function paintPolished(c, seed, { base, fleck, courses = 1 }) {
  const rng = seededRng(seed);
  fill(c, base);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = rng() < 0.5 ? fleck : 'rgba(255,255,255,0.14)';
    c.fillRect(rng() * SIZE, rng() * SIZE, 3, 3);
  }
  const h = P / courses;
  for (let ty = 0; ty < PATCH * courses; ty++) {
    for (let tx = 0; tx < PATCH; tx++) {
      const x = tx * P;
      const y = ty * h;
      // Two slanting bands of light.
      c.save();
      c.beginPath();
      c.rect(x, y, P, h);
      c.clip();
      for (const [from, wide, alpha] of [[0.18, 0.2, 0.2], [0.46, 0.07, 0.14]]) {
        c.fillStyle = `rgba(255,255,255,${alpha})`;
        c.beginPath();
        c.moveTo(x + P * from, y);
        c.lineTo(x + P * (from + wide), y);
        c.lineTo(x + P * (from + wide) - h * 0.6, y + h);
        c.lineTo(x + P * from - h * 0.6, y + h);
        c.fill();
      }
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.62)';
      c.fillRect(x + 3, y + 3, P - 6, 7);
      c.fillRect(x + 3, y + 3, 7, h - 6);
      c.fillStyle = 'rgba(30,18,30,0.3)';
      c.fillRect(x + 3, y + h - 10, P - 6, 7);
      c.fillRect(x + P - 10, y + 3, 7, h - 6);
      c.strokeStyle = 'rgba(30,18,30,0.5)';
      c.lineWidth = 3;
      c.strokeRect(x + 1.5, y + 1.5, P - 3, h - 3);
    }
  }
}

const POLISH = {
  polished_stone: { base: '#939aa8', fleck: 'rgba(60,66,84,0.22)' },
  polished_brick: { base: '#bc4f40', fleck: 'rgba(100,30,24,0.22)', courses: 2 },
  polished_sandstone: { base: '#e3c578', fleck: 'rgba(150,110,56,0.22)' },
};

const PAINTERS = {
  ...Object.fromEntries(POLISHED.map((m, i) => [m.block, (c) => paintPolished(c, 131 + i, POLISH[m.key])])),
  [BLOCK.SANDSTONE]: paintSandstone,
  [BLOCK.DIRT]: paintDirt,
  [BLOCK.STONE]: paintStone,
  [BLOCK.SAND]: paintSand,
  [BLOCK.SNOW]: paintSnow,
  [BLOCK.CLAY]: paintClay,
  ...Object.fromEntries(WOODS.flatMap(w => [
    [LOG_OF[w], (c) => paintWood(c, ART[w].bark)],
    [inWood(BLOCK.PLANKS, w), (c) => paintPlanks(c, ART[w].planks)],
  ])),
  [BLOCK.BRICK]: paintBrick,
  [BLOCK.BEDROCK]: paintBedrock,
  [BLOCK.COAL]: (c) => paintOre(c, 101, ORE_TONES[BLOCK.COAL]),
  ...Object.fromEntries(ORES.map(m => [m.ore.block, (c) => paintOre(c, m.ore.seed || 95 + m.ore.block, ORE_TONES[m.ore.block])])),
  [BLOCK.MAGMA]: paintMagma,
  [BLOCK.LAVA]: paintLava,
  magmaGlow: paintMagmaGlow,
  lavaGlow: paintLavaGlow,
};

const patches = new Map();
/** When each patch was last asked for, so unused ones can give memory back. */
const patchUsed = new Map();
const PATCH_IDLE_MS = 30000;
let patchSweep = 0;

/** The full material patch (grass shares dirt's body), or null if unpaintable. */
export function getPatch(id) {
  if (id === BLOCK.GRASS || id === BLOCK.MOSS) id = BLOCK.DIRT;
  patchUsed.set(id, patchSweep);
  if (patches.has(id)) return patches.get(id);
  let out = null;
  const paint = PAINTERS[id];
  if (paint) {
    try {
      const c = makeCanvas(SIZE, SIZE);
      paint(c.getContext('2d'));
      out = c;
    } catch (err) {
      console.warn('[blockbound] paint', id, err);
    }
  }
  patches.set(id, out);
  return out;
}

const mips = new WeakMap();

/**
 * Drop the material patches nothing has drawn from for a while. Each is a
 * megabyte, and every one is painted at start-up just to make the item icons.
 * They repaint exactly the same from their seeds when next wanted.
 */
export function releaseIdlePatches(now) {
  if (now - patchSweep < 1000) return;
  patchSweep = now;
  for (const [map, prefix] of [[patches, ''], [wallPatches, 'wall']]) {
    for (const [id, canvas] of map) {
      if (!canvas || now - patchUsed.get(prefix ? prefix + id : id) < PATCH_IDLE_MS) continue;
      for (const level of mips.get(canvas) || [canvas]) level.width = 0;
      mips.delete(canvas);
      map.delete(id);
    }
  }
  for (const [key, canvas] of leafCache) {
    if (now - leafUsed.get(key) < LEAF_IDLE_MS) continue;
    for (const level of mips.get(canvas) || [canvas]) level.width = 0;
    mips.delete(canvas);
    leafCache.delete(key);
    leafUsed.delete(key);
  }
}

/**
 * Pre-halved copy closest to (not below) the on-screen size, so zoomed-out
 * ground does not shimmer. `base` is the source pixels per tile.
 */
export function mipFor(canvas, tilePx) {
  let levels = mips.get(canvas);
  if (!levels) {
    levels = [canvas];
    mips.set(canvas, levels);
  }
  let i = 0;
  let size = P;
  while (size / 2 >= tilePx && i < 3) {
    size /= 2;
    i++;
    if (!levels[i]) {
      const prev = levels[i - 1];
      const c = makeCanvas(prev.width / 2, prev.height / 2);
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = true;
      x.drawImage(prev, 0, 0, c.width, c.height);
      levels[i] = c;
    }
  }
  return { img: levels[i], size };
}

/** Cave backdrop version of a material: dimmer and greyer than the real thing. */
const wallPatches = new Map();
export function getWallPatch(id) {
  patchUsed.set('wall' + id, patchSweep);
  if (wallPatches.has(id)) return wallPatches.get(id);
  const src = getPatch(id);
  let out = null;
  if (src) {
    out = makeCanvas(SIZE, SIZE);
    const c = out.getContext('2d');
    c.drawImage(src, 0, 0);
    c.fillStyle = 'rgba(96,88,100,0.3)';
    c.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = 'rgba(22,16,36,0.3)';
    c.fillRect(0, 0, SIZE, SIZE);
  }
  wallPatches.set(id, out);
  return out;
}

// ─── Edges and blending ─────────────────────────────────────────────────────

const EDGE_STYLES = {
  [BLOCK.GRASS]: { line: '#4a2c16', rim: null, radius: 0.22 },
  [BLOCK.MOSS]: { line: '#4a2c16', rim: null, radius: 0.22 },
  [BLOCK.DIRT]: { line: '#4a2c16', rim: 'rgba(222,170,112,0.75)', radius: 0.22 },
  [BLOCK.STONE]: { line: '#454d60', rim: 'rgba(206,214,228,0.8)', radius: 0.2 },
  [BLOCK.SAND]: { line: '#a9813d', rim: 'rgba(255,240,188,0.95)', radius: 0.24 },
  [BLOCK.SNOW]: { line: '#8aa9cc', rim: 'rgba(255,255,255,1)', radius: 0.26 },
  [BLOCK.CLAY]: { line: '#633f37', rim: 'rgba(214,170,154,0.8)', radius: 0.22 },
  ...Object.fromEntries(WOODS.map(w => [inWood(BLOCK.PLANKS, w), { ...ART[w].edge, radius: 0.08 }])),
  [BLOCK.BRICK]: { line: '#6a2a22', rim: 'rgba(240,160,130,0.7)', radius: 0.08 },
  [BLOCK.POLISHED_STONE]: { line: '#454d60', rim: 'rgba(232,238,250,0.85)', radius: 0.08 },
  [BLOCK.POLISHED_BRICK]: { line: '#6a2a22', rim: 'rgba(250,190,170,0.8)', radius: 0.08 },
  [BLOCK.POLISHED_SANDSTONE]: { line: '#94743a', rim: 'rgba(255,246,210,0.9)', radius: 0.08 },
  [BLOCK.MAGMA]: { line: '#1e0c0a', rim: null, radius: 0.18 },
  [BLOCK.BEDROCK]: { line: '#0b0b12', rim: null, radius: 0.12 },
};

export function edgeStyle(id) {
  if (ORE_TONES[id]) return EDGE_STYLES[BLOCK.STONE];
  return EDGE_STYLES[id] || EDGE_STYLES[BLOCK.DIRT];
}

/** Which material bleeds into which where two natural ones meet. 0 = never. */
export function blendRank(id) {
  if (id === BLOCK.STONE || ORE_TONES[id]) return 1;
  if (id === BLOCK.CLAY) return 4;
  // Magma and bedrock stay crisp: a child has to be able to pick them out.
  if (id === BLOCK.DIRT || id === BLOCK.GRASS || id === BLOCK.MOSS) return 5;
  if (id === BLOCK.SAND) return 6;
  if (id === BLOCK.SNOW) return 7;
  return 0;
}

function tilePath(c, s, mask, r) {
  const tl = (mask & N) && (mask & WEST) ? r : 0;
  const tr = (mask & N) && (mask & E) ? r : 0;
  const br = (mask & S) && (mask & E) ? r : 0;
  const bl = (mask & S) && (mask & WEST) ? r : 0;
  c.beginPath();
  c.moveTo(tl, 0);
  c.lineTo(s - tr, 0);
  if (tr) c.quadraticCurveTo(s, 0, s, tr);
  c.lineTo(s, s - br);
  if (br) c.quadraticCurveTo(s, s, s - br, s);
  c.lineTo(bl, s);
  if (bl) c.quadraticCurveTo(0, s, 0, s - bl);
  c.lineTo(0, tl);
  if (tl) c.quadraticCurveTo(0, 0, tl, 0);
  c.closePath();
}

/** Stroke only the sides that meet air, including their rounded corners. */
function exposedOutline(c, s, mask, r) {
  const has = (a, b) => (mask & a) && (mask & b);
  c.beginPath();
  if (mask & N) {
    c.moveTo(has(N, WEST) ? r : 0, 0);
    c.lineTo(has(N, E) ? s - r : s, 0);
  }
  if (mask & E) {
    c.moveTo(s, has(N, E) ? r : 0);
    c.lineTo(s, has(S, E) ? s - r : s);
  }
  if (mask & S) {
    c.moveTo(has(S, E) ? s - r : s, s);
    c.lineTo(has(S, WEST) ? r : 0, s);
  }
  if (mask & WEST) {
    c.moveTo(0, has(S, WEST) ? s - r : s);
    c.lineTo(0, has(N, WEST) ? r : 0);
  }
  if (has(N, E)) { c.moveTo(s - r, 0); c.quadraticCurveTo(s, 0, s, r); }
  if (has(S, E)) { c.moveTo(s, s - r); c.quadraticCurveTo(s, s, s - r, s); }
  if (has(S, WEST)) { c.moveTo(r, s); c.quadraticCurveTo(0, s, 0, s - r); }
  if (has(N, WEST)) { c.moveTo(0, r); c.quadraticCurveTo(0, 0, r, 0); }
  c.stroke();
}

function sideGradient(c, s, side, depth, color) {
  let g;
  let rect;
  if (side === N) { g = c.createLinearGradient(0, 0, 0, depth); rect = [0, 0, s, depth]; }
  else if (side === S) { g = c.createLinearGradient(0, s, 0, s - depth); rect = [0, s - depth, s, depth]; }
  else if (side === WEST) { g = c.createLinearGradient(0, 0, depth, 0); rect = [0, 0, depth, s]; }
  else { g = c.createLinearGradient(s, 0, s - depth, 0); rect = [s - depth, 0, depth, s]; }
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  c.fillStyle = g;
  c.fillRect(rect[0], rect[1], rect[2], rect[3]);
}

let _blend = null;

/** Feather the neighbouring material a little way into this tile. */
function drawBlend(c, otherId, side, u, v) {
  const patch = getPatch(otherId);
  if (!patch) return;
  if (!_blend) _blend = makeCanvas(P, P);
  const b = _blend.getContext('2d');
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, P, P);
  const rng = seededRng(side * 97 + u * 13 + v * 7 + 5);
  const d = [];
  for (let i = 0; i <= 4; i++) d.push(i === 0 || i === 4 ? 0.1 : 0.05 + rng() * 0.11);
  // A solid wavy lip with one half-tone band: painted, where more bands blur.
  for (const [k, a] of [[1.3, 0.4], [0.95, 1]]) {
    b.fillStyle = `rgba(0,0,0,${a})`;
    b.save();
    b.translate(P / 2, P / 2);
    b.rotate(side === N ? 0 : side === E ? Math.PI / 2 : side === S ? Math.PI : -Math.PI / 2);
    b.translate(-P / 2, -P / 2);
    b.beginPath();
    b.moveTo(0, 0);
    b.lineTo(P, 0);
    b.lineTo(P, d[4] * P * k);
    for (let i = 3; i >= 0; i--) {
      const x = (i / 4) * P;
      b.quadraticCurveTo(x + P / 8, (d[i] + d[i + 1]) * P * k * (i % 2 ? 0.75 : 0.3), x, d[i] * P * k);
    }
    b.closePath();
    b.fill();
    b.restore();
  }
  b.globalCompositeOperation = 'source-in';
  b.drawImage(patch, u * P, v * P, P, P, 0, 0, P, P);
  c.drawImage(_blend, 0, 0);
}

const composed = new Map();
/** More than any one view uses; 64 KB each. */
const MAX_EDGE_PIECES = 256;
let made = 0;
/** How many edge pictures have been painted, to tell a cheap call from a dear one. */
export const edgeTilesMade = () => made;

/**
 * One tile with rounded exposed corners, lit rim, contour and blends, cached.
 * @param {number[]} blends neighbour id per side [N,E,S,W], 0 for none
 */
export function getEdgeTile(id, u, v, mask, blends) {
  const key = id + ':' + u + v + ':' + mask + ':' + blends.join(',');
  let c = composed.get(key);
  if (c) {
    composed.delete(key); // re-insert: the map's order is the age
    composed.set(key, c);
    return c;
  }
  const patch = getPatch(id);
  if (!patch) return null;
  // The oldest picture's canvas is painted over: a new one costs far more.
  if (composed.size >= MAX_EDGE_PIECES) {
    const oldest = composed.keys().next().value;
    c = composed.get(oldest);
    composed.delete(oldest);
  } else c = makeCanvas(P, P);
  made++;
  const x = c.getContext('2d');
  x.clearRect(0, 0, P, P);
  const st = edgeStyle(id);
  const r = P * st.radius;
  x.save();
  tilePath(x, P, mask, r);
  x.clip();
  x.drawImage(patch, u * P, v * P, P, P, 0, 0, P, P);
  const sides = [N, E, S, WEST];
  for (let i = 0; i < 4; i++) {
    if (blends[i]) drawBlend(x, blends[i], sides[i], u, v);
  }
  if (mask) {
    if (mask & S) sideGradient(x, P, S, P * 0.3, 'rgba(28,14,44,0.42)');
    if (mask & E) sideGradient(x, P, E, P * 0.2, 'rgba(28,14,44,0.28)');
    if (mask & WEST) sideGradient(x, P, WEST, P * 0.14, 'rgba(255,244,214,0.22)');
    if ((mask & N) && st.rim) {
      x.fillStyle = st.rim;
      x.fillRect(0, 0, P, P * 0.085);
      sideGradient(x, P, N, P * 0.24, 'rgba(255,244,214,0.3)');
    }
    x.strokeStyle = st.line;
    x.lineWidth = P * 0.085;
    x.lineCap = 'round';
    exposedOutline(x, P, mask, r);
  }
  x.restore();
  composed.set(key, c);
  return c;
}

// ─── Grass fringe and snow cap ──────────────────────────────────────────────

/** Fringe pieces overhang the tile by this much on the left, right and top. */
export const FRINGE_PAD = 0.12;
export const FRINGE_H = 0.62;

const fringes = new Map();

/** Scalloped cap edge: tongues of varying length hanging from the top line. */
function hang(c, x0, x1, top, depths) {
  const n = depths.length;
  const w = (x1 - x0) / n;
  c.beginPath();
  c.moveTo(x0, top);
  c.lineTo(x1, top);
  c.lineTo(x1, P * 0.13);
  for (let i = n - 1; i >= 0; i--) {
    const a = x0 + i * w;
    c.bezierCurveTo(a + w * 0.95, depths[i] * P, a + w * 0.05, depths[i] * P, a, P * 0.13);
  }
  c.closePath();
}

/**
 * @param {number} id GRASS or SNOW
 * @param {number} variant 0…3
 * @param {number} ends bit 1 = open left end, bit 2 = open right end
 */
export function getFringe(id, variant, ends) {
  const key = id + ':' + variant + ':' + ends;
  let cv = fringes.get(key);
  if (cv) return cv;
  const pad = P * FRINGE_PAD;
  cv = makeCanvas(P + pad * 2, P * (FRINGE_H + FRINGE_PAD));
  const c = cv.getContext('2d');
  c.translate(pad, pad);
  const rng = seededRng(id * 31 + variant * 977);
  const x0 = ends & 1 ? -P * 0.07 : -1;
  const x1 = ends & 2 ? P * 1.07 : P + 1;
  const snow = id === BLOCK.SNOW;
  if (id === BLOCK.MOSS) {
    mossFringe(c, rng, x0, x1);
    fringes.set(key, cv);
    return cv;
  }
  const back = [];
  const front = [];
  for (let i = 0; i < 4; i++) back.push(snow ? 0.2 + rng() * 0.2 : 0.3 + rng() * 0.3);
  for (let i = 0; i < 5; i++) front.push(snow ? 0.14 + rng() * 0.14 : 0.18 + rng() * 0.24);

  // Open ends curl down the side of the block.
  const cap = (top, color, len) => {
    c.fillStyle = color;
    for (const [bit, x] of [[1, x0], [2, x1]]) {
      if (!(ends & bit)) continue;
      c.beginPath();
      c.ellipse(x + (bit === 1 ? P * 0.085 : -P * 0.085), top + P * len, P * 0.085, P * len, 0, 0, Math.PI * 2);
      c.fill();
    }
  };

  c.fillStyle = snow ? '#bfd6ea' : '#3f8430';
  hang(c, x0, x1, -P * 0.02, back);
  c.fill();
  cap(0, snow ? '#bfd6ea' : '#3f8430', 0.22);
  c.fillStyle = snow ? '#e8f3fc' : '#5aa838';
  hang(c, x0 + P * 0.01, x1 - P * 0.01, -P * 0.05, front);
  c.fill();
  cap(-P * 0.03, snow ? '#e8f3fc' : '#5aa838', 0.17);

  // Lit top: rounded humps (snow) or blades (grass), periodic across tiles.
  if (snow) {
    c.fillStyle = '#ffffff';
    for (let i = 0; i <= 3; i++) {
      const x = (i / 3) * P;
      const clampX = Math.max(x0 + P * 0.14, Math.min(x1 - P * 0.14, x));
      c.beginPath();
      c.ellipse(clampX, P * 0.035, P * (0.18 + (i % 3 ? 0.03 : 0)), P * 0.11, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillRect(x0 + P * 0.1, 0, x1 - x0 - P * 0.2, P * 0.09);
  } else {
    c.fillStyle = '#7ccb4a';
    rounded(c, x0, -P * 0.055, x1 - x0, P * 0.13, P * 0.05);
    c.fill();
    const blade = (x, h, lean, col) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - P * 0.04, 0);
      c.quadraticCurveTo(x - P * 0.01 + lean * 0.4, -h * 0.7, x + lean, -h);
      c.quadraticCurveTo(x + P * 0.02 + lean * 0.4, -h * 0.5, x + P * 0.04, 0);
      c.fill();
    };
    for (let i = 0; i < 9; i++) {
      const x = P * (0.05 + i * 0.11 + rng() * 0.03);
      blade(x, P * (0.07 + rng() * 0.05), P * (rng() - 0.5) * 0.09, i % 3 === 1 ? '#5aa838' : '#7ccb4a');
    }
    c.strokeStyle = '#a4e06a';
    c.lineWidth = P * 0.028;
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const x = P * (0.12 + i * 0.3 + rng() * 0.1);
      c.beginPath();
      c.moveTo(x, P * 0.012);
      c.lineTo(x + P * 0.1, P * 0.012);
      c.stroke();
    }
    if (variant === 2) {
      // The odd daisy keeps a long walk from feeling uniform.
      c.fillStyle = '#ffffff';
      for (let k = 0; k < 5; k++) {
        circle(c, P * 0.62 + Math.cos(k * 1.257) * P * 0.034, -P * 0.06 + Math.sin(k * 1.257) * P * 0.034, P * 0.028);
      }
      c.fillStyle = '#ffd34a';
      circle(c, P * 0.62, -P * 0.06, P * 0.025);
    }
  }
  fringes.set(key, cv);
  return cv;
}

/** A deep soft cushion hanging over the edge, lit in round tufts. */
function mossFringe(c, rng, x0, x1) {
  for (const [color, top, low, high] of [['#24542c', -0.01, 0.32, 0.42], ['#3f7a34', -0.04, 0.2, 0.3]]) {
    c.fillStyle = color;
    c.fillRect(x0, P * top, x1 - x0, P * (low - 0.04));
    for (let i = 0; i < 6; i++) circle(c, x0 + (x1 - x0) * (i + 0.5) / 6, P * (low - 0.06 + rng() * (high - low)), P * 0.09);
  }
  for (let i = 0; i < 7; i++) {
    const x = P * (0.07 + i * 0.143);
    c.fillStyle = i % 2 ? '#5c9a3a' : '#8ab84a';
    circle(c, x, -P * (0.01 + rng() * 0.035), P * (0.075 + rng() * 0.02));
    c.fillStyle = '#a8d476';
    circle(c, x - P * 0.02, -P * (0.045 + rng() * 0.02), P * 0.022);
  }
}

// ─── Leaves ─────────────────────────────────────────────────────────────────

/** Leaf pieces overhang their tile by this fraction on every side. */
export const LEAF_PAD = 0.32;
const leafCache = new Map();
/** When each piece was last asked for. Trees left behind give their memory back. */
const leafUsed = new Map();
const LEAF_IDLE_MS = 8000;
export const leafPiecesKept = () => leafCache.size;

/** Backing, clump, its sunny side, two loose-leaf greens and the dark underside. */
const LEAF_COLORS = {
  [BLOCK.LEAVES]: ['#2f7433', '#479a3a', 'rgba(108,192,74,0.75)', '#8bd65c', '#6cc04a', '#3b8a36'],
  [BLOCK.PINE_LEAVES]: ['#4c6a22', '#66882c', 'rgba(142,176,62,0.75)', '#b4d060', '#8cae40', '#567626'],
  [BLOCK.SPRUCE_LEAVES]: ['#15403e', '#1f5652', 'rgba(48,112,104,0.75)', '#438c80', '#2e7068', '#184846'],
  [BLOCK.SNOWY_SPRUCE_LEAVES]: ['#1c4c4a', '#3a7270', 'rgba(232,244,248,0.92)', '#ffffff', '#d4eaf0', '#2a5c5a'],
  [BLOCK.PALM_LEAVES]: ['#3f8a30', '#52a238', 'rgba(128,198,66,0.75)', '#a6da5a', '#7cc243', '#47942f'],
  [BLOCK.BIRCH_LEAVES]: ['#628c2e', '#86b23a', 'rgba(182,214,78,0.75)', '#d0e86a', '#a8cc4a', '#749c34'],
  [BLOCK.AUTUMN_LEAVES]: ['#9c4a22', '#c4662a', 'rgba(232,146,50,0.75)', '#f4bc48', '#e08a30', '#ac5024'],
  [BLOCK.BLOSSOM_LEAVES]: ['#c8668c', '#e890b0', 'rgba(250,188,212,0.8)', '#ffe0ec', '#f8b4cc', '#d8769c'],
  [BLOCK.MAPLE_LEAVES]: ['#83221f', '#ac302a', 'rgba(218,70,50,0.75)', '#ee7450', '#d44434', '#8c2624'],
};
/** Long narrow leaves for pine and palm, round ones for the rest. */
const LEAF_SHAPE = {
  [BLOCK.PINE_LEAVES]: [1.5, 0.3], [BLOCK.SPRUCE_LEAVES]: [1.15, 0.45], [BLOCK.SNOWY_SPRUCE_LEAVES]: [1.15, 0.45],
  [BLOCK.PALM_LEAVES]: [1.9, 0.42],
};

/** Where the lumps of a clump sit, a different arrangement for each variant. */
const LEAF_SPOTS = [
  [[0.3, 0.3, 0.33], [0.82, 0.62, 0.27], [0.34, 0.82, 0.24]],
  [[0.7, 0.26, 0.31], [0.22, 0.6, 0.29], [0.68, 0.8, 0.22]],
  [[0.48, 0.44, 0.36], [0.14, 0.16, 0.2], [0.84, 0.84, 0.21]],
  [[0.26, 0.66, 0.29], [0.72, 0.46, 0.31], [0.44, 0.14, 0.22]],
  [[0.6, 0.62, 0.3], [0.2, 0.3, 0.25], [0.86, 0.2, 0.2]],
  [[0.36, 0.5, 0.27], [0.78, 0.82, 0.25], [0.66, 0.16, 0.26]],
];

/** The colors of a kind of leaves: backing, clump, sunny side, two greens, underside. */
export const leafColors = (id) => LEAF_COLORS[id] || LEAF_COLORS[BLOCK.LEAVES];

/**
 * @param {0|1} layer 0 dark backing silhouette, 1 lit clumps
 * @param {number} mask exposed sides
 * @param {number} [id] which kind of leaves
 */
export function getLeafPiece(layer, mask, variant, id = BLOCK.LEAVES) {
  const key = layer + ':' + mask + ':' + variant + ':' + id;
  const [back, body, sunny, pale, mid, deep] = LEAF_COLORS[id];
  const [long, wide] = LEAF_SHAPE[id] || [1, 0.95];
  leafUsed.set(key, patchSweep);
  let cv = leafCache.get(key);
  if (cv) return cv;
  const pad = P * LEAF_PAD;
  cv = makeCanvas(P + pad * 2, P + pad * 2);
  const c = cv.getContext('2d');
  c.translate(pad, pad);
  const rng = seededRng(variant * 7919 + 3);

  if (layer === 0) {
    c.fillStyle = back;
    const l = mask & WEST ? P * 0.14 : -2;
    const r = mask & E ? P * 0.86 : P + 2;
    const t = mask & N ? P * 0.14 : -2;
    const b = mask & S ? P * 0.82 : P + 2;
    // Corners with sky on both sides turn a wide curve, so a crown built from
    // squares still reads as one round puff.
    const R = (a, z) => ((mask & a) && (mask & z) ? P * 0.46 : (mask & a) || (mask & z) ? P * 0.1 : 0);
    const [nw, ne, se, sw] = [R(N, WEST), R(N, E), R(S, E), R(S, WEST)];
    c.beginPath();
    c.moveTo(l + nw, t);
    c.arcTo(r, t, r, b, Math.min(ne, (r - l) / 2));
    c.arcTo(r, b, l, b, Math.min(se, (r - l) / 2));
    c.arcTo(l, b, l, t, Math.min(sw, (r - l) / 2));
    c.arcTo(l, t, r, t, Math.min(nw, (r - l) / 2));
    c.closePath();
    c.fill();
    const outside = (x, y) => (mask & N && mask & WEST && x + y < 0.42)
      || (mask & N && mask & E && 1 - x + y < 0.42)
      || (mask & S && mask & WEST && x + 1 - y < 0.42)
      || (mask & S && mask & E && 2 - x - y < 0.42);
    const bumps = (bit, fn) => {
      if (!(mask & bit)) return;
      for (let i = 0; i < 3; i++) {
        const [x, y] = fn((i + 0.5) / 3 + (rng() - 0.5) * 0.12);
        const r = 0.13 + rng() * 0.14;
        if (!outside(x, y)) circle(c, x * P, y * P, P * r);
      }
    };
    bumps(N, (k) => [k, 0.14]);
    bumps(S, (k) => [k, 0.82]);
    bumps(WEST, (k) => [0.13, k]);
    bumps(E, (k) => [0.87, k]);
  } else {
    // One almond leaf pointing along `a`.
    const leaf = (x, y, len, a, color) => {
      const dx = Math.cos(a) * len * long;
      const dy = Math.sin(a) * len * long;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x - dx, y - dy);
      c.quadraticCurveTo(x + dy * wide, y - dx * wide, x + dx, y + dy);
      c.quadraticCurveTo(x - dy * wide, y + dx * wide, x - dx, y - dy);
      c.fill();
    };
    const keepX = (x) => Math.max(mask & WEST ? 0.2 : -0.05, Math.min(mask & E ? 0.8 : 1.05, x));
    const keepY = (y) => Math.max(mask & N ? 0.2 : -0.05, Math.min(mask & S ? 0.76 : 1.05, y));
    // Soft lumps give the crown volume; loose leaves over them break the outline.
    const spots = LEAF_SPOTS[variant % LEAF_SPOTS.length];
    for (const [sx, sy, sr] of spots) {
      let x = keepX(sx + (rng() - 0.5) * 0.4) * P;
      let y = keepY(sy + (rng() - 0.5) * 0.3) * P;
      const corner = ((mask & N && y < P / 2) || (mask & S && y > P / 2))
        && ((mask & WEST && x < P / 2) || (mask & E && x > P / 2));
      if (corner) { x += (P / 2 - x) * 0.45; y += (P / 2 - y) * 0.45; }
      const r = sr * P * (0.8 + rng() * 0.35);
      c.fillStyle = body;
      circle(c, x, y, r);
      c.fillStyle = sunny;
      circle(c, x - r * 0.18, y - r * 0.24, r * 0.66);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 1.15 + (i / 6) * Math.PI * 1.3 + (rng() - 0.5) * 0.4;
        leaf(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82, P * 0.085, a + 0.5,
          i % 3 === 0 ? pale : mid);
      }
      for (let i = 0; i < 4; i++) {
        const a = 0.2 + (i / 3) * 1.9;
        leaf(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, P * 0.08, a - 0.4,
          i % 2 ? body : deep);
      }
    }
    for (let i = 0; i < 6; i++) {
      leaf(keepX(rng()) * P, keepY(rng()) * P, P * (0.06 + rng() * 0.03), rng() * Math.PI,
        i % 2 ? pale : deep);
    }
  }
  leafCache.set(key, cv);
  return cv;
}

const knots = [];

/** A loose puff that fills the step between two leaf tiles set diagonally. */
export function getLeafKnot(layer, id = BLOCK.LEAVES) {
  const slot = id + ':' + layer;
  if (knots[slot]) return knots[slot];
  const cv = makeCanvas(P, P);
  const c = cv.getContext('2d');
  if (layer === 0) {
    c.fillStyle = LEAF_COLORS[id][0];
    for (const [x, y, r] of [[0.5, 0.5, 0.36], [0.3, 0.42, 0.22], [0.7, 0.44, 0.22], [0.5, 0.26, 0.2]]) circle(c, x * P, y * P, r * P);
  } else {
    c.fillStyle = LEAF_COLORS[id][1];
    circle(c, P * 0.5, P * 0.5, P * 0.25);
  }
  knots[slot] = cv;
  return cv;
}

// ─── Water, glass, shadows ──────────────────────────────────────────────────

export const WATER_DEPTHS = 6;
export const DEEP_WATER = 'rgb(30,92,160)';
let _water = null;

/** One tall gradient: slicing it by depth keeps deep water seamless. */
export function getWaterStrip() {
  if (_water) return _water;
  _water = makeCanvas(4, 32 * WATER_DEPTHS);
  const c = _water.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, _water.height);
  g.addColorStop(0, 'rgba(108,198,242,0.84)');
  g.addColorStop(0.3, 'rgba(58,155,224,0.9)');
  // Solid by the bottom, so no star or moon shows through deep water.
  g.addColorStop(0.66, 'rgb(44,121,192)');
  g.addColorStop(1, DEEP_WATER);
  c.fillStyle = g;
  c.fillRect(0, 0, 4, _water.height);
  return _water;
}

const shades = new Map();

/** Soft shadow cast onto a cave wall by the solid sides in `mask`. */
const builtWalls = new Map();

/**
 * One tile of a wall the player built. Flat, dim and repeating, so it cannot be
 * read as a block you would bump into.
 */
export function getBuiltWall(kind) {
  let cv = builtWalls.get(kind);
  if (cv) return cv;
  cv = makeCanvas(64, 64);
  const c = cv.getContext('2d');
  const fill = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  // Rows of bricks or blocks, every other row half a length along.
  const courses = (rows, len, mortar, tones) => {
    const h = 64 / rows;
    fill(mortar, 0, 0, 64, 64);
    for (let r = 0; r < rows; r++) {
      for (let x = r % 2 ? -len / 2 : 0, i = 0; x < 64; x += len, i++) {
        fill(tones[(r + i + 2) % tones.length], x + 1, r * h + 1, len - 2, h - 2);
      }
    }
  };
  const boards = ART[WOODS.find(w => WALL_TYPES[kind]?.item === (w === 'oak' ? 'wall_wood' : 'wall_' + w))]?.wall;
  if (boards) {
    const [dark, lit, seam] = boards;
    for (let i = 0; i < 4; i++) {
      fill(i % 2 ? dark : lit, i * 16, 0, 16, 64);
      fill(seam, i * 16, 0, 2, 64);
      fill(seam, i * 16 + 7, 8, 3, 3);
    }
  } else if (kind === WALL.STONE) {
    courses(2, 32, '#353a46', ['#545a68', '#4d5360']);
  } else if (kind === WALL.BRICK) {
    courses(4, 32, '#3f201c', ['#74372f', '#66302a']);
  } else if (kind === WALL.SAND) {
    courses(3, 64, '#6b562e', ['#9a8049', '#8d7441', '#a2894f']);
  } else if (kind === WALL.DIRT) {
    fill('#4e3421', 0, 0, 64, 64);
    const rng = seededRng(97);
    for (let i = 0; i < 46; i++) {
      fill(i % 3 ? '#3b2718' : '#66462d', 2 + rng() * 56, 2 + rng() * 56, 3 + rng() * 4, 3 + rng() * 3);
    }
  } else if (kind >= WALL.PLASTER) {
    paintEastWall(c, kind);
  } else if (kind === WALL.GLASS) {
    fill('rgba(180,222,248,0.26)', 0, 0, 64, 64);
    c.strokeStyle = 'rgba(62,92,118,0.9)';
    c.lineWidth = 3;
    c.strokeRect(0, 0, 64, 64);
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(12, 30);
    c.lineTo(30, 12);
    c.moveTo(14, 46);
    c.lineTo(22, 38);
    c.stroke();
  }
  builtWalls.set(kind, cv);
  return cv;
}

export function getShadowPiece(mask) {
  let cv = shades.get(mask);
  if (cv) return cv;
  cv = makeCanvas(64, 64);
  const c = cv.getContext('2d');
  if (mask & N) sideGradient(c, 64, N, 30, 'rgba(10,6,22,0.55)');
  if (mask & S) sideGradient(c, 64, S, 20, 'rgba(10,6,22,0.34)');
  if (mask & WEST) sideGradient(c, 64, WEST, 26, 'rgba(10,6,22,0.45)');
  if (mask & E) sideGradient(c, 64, E, 20, 'rgba(10,6,22,0.36)');
  shades.set(mask, cv);
  return cv;
}

const feathers = new Map();

/** Alpha mask (use with destination-out) fading a wall into daylight. */
export function getFeatherPiece(mask) {
  let cv = feathers.get(mask);
  if (cv) return cv;
  cv = makeCanvas(64, 64);
  const c = cv.getContext('2d');
  for (const side of [N, E, S, WEST]) {
    if (mask & side) sideGradient(c, 64, side, 22, 'rgba(0,0,0,1)');
  }
  feathers.set(mask, cv);
  return cv;
}

// ─── Flat faces for icons, drops and furniture-like tiles ───────────────────

function faceWorkbench(c) {
  c.fillStyle = '#6d4320';
  rounded(c, 10, 30, 22, 96, 6); c.fill();
  rounded(c, 96, 30, 22, 96, 6); c.fill();
  c.fillStyle = '#bd8748';
  rounded(c, 14, 40, 100, 56, 8); c.fill();
  c.fillStyle = '#96652f';
  c.fillRect(20, 66, 88, 7);
  c.fillStyle = '#d9a865';
  rounded(c, 3, 14, 122, 32, 10); c.fill();
  c.fillStyle = '#f0c887';
  rounded(c, 10, 18, 108, 8, 4); c.fill();
  c.strokeStyle = '#3a2418';
  c.lineWidth = 4;
  rounded(c, 3, 14, 122, 32, 10); c.stroke();
  c.strokeStyle = '#4a5263';
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(38, 56); c.lineTo(38, 88); c.moveTo(28, 57); c.lineTo(50, 57); c.stroke();
  c.strokeStyle = '#c9d0dc';
  c.beginPath(); c.moveTo(72, 58); c.lineTo(98, 86); c.stroke();
}

function faceLadder(c, wood) {
  const [base, lit] = wood === 'oak' ? ['#a9713f', '#d9a865'] : [TONES[wood].base, TONES[wood].light];
  c.lineCap = 'round';
  const bar = (x0, y0, x1, y1, w) => {
    for (const [col, lw, o] of [['#3a2418', w + 7, 0], [base, w, 0], [lit, w * 0.3, -w * 0.22]]) {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(x0 + o, y0 + o);
      c.lineTo(x1 + o, y1 + o);
      c.stroke();
    }
  };
  for (const y of [16, 48, 80, 112]) bar(28, y, 100, y, 10);
  bar(27, -6, 27, 134, 14);
  bar(101, -6, 101, 134, 14);
}

/** Glass pane: frame only on sides that do not meet more glass. */
const glassCache = new Map();
export function getGlassPiece(mask) {
  let cv = glassCache.get(mask);
  if (cv) return cv;
  cv = makeCanvas(P, P);
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(190,232,255,0.3)';
  c.fillRect(0, 0, P, P);
  c.strokeStyle = '#f4fbff';
  c.lineWidth = 12;
  c.lineCap = 'butt';
  const lines = [[N, 0, 6, P, 6], [E, P - 6, 0, P - 6, P], [S, 0, P - 6, P, P - 6], [WEST, 6, 0, 6, P]];
  for (const [bit, x0, y0, x1, y1] of lines) {
    if (!(mask & bit)) continue;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  glassCache.set(mask, cv);
  return cv;
}

/** Diagonal glint, positioned per tile so a wide window is not striped evenly. */
export function drawGlint(c, x, y, w, h, phase) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineCap = 'round';
  const o = [0.55, 0.85, 1.15][mod(phase, 3)];
  for (const [d, lw] of [[0, 0.09], [0.2, 0.035]]) {
    c.lineWidth = w * lw;
    c.beginPath();
    c.moveTo(x + w * (o + d - 0.1), y + h * 0.16);
    c.lineTo(x + w * (o + d - 0.55), y + h * 0.7);
    c.stroke();
  }
  c.restore();
}

/** A single representative tile, used for icons and dropped items. */
export function paintFace(id) {
  const c = makeCanvas(P, P);
  const x = c.getContext('2d');
  if (id === BLOCK.WORKBENCH) faceWorkbench(x);
  else if (oakOf(id) === BLOCK.LADDER) faceLadder(x, woodOf(id));
  else if (id === BLOCK.GLASS) {
    x.drawImage(getGlassPiece(N | E | S | WEST), 0, 0);
    drawGlint(x, 0, 0, P, P, 0);
  } else if (isLeaves(id)) {
    const s = P / (1 + LEAF_PAD * 2);
    for (const layer of [0, 1]) x.drawImage(getLeafPiece(layer, N | E | S | WEST, 0, id), 0, 0, s * (1 + LEAF_PAD * 2), s * (1 + LEAF_PAD * 2));
  } else if (id === BLOCK.WATER) {
    x.drawImage(getWaterStrip(), 0, 0, 4, 64, 0, 16, P, P - 16);
    x.fillStyle = '#d8f4ff';
    rounded(x, 8, 20, P * 0.55, 8, 4); x.fill();
  } else if (id === BLOCK.TORCH) {
    x.fillStyle = '#3a2418'; rounded(x, 52, 54, 24, 72, 9); x.fill();
    x.fillStyle = '#a9713f'; rounded(x, 57, 58, 14, 64, 6); x.fill();
    x.fillStyle = '#ff8a1f'; x.beginPath(); x.ellipse(64, 38, 26, 34, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffe27a'; x.beginPath(); x.ellipse(64, 46, 14, 20, 0, 0, Math.PI * 2); x.fill();
  } else {
    const patch = getPatch(id);
    if (!patch) throw new Error('no painter for block ' + id);
    if (isLog(id)) x.drawImage(patch, P * 0.07, 0, P * 0.86, P, 0, 0, P, P);
    else x.drawImage(patch, 0, 0, P, P, 0, 0, P, P);
    if (id === BLOCK.GRASS || id === BLOCK.SNOW || id === BLOCK.MOSS) {
      const pad = P * FRINGE_PAD;
      x.drawImage(getFringe(id, 0, 0), -pad, -pad + P * 0.08);
    }
  }
  return c;
}

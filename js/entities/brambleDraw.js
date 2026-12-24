/**
 * Old Bramble's pictures: a heap of old logs and thorny vines with a grumpy
 * mossy face. Each part is painted once per size and then only moved: a frame
 * is those pictures turned about their joints.
 *
 * Painted in tile units, facing right, with its feet at (0, 0).
 */
import { W, H } from '../core/constants.js';
import { wrapDeltaX } from '../world/index.js';
import { makeCanvas, seededRng } from '../render/tiles.js';
import { fitText, roundRect } from '../render/index.js';
import { bossBarRect } from '../render/hudLayout.js';
import { deviceScale } from '../render/iconCache.js';
import { WAKE_SECS, BEATEN_SECS, secondHalf } from './bramble.js';

const TAU = Math.PI * 2;
const OUT = '#2a1a10';
const BARK = '#8a5a34';
const BARK_DARK = '#63401f';
const BARK_LIGHT = '#ab7745';
const VINE = '#4f7a2a';
const THORN = '#e8d7a8';
const MOSS = ['#6ea83c', '#86bd45', '#578f30'];
const LEAF = ['#3f8f36', '#55a83f', '#2f7430', '#73bd48', '#a8b83e'];

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (v) => { const u = clamp(v); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;

// ─── Painting helpers ───────────────────────────────────────────────────────

function ink(g, line) {
  if (!line) return;
  g.lineWidth = line;
  g.strokeStyle = OUT;
  g.stroke();
}

function oval(g, x, y, rx, ry, a, fill, line = 0.05) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  ink(g, line);
}

/** A tube: the outline first, then the colour, then its lit side. */
function tube(g, path, width, base, light, line = 0.05) {
  g.lineCap = g.lineJoin = 'round';
  g.beginPath(); path(g); g.strokeStyle = OUT; g.lineWidth = width + line * 2; g.stroke();
  g.beginPath(); path(g); g.strokeStyle = base; g.lineWidth = width; g.stroke();
  if (light) {
    g.save();
    g.translate(-width * 0.12, -width * 0.2);
    g.beginPath(); path(g); g.strokeStyle = light; g.lineWidth = width * 0.32; g.stroke();
    g.restore();
  }
}

function leaf(g, x, y, len, a, fill, line = 0.03) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -len * 0.45, len, 0);
  g.quadraticCurveTo(len * 0.45, len * 0.45, 0, 0);
  g.fillStyle = fill;
  g.fill();
  ink(g, line);
  g.beginPath();
  g.moveTo(len * 0.12, 0);
  g.lineTo(len * 0.72, 0);
  g.lineWidth = 0.018;
  g.strokeStyle = 'rgba(235,255,200,0.45)';
  g.stroke();
  g.restore();
}

function thorn(g, x, y, a, len = 0.13) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(-0.05, 0);
  g.quadraticCurveTo(0, -len * 0.5, 0.05, -len);
  g.quadraticCurveTo(0.03, -len * 0.4, 0.07, 0);
  g.closePath();
  g.fillStyle = THORN;
  g.fill();
  ink(g, 0.022);
  g.restore();
}

/** A thorny vine along a curve from a to b, bent through c. */
function vine(g, ax, ay, cx, cy, bx, by, width, thorns = 4) {
  const at = (t) => [
    (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx,
    (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by,
  ];
  for (let i = 0; i < thorns; i++) {
    const t = (i + 0.7) / (thorns + 0.4);
    const [x, y] = at(t);
    const [x2, y2] = at(t + 0.02);
    const side = i % 2 ? 1 : -1;
    const n = Math.atan2(y2 - y, x2 - x) + (side > 0 ? 0 : Math.PI);
    thorn(g, x - Math.sin(n) * -width * 0.35, y + Math.cos(n) * -width * 0.35, n, width * 0.9 + 0.05);
  }
  tube(g, (c) => { c.moveTo(ax, ay); c.quadraticCurveTo(cx, cy, bx, by); }, width, VINE, '#76a53d', 0.04);
}

/** An old log from a to b, with its bark and the rings at the cut end. */
function log(g, ax, ay, bx, by, r, rng, ends = 1) {
  const a = Math.atan2(by - ay, bx - ax);
  const len = Math.hypot(bx - ax, by - ay);
  g.save();
  g.translate(ax, ay);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(len, -r);
  g.quadraticCurveTo(len + r * 0.55, 0, len, r);
  g.lineTo(0, r);
  g.quadraticCurveTo(-r * 0.55, 0, 0, -r);
  g.closePath();
  g.fillStyle = BARK;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = BARK_DARK;
  g.fillRect(-r, r * 0.3, len + r * 2, r);
  g.fillStyle = BARK_LIGHT;
  g.fillRect(-r, -r, len + r * 2, r * 0.55);
  g.strokeStyle = 'rgba(40,22,8,0.55)';
  g.lineWidth = 0.028;
  for (let i = 0; i < len * 7; i++) {
    const x = rng() * len;
    const y = (rng() - 0.5) * r * 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 0.1, y + (rng() - 0.5) * 0.08, x + 0.14 + rng() * 0.14, y);
    g.stroke();
  }
  g.restore();
  ink(g, 0.055);
  for (const x of ends === 2 ? [0, len] : ends === 1 ? [len] : []) {
    oval(g, x, 0, r * 0.55, r * 0.96, 0, '#d9a66a', 0.045);
    g.strokeStyle = '#8a5a30';
    g.lineWidth = 0.022;
    for (const k of [0.62, 0.3]) {
      g.beginPath();
      g.ellipse(x, 0, r * 0.55 * k, r * 0.96 * k, 0, 0, TAU);
      g.stroke();
    }
  }
  g.restore();
}

function clump(g, x, y, r, rng, n, fills = LEAF) {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU;
    const d = Math.sqrt(rng()) * r;
    leaf(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, 0.24 + rng() * 0.14, a + (rng() - 0.5), fills[Math.floor(rng() * fills.length)]);
  }
}

// ─── The parts, painted once per size ───────────────────────────────────────

/** name: [width, height, origin x, origin y, painter] in tiles. */
const PARTS = {
  body: [3.4, 2.7, 1.7, 2.6, (g) => {
    const rng = seededRng(7);
    // The dark heart of the tangle.
    g.beginPath();
    g.moveTo(-1.15, -0.85);
    g.bezierCurveTo(-1.55, -1.7, -0.95, -2.3, -0.1, -2.3);
    g.bezierCurveTo(0.85, -2.35, 1.45, -1.8, 1.25, -1.05);
    g.bezierCurveTo(1.1, -0.45, 0.4, -0.55, 0, -0.55);
    g.bezierCurveTo(-0.5, -0.55, -1, -0.45, -1.15, -0.85);
    g.fillStyle = '#4a2e18';
    g.fill();
    ink(g, 0.07);
    log(g, -1.35, -1.05, -0.35, -2.1, 0.25, rng, 2);
    log(g, -0.75, -2.15, 0.95, -1.95, 0.24, rng, 1);
    log(g, 1.0, -2.0, 1.32, -0.95, 0.22, rng, 1);
    log(g, -1.25, -1.35, 0.1, -0.68, 0.23, rng, 1);
    log(g, 1.2, -0.95, -0.15, -0.68, 0.22, rng, 0);
    // The hollow the knot sits in.
    oval(g, 0.25, -1.2, 0.6, 0.55, 0, '#3a2312', 0.05);
    vine(g, -1.3, -1.6, -0.4, -2.5, 0.6, -2.25, 0.09, 5);
    vine(g, -1.25, -0.8, -0.55, -1.15, -0.65, -1.95, 0.08, 4);
    vine(g, 0.85, -0.65, 1.5, -1.15, 1.0, -2.0, 0.08, 4);
    for (const [x, y, rx] of [[-0.7, -2.18, 0.42], [-1.18, -1.55, 0.25], [0.95, -2.02, 0.3]]) {
      oval(g, x, y, rx, rx * 0.45, -0.25, MOSS[0]);
      oval(g, x - 0.05, y - 0.04, rx * 0.65, rx * 0.25, -0.25, MOSS[1], 0);
    }
    clump(g, -1.15, -1.85, 0.25, rng, 9);
    clump(g, -1.2, -0.85, 0.16, rng, 5);
    clump(g, 1.2, -1.75, 0.2, rng, 6);
  }],
  bellyL: [1.2, 1.3, 0.8, 0.65, (g) => {
    const rng = seededRng(21);
    vine(g, -0.6, -0.35, -0.1, -0.55, 0.22, -0.25, 0.12, 3);
    vine(g, -0.62, 0.05, -0.15, -0.3, 0.25, 0.1, 0.13, 3);
    vine(g, -0.55, 0.4, -0.05, 0, 0.2, 0.42, 0.11, 2);
    clump(g, -0.22, -0.08, 0.26, rng, 8);
  }],
  bellyR: [1.2, 1.3, 0.4, 0.65, (g) => {
    const rng = seededRng(22);
    vine(g, 0.6, -0.38, 0.1, -0.15, -0.22, -0.42, 0.12, 3);
    vine(g, 0.62, 0.02, 0.15, 0.3, -0.25, -0.02, 0.13, 3);
    vine(g, 0.55, 0.42, 0.1, 0.55, -0.22, 0.28, 0.11, 2);
    clump(g, 0.2, 0.08, 0.26, rng, 8);
  }],
  knot: [1, 1, 0.5, 0.5, (g) => {
    oval(g, 0, 0, 0.42, 0.4, 0, BARK_DARK, 0.06);
    const fill = g.createRadialGradient(-0.07, -0.08, 0.02, 0, 0, 0.32);
    fill.addColorStop(0, '#fffbe0');
    fill.addColorStop(0.4, '#ffd24a');
    fill.addColorStop(1, '#e8820c');
    oval(g, 0, 0, 0.3, 0.29, 0, fill, 0.045);
    g.strokeStyle = 'rgba(150,70,0,0.7)';
    g.lineWidth = 0.028;
    g.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = i * 0.27;
      const r = 0.035 + i * 0.0038;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
  }],
  glow: [2.4, 2.4, 1.2, 1.2, (g) => {
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1.2);
    fill.addColorStop(0, 'rgba(255,205,70,0.85)');
    fill.addColorStop(0.45, 'rgba(255,170,30,0.3)');
    fill.addColorStop(1, 'rgba(255,170,30,0)');
    g.fillStyle = fill;
    g.fillRect(-1.2, -1.2, 2.4, 2.4);
  }],
  head: [2.2, 1.9, 1.1, 1.3, (g) => {
    const rng = seededRng(33);
    // Twigs behind the crown.
    tube(g, (c) => { c.moveTo(-0.35, -0.6); c.quadraticCurveTo(-0.6, -0.95, -0.85, -0.98); c.moveTo(-0.6, -0.88); c.lineTo(-0.62, -1.08); }, 0.08, BARK_DARK, null, 0.035);
    tube(g, (c) => { c.moveTo(0.35, -0.62); c.quadraticCurveTo(0.55, -0.9, 0.6, -1.1); c.moveTo(0.52, -0.9); c.lineTo(0.82, -0.98); }, 0.08, BARK_DARK, null, 0.035);
    clump(g, -0.12, -0.68, 0.5, rng, 24);
    // The face: the end of a great old stump.
    g.beginPath();
    g.moveTo(-0.66, 0.02);
    g.bezierCurveTo(-0.78, -0.42, -0.5, -0.66, 0, -0.66);
    g.bezierCurveTo(0.55, -0.68, 0.82, -0.42, 0.74, 0.02);
    g.bezierCurveTo(0.68, 0.36, 0.35, 0.44, 0.05, 0.42);
    g.bezierCurveTo(-0.35, 0.42, -0.6, 0.32, -0.66, 0.02);
    g.fillStyle = '#b0814c';
    g.fill();
    g.save();
    g.clip();
    oval(g, 0, 0.42, 0.95, 0.34, 0, '#8a5c32', 0);
    oval(g, -0.25, -0.42, 0.45, 0.22, -0.3, '#c99a62', 0);
    g.strokeStyle = 'rgba(70,40,15,0.5)';
    g.lineWidth = 0.03;
    for (const [x, y, x2, y2] of [[-0.55, 0.05, -0.4, 0.25], [0.55, 0.1, 0.66, -0.08], [-0.05, -0.45, 0.08, -0.34]]) {
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + 0.08, (y + y2) / 2, x2, y2); g.stroke();
    }
    g.restore();
    g.beginPath();
    g.moveTo(-0.66, 0.02);
    g.bezierCurveTo(-0.78, -0.42, -0.5, -0.66, 0, -0.66);
    g.bezierCurveTo(0.55, -0.68, 0.82, -0.42, 0.74, 0.02);
    g.bezierCurveTo(0.68, 0.36, 0.35, 0.44, 0.05, 0.42);
    g.bezierCurveTo(-0.35, 0.42, -0.6, 0.32, -0.66, 0.02);
    ink(g, 0.065);
    // Deep sockets for the eyes.
    oval(g, -0.16, -0.14, 0.2, 0.17, 0.1, '#33200f', 0.035);
    oval(g, 0.38, -0.14, 0.2, 0.17, -0.1, '#33200f', 0.035);
    // A wooden nose and a crooked, splintered mouth.
    oval(g, 0.16, 0.06, 0.13, 0.11, 0, '#96673a', 0.04);
    g.beginPath();
    g.moveTo(-0.26, 0.27);
    for (const [x, y] of [[-0.1, 0.2], [0.02, 0.28], [0.14, 0.19], [0.27, 0.27], [0.4, 0.2], [0.52, 0.28]]) g.lineTo(x, y);
    g.lineWidth = 0.055;
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = OUT;
    g.stroke();
    // Moss on top, hanging a little like hair.
    for (const [x, y, r] of [[-0.45, -0.52, 0.22], [-0.1, -0.62, 0.27], [0.3, -0.61, 0.25], [0.58, -0.48, 0.18]]) oval(g, x, y, r, r * 0.55, 0, MOSS[0], 0.04);
    for (const x of [-0.45, -0.1, 0.3]) oval(g, x, -0.65, 0.13, 0.06, 0, MOSS[1], 0);
    leaf(g, -0.62, -0.4, 0.32, 2.3, LEAF[1]);
    leaf(g, 0.68, -0.38, 0.3, 0.7, LEAF[0]);
    // One small flower: it is only grumpy.
    for (let i = 0; i < 5; i++) oval(g, -0.42 + Math.cos(i * TAU / 5) * 0.07, -0.73 + Math.sin(i * TAU / 5) * 0.07, 0.058, 0.058, 0, '#f4f0e0', 0.022);
    oval(g, -0.42, -0.73, 0.04, 0.04, 0, '#f2b824', 0.02);
  }],
  brow: [0.8, 0.45, 0.4, 0.22, (g) => {
    const rng = seededRng(5);
    g.beginPath();
    g.moveTo(-0.32, 0.02);
    g.quadraticCurveTo(-0.15, -0.16, 0.1, -0.1);
    g.quadraticCurveTo(0.3, -0.07, 0.33, 0.05);
    g.quadraticCurveTo(0.2, 0.01, 0.12, 0.09);
    g.quadraticCurveTo(0.04, 0.02, -0.05, 0.1);
    g.quadraticCurveTo(-0.14, 0.03, -0.23, 0.11);
    g.closePath();
    g.fillStyle = '#4f8a2c';
    g.fill();
    ink(g, 0.035);
    for (let i = 0; i < 9; i++) oval(g, -0.22 + rng() * 0.45, -0.07 + rng() * 0.08, 0.035, 0.025, rng() * 3, MOSS[1], 0);
  }],
  leg: [1.3, 1.25, 0.55, 0.2, (g) => {
    const rng = seededRng(11);
    for (const [x, y, w] of [[0.55, 0.85, 0.14], [0.2, 0.9, 0.13], [-0.32, 0.86, 0.11]]) {
      tube(g, (c) => { c.moveTo(0.02, 0.6); c.quadraticCurveTo(x * 0.6, 0.62, x, y - 0.03); }, w, BARK_DARK, BARK);
    }
    log(g, 0, 0, 0.06, 0.66, 0.26, rng, 0);
    vine(g, -0.24, 0.15, 0.05, 0.42, 0.27, 0.34, 0.07, 2);
    oval(g, -0.04, 0.02, 0.2, 0.1, 0.2, MOSS[2], 0.035);
  }],
  upper: [0.8, 1.2, 0.4, 0.2, (g) => {
    vine(g, -0.08, 0, -0.24, 0.45, 0.01, 0.75, 0.15, 3);
    vine(g, 0.1, -0.02, 0.2, 0.35, -0.03, 0.74, 0.14, 3);
    leaf(g, -0.12, 0.18, 0.3, 2.5, LEAF[1]);
  }],
  fist: [1.3, 1.5, 0.65, 0.2, (g) => {
    const rng = seededRng(44);
    vine(g, -0.02, 0, -0.14, 0.3, 0, 0.6, 0.16, 2);
    vine(g, 0.04, 0.02, 0.18, 0.3, 0.05, 0.62, 0.11, 2);
    for (let i = 0; i < 9; i++) {
      const a = i * TAU / 9 + 0.2;
      thorn(g, Math.cos(a) * 0.3, 0.76 + Math.sin(a) * 0.27, a + Math.PI / 2, 0.19);
    }
    oval(g, 0, 0.76, 0.34, 0.31, 0, '#4d3119', 0.055);
    log(g, -0.28, 0.72, 0.24, 0.84, 0.13, rng, 2);
    vine(g, -0.3, 0.86, -0.02, 0.5, 0.3, 0.7, 0.09, 2);
    vine(g, -0.22, 0.6, 0.05, 1.12, 0.28, 0.9, 0.08, 2);
    leaf(g, -0.08, 0.55, 0.32, -2.4, LEAF[0]);
  }],
  mound: [3.6, 2.4, 1.8, 2.3, (g) => {
    const rng = seededRng(51);
    // A round bush, lumpy as a bush is.
    const lumps = [[-1.05, -0.45, 0.5], [1.05, -0.42, 0.48], [-0.6, -1.0, 0.62], [0.55, -1.02, 0.6], [0, -1.3, 0.62], [0, -0.55, 0.85]];
    for (const [x, y, r] of lumps) oval(g, x, y, r, r * 0.9, 0, '#2f6b2c', 0.1);
    for (const [x, y, r] of lumps) oval(g, x, y, r - 0.04, r * 0.9 - 0.04, 0, '#3c8434', 0);
    for (const [x, y, r] of lumps) clump(g, x, y - r * 0.2, r * 0.8, rng, Math.round(r * 26));
    log(g, -1.35, -0.2, 0.75, -0.5, 0.23, rng, 2);
    clump(g, -0.9, -0.12, 0.3, rng, 7);
    clump(g, 1.15, -0.2, 0.25, rng, 6);
    oval(g, -0.25, -0.57, 0.38, 0.1, -0.14, MOSS[0], 0.035);
    for (const [x, y] of [[-0.75, -1.2], [0.9, -0.85], [0.2, -1.7]]) {
      oval(g, x, y, 0.06, 0.06, 0, '#c2342e', 0.025);
      oval(g, x + 0.11, y + 0.05, 0.055, 0.055, 0, '#d8453a', 0.025);
    }
  }],
  dirt: [1.8, 0.8, 0.9, 0.6, (g) => {
    const rng = seededRng(61);
    g.beginPath();
    g.moveTo(-0.62, 0);
    g.quadraticCurveTo(-0.3, -0.42, 0.05, -0.34);
    g.quadraticCurveTo(0.45, -0.42, 0.65, 0);
    g.closePath();
    g.fillStyle = '#8b5e36';
    g.fill();
    ink(g, 0.05);
    for (let i = 0; i < 7; i++) {
      const x = (rng() - 0.5) * 1.5;
      oval(g, x, -0.06 - rng() * 0.14, 0.07 + rng() * 0.05, 0.06, rng() * 3, rng() < 0.5 ? '#a9774a' : '#6f4a2a', 0.028);
    }
  }],
  acorn: [0.8, 0.9, 0.4, 0.45, (g) => {
    oval(g, 0, 0.07, 0.24, 0.28, 0, '#d79a45', 0.05);
    oval(g, -0.08, -0.01, 0.06, 0.11, 0.4, '#f6cd84', 0);
    g.beginPath();
    g.moveTo(-0.29, -0.08);
    g.quadraticCurveTo(-0.27, -0.33, 0, -0.33);
    g.quadraticCurveTo(0.27, -0.33, 0.29, -0.08);
    g.quadraticCurveTo(0, 0.02, -0.29, -0.08);
    g.fillStyle = '#7a4f28';
    g.fill();
    ink(g, 0.05);
    for (const x of [-0.14, 0, 0.14]) oval(g, x, -0.17, 0.035, 0.035, 0, '#a5743f', 0);
    tube(g, (c) => { c.moveTo(0, -0.33); c.quadraticCurveTo(0.01, -0.4, 0.09, -0.42); }, 0.05, BARK_DARK, null, 0.025);
  }],
  piece: [1.3, 0.7, 0.65, 0.35, (g) => {
    log(g, -0.45, 0, 0.42, 0, 0.19, seededRng(71), 2);
    vine(g, -0.3, -0.2, 0, 0.05, 0.25, 0.2, 0.06, 1);
  }],
  fallen: [0.6, 0.4, 0.15, 0.2, (g) => leaf(g, -0.02, 0, 0.34, 0, '#55a83f', 0.035)],
};

let _sprites = new Map();
let _px = 0;

/** Draw a part with its origin at (x, y), turned `a` and scaled. */
function part(ctx, name, x, y, a = 0, sx = 1, sy = sx) {
  const [w, h, ox, oy, paint] = PARTS[name];
  let c = _sprites.get(name);
  if (!c) {
    c = makeCanvas(Math.ceil(w * _px), Math.ceil(h * _px));
    const g = c.getContext('2d');
    g.scale(_px, _px);
    g.translate(ox, oy);
    g.lineJoin = g.lineCap = 'round';
    paint(g);
    _sprites.set(name, c);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.scale(sx, sy);
  ctx.drawImage(c, -ox, -oy, c.width / _px, c.height / _px);
  ctx.restore();
}

// ─── Poses ──────────────────────────────────────────────────────────────────

/** How it holds itself: angles in radians, about each joint. */
function pose(b, now, profile) {
  const t = b.t;
  const s = now / 1000;
  const breathe = Math.sin(s * 2) * 0.025;
  const p = {
    lean: 0, bob: breathe, headY: breathe, headA: 0, frown: 0.28,
    armF: [-0.22, -0.4], armB: [0.3, -0.35], legF: 0, legB: 0,
    eyes: Math.sin(s * 1.7) > 0.985 ? 0.15 : 1, bright: 0.6, open: 0, jitter: 0, hold: false,
  };
  if (b.state === 'wander' && b.moving) {
    const k = s * 6;
    p.legF = Math.sin(k) * 0.35;
    p.legB = -p.legF;
    p.bob = -Math.abs(Math.sin(k)) * 0.07;
    p.armF[0] += Math.sin(k) * 0.2;
    p.armB[0] -= Math.sin(k) * 0.2;
  } else if (b.state === 'windup') {
    // Rears right back, arms high, shaking.
    const u = ease(t / (profile.windup * 0.45));
    p.lean = -0.36 * u;
    p.armF = [mix(-0.22, -2.25, u), mix(-0.4, -0.55, u)];
    p.armB = [mix(0.3, 2.5, u), mix(-0.35, 0.6, u)];
    p.legF = -0.45 * u;
    p.headA = -0.1 * u;
    p.frown = 0.5;
    p.bright = 1;
    p.eyes = 1;
    p.jitter = 0.045;
  } else if (b.state === 'charge') {
    const k = s * 17;
    p.lean = 0.33;
    p.headY = 0.16;
    p.headA = 0.12;
    p.legF = Math.sin(k) * 0.85;
    p.legB = -p.legF;
    p.bob = -Math.abs(Math.sin(k)) * 0.12;
    p.armF = [1.0, -0.7];
    p.armB = [1.5, -0.5];
    p.frown = 0.5;
    p.bright = 1;
  } else if (b.state === 'stuck') {
    // Head down, arms driven into the ground, legs scrabbling.
    const u = ease(t / 0.25);
    const k = Math.sin(s * 13) * (t < profile.stuck - 0.7 ? 0.3 : 0.6);
    p.lean = 0.2 * u;
    p.bob = 0.14 * u;
    p.headY = 0.12;
    p.headA = 0.14 + Math.sin(s * 3) * 0.08;
    p.armF = [mix(-0.22, -0.98, u), mix(-0.4, -0.1, u)];
    p.armB = [mix(0.3, 0.58, u), mix(-0.35, 0.05, u)];
    p.legF = k * 0.6;
    p.legB = -k;
    p.open = ease(t / 0.3);
    p.eyes = 0.55;
    p.frown = -0.18;
    p.bright = 0.45;
    // Nearly free: it starts to shake.
    p.jitter = t > profile.stuck - 0.7 ? 0.035 : 0;
  } else if (b.state === 'throw') {
    const back = ease(t / 0.45);
    const fling = ease((t - 0.52) / 0.16);
    p.armF = [mix(mix(-0.22, 2.65, back), -1.9, fling), mix(mix(-0.4, 0.5, back), -0.2, fling)];
    p.lean = -0.18 * back + 0.34 * fling;
    p.armB = [-0.9 * back, -0.4];
    p.hold = t < 0.65;
  }
  return p;
}

function arm(ctx, x, y, [a, e], size, acorn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  part(ctx, 'upper', 0, 0, 0, size);
  ctx.translate(0, 0.72 * size);
  ctx.rotate(e);
  part(ctx, 'fist', 0, 0, 0, size);
  if (acorn) part(ctx, 'acorn', 0.04, 1.14 * size, 0.3, 1.05);
  ctx.restore();
}

function eyes(ctx, p, now, dizzy) {
  const open = clamp(p.eyes);
  for (const x of [-0.16, 0.38]) {
    if (open > 0.05) {
      const halo = ctx.globalAlpha;
      ctx.globalAlpha = halo * 0.5 * p.bright;
      part(ctx, 'glow', x, -0.12, 0, 0.3);
      ctx.globalAlpha = halo;
      oval(ctx, x, -0.12, 0.135, 0.13 * open, 0, '#ffb826', 0);
      oval(ctx, x + 0.015, -0.12, 0.1, 0.095 * open, 0, '#ffdf6a', 0);
      const look = dizzy ? Math.cos(now / 90 + x * 9) * 0.04 : 0.035;
      oval(ctx, x + look, -0.11 + (dizzy ? Math.sin(now / 90 + x * 9) * 0.03 : 0), 0.055, 0.065 * open, 0, '#3a1c06', 0);
      oval(ctx, x + look - 0.02, -0.14, 0.022, 0.022 * open, 0, '#fffbe8', 0);
    }
  }
  part(ctx, 'brow', -0.17, -0.3 + (open < 0.5 ? 0.04 : 0), p.frown);
  part(ctx, 'brow', 0.41, -0.3 + (open < 0.5 ? 0.04 : 0), -p.frown, -1, 1);
}

function stars(ctx, now) {
  for (let i = 0; i < 3; i++) {
    const a = now / 320 + i * TAU / 3;
    const x = 0.45 + Math.cos(a) * 0.75;
    const y = -2.95 + Math.sin(a) * 0.18;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 0.065 : 0.15;
      const at = k * TAU / 10 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(at) * r, y + Math.sin(at) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffe566';
    ctx.fill();
    ink(ctx, 0.035);
  }
}

/** The whole creature, standing, in the pose given. */
function figure(ctx, b, p, now) {
  const shake = (k) => (p.jitter ? Math.sin(now / 23 + k) * p.jitter : 0);
  ctx.save();
  // The legs stay under it while the rest leans from the hips.
  const hips = (fn) => {
    ctx.save();
    ctx.translate(shake(0), p.bob - 0.75);
    ctx.rotate(p.lean);
    ctx.translate(0, 0.75);
    fn();
    ctx.restore();
  };
  part(ctx, 'leg', -0.75, -0.9 + p.bob * 0.5, p.legB, -0.95, 0.95);
  hips(() => arm(ctx, -0.95, -1.72, p.armB, 0.95));
  part(ctx, 'leg', 0.68, -0.88 + p.bob * 0.5, p.legF, 1.02);
  hips(() => {
    part(ctx, 'body', 0, 0);
    const glow = p.open * (0.75 + Math.sin(now / 110) * 0.25);
    if (glow > 0.02) {
      ctx.save();
      ctx.globalAlpha *= glow;
      part(ctx, 'glow', 0.25, -1.2, 0, 1);
      ctx.restore();
    }
    // The vines over the knot draw apart when it is stuck, and it comes out in front.
    const knot = () => part(ctx, 'knot', 0.25, -1.2 + p.open * 0.08, 0, 1 + p.open * (0.3 + Math.sin(now / 110) * 0.06));
    if (p.open <= 0.5) knot();
    part(ctx, 'bellyL', 0.25 - p.open * 0.62, -1.2 - p.open * 0.05, p.open * 0.35, 1 - p.open * 0.35);
    part(ctx, 'bellyR', 0.25 + p.open * 0.62, -1.2 - p.open * 0.05, -p.open * 0.35, 1 - p.open * 0.35);
    if (p.open > 0.5) knot();
    ctx.save();
    ctx.translate(0.28 + shake(2), -2.02 + p.headY);
    ctx.rotate(p.headA);
    part(ctx, 'head', 0, 0);
    eyes(ctx, p, now, b.state === 'stuck');
    ctx.restore();
    arm(ctx, 1.02, -1.62, p.armF, 1.02, p.hold);
  });
  ctx.restore();
}

/** Loose leaves shaken off it. */
function shed(ctx, t, n, spread, fall) {
  const rng = seededRng(91);
  for (let i = 0; i < n; i++) {
    const delay = rng() * 0.6;
    const x = (rng() - 0.5) * spread;
    const y = -2.9 + rng() * 1.2;
    const u = ((t + delay) % 1.1) / 1.1;
    part(ctx, 'fallen', x + Math.sin((t + delay) * 5) * 0.25, y + u * fall, rng() * TAU + u * 4, 0.9);
  }
}

function dust(ctx, t, x, n) {
  for (let i = 0; i < n; i++) {
    const u = ((t * 2.6 + i / n) % 1);
    ctx.globalAlpha = 0.9 * (1 - u * u);
    oval(ctx, x - u * 1.5 - (i % 3) * 0.2, -0.16 - u * 0.45 - (i % 2) * 0.14, 0.11 + u * 0.2, 0.1 + u * 0.15, 0, '#cdb486', 0.03);
  }
  ctx.globalAlpha = 1;
}

/** Falls apart: logs roll into a little pile, leaves blow about, and all fades. */
function apart(ctx, t) {
  const fade = 1 - ease((t - (BEATEN_SECS - 1)) / 1);
  const rng = seededRng(97);
  ctx.globalAlpha = fade;
  // The pile: where each piece comes to rest.
  const rest = [[-0.8, -0.18, 0.08], [0.05, -0.18, -0.06], [0.85, -0.18, 0.12], [-0.4, -0.5, 0.35], [0.45, -0.5, -0.3], [0.02, -0.82, 0.05]];
  rest.forEach(([x, y, a], i) => {
    const u = clamp(t / (0.7 + i * 0.08));
    const from = [(rng() - 0.5) * 1.6, -1.2 - rng() * 1.2];
    part(ctx, 'piece', mix(from[0], x, u), mix(from[1], y, u) - Math.sin(u * Math.PI) * (0.7 + rng() * 0.6), a + (1 - u) * (rng() - 0.5) * 9, 1);
  });
  const down = clamp(t / 0.9);
  // The old face goes to sleep: eyes shut, no frown.
  ctx.save();
  ctx.translate(0.3 + down * 1.1, mix(-2, -0.4, ease(down)));
  ctx.rotate(down * 0.3);
  ctx.scale(0.85, 0.85);
  part(ctx, 'head', 0, 0);
  for (const x of [-0.16, 0.38]) {
    ctx.beginPath();
    ctx.arc(x, -0.18, 0.1, 0.25, Math.PI - 0.25);
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = '#ffcf5a';
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 34; i++) {
    const a = rng() * TAU;
    const far = 0.6 + rng() * 2.2;
    const u = clamp(t / (1.2 + rng()));
    const x = Math.cos(a) * far * ease(u);
    const y = -1.5 + Math.sin(a) * far * 0.7 * ease(u) + u * u * 1.45;
    part(ctx, 'fallen', x + Math.sin(t * 4 + i) * 0.15, Math.min(-0.04, y), a + t * (i % 3), 1);
  }
  ctx.globalAlpha = 1;
}

/**
 * Old Bramble with its feet at (sx, sy), `ts` pixels a tile.
 * @param near he is close, so a sleeping one may open an eye
 */
export function drawBramble(ctx, b, sx, sy, ts, { now, profile, near = false }) {
  const px = Math.max(8, Math.min(160, Math.round(ts * deviceScale(ctx))));
  if (px !== _px) {
    _px = px;
    _sprites = new Map();
  }
  ctx.save();
  ctx.translate(sx, sy + (b.lift || 0) * ts);
  ctx.scale(ts, ts);
  ctx.lineJoin = ctx.lineCap = 'round';
  if (b.state !== 'gone') {
    oval(ctx, 0, 0.02, b.state === 'asleep' ? 1.6 : 1.3, 0.16, 0, 'rgba(10,30,10,0.28)', 0);
  }
  ctx.scale(b.facing || 1, 1);

  if (b.state === 'asleep') {
    const rise = Math.sin(now / 900) * 0.012;
    part(ctx, 'mound', 0, 0, 0, 1 - rise * 0.5, 1 + rise);
    // It peeps at whoever comes close, one eye, now and then.
    const peep = near ? clamp(Math.sin(now / 1100) * 2.5) : 0;
    if (peep > 0.05) {
      ctx.save();
      ctx.translate(0.55, -0.95);
      oval(ctx, 0, 0, 0.23, 0.17, 0, '#2a1a0c', 0.035);
      oval(ctx, 0, 0, 0.14, 0.12 * peep, 0, '#ffc93a', 0);
      oval(ctx, 0.03, 0.01, 0.055, 0.07 * peep, 0, '#3a1c06', 0);
      part(ctx, 'brow', 0, -0.17, 0.2, 0.85);
      ctx.restore();
    }
  } else if (b.state === 'waking') {
    const u = b.t / WAKE_SECS;
    const up = ease((u - 0.3) / 0.6);
    const p = pose(b, now, profile);
    p.eyes = ease((u - 0.35) / 0.2);
    p.jitter = u < 0.85 ? 0.04 : 0;
    p.armF = [mix(0.2, -0.22, up) - Math.sin(up * Math.PI) * 1.4, -0.4];
    p.armB = [mix(-0.2, 0.3, up) + Math.sin(up * Math.PI) * 1.4, -0.35];
    if (up > 0) {
      ctx.save();
      ctx.scale(1, 0.5 + up * 0.5);
      ctx.globalAlpha = clamp(up * 2.5);
      figure(ctx, b, p, now);
      ctx.restore();
    }
    if (up < 0.75) {
      ctx.globalAlpha = 1 - clamp((up - 0.25) * 2);
      part(ctx, 'mound', Math.sin(now / 30) * 0.05, 0);
      // The eyes come first, in the leaves.
      if (u > 0.12 && u < 0.45) {
        for (const x of [0.15, 0.62]) {
          oval(ctx, x, -0.95, 0.16, 0.12, 0, '#2a1a0c', 0.035);
          oval(ctx, x, -0.95, 0.1, 0.085 * ease((u - 0.12) / 0.15), 0, '#ffc93a', 0);
        }
      }
      ctx.globalAlpha = 1;
    }
    shed(ctx, b.t, 14, 3, 2.6);
  } else if (b.state === 'beaten') {
    apart(ctx, b.t);
  } else if (b.state !== 'gone') {
    const p = pose(b, now, profile);
    if (b.state === 'charge') dust(ctx, b.t, -0.9, 7);
    if (b.state === 'stuck') {
      figure(ctx, b, p, now);
      part(ctx, 'dirt', 2.2, 0.05, 0, 1.05);
      part(ctx, 'dirt', -1.8, 0.05, 0, -0.85, 0.85);
      stars(ctx, now);
    } else {
      figure(ctx, b, p, now);
    }
    if (b.state === 'windup') shed(ctx, b.t, 12, 3.2, 1.8);
    if (b.state === 'charge') {
      dust(ctx, b.t + 0.5, 0.7, 5);
      // The wind of it.
      for (const [y, x, len] of [[-2.5, -1.9, 0.9], [-1.7, -2.2, 1.2], [-0.9, -2.0, 0.8]]) {
        const u = (b.t * 4 + y) % 1;
        const at = x - Math.abs(u) * 0.35;
        for (const [w, c] of [[0.14, OUT], [0.07, '#ffffff']]) {
          ctx.beginPath();
          ctx.moveTo(at, y);
          ctx.lineTo(at - len, y);
          ctx.lineWidth = w;
          ctx.strokeStyle = c;
          ctx.stroke();
        }
      }
    }
    // In the second half it has begun to shed.
    if (secondHalf(b) && b.state !== 'windup') shed(ctx, now / 1000, 5, 2.6, 3);
  }
  ctx.restore();

  // A shout mark while it winds up, the right way round whichever way it faces.
  if (b.state === 'windup' && Math.sin(b.t * 14) > -0.85) {
    const x = sx;
    const y = sy - ts * 4.25;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(ts, ts);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.17, -0.45);
    ctx.lineTo(0.17, -0.45);
    ctx.lineTo(0.07, 0.12);
    ctx.lineTo(-0.07, 0.12);
    ctx.closePath();
    ctx.fillStyle = '#ffd23a';
    ctx.lineWidth = 0.16;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0.34, 0.11, 0, TAU);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}

/** Where each acorn will come down, and the acorn on its way. */
export function drawAcorns(ctx, b, cam, ts, now) {
  const at = (x, y) => [wrapDeltaX(cam.x, x) * ts + W / 2, (y - cam.y) * ts + H / 2];
  for (const a of b.acorns) {
    const u = clamp(a.t / a.secs);
    const [mx, my] = at(a.tx, a.ty);
    const [x, y] = at(a.x, a.y);
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(ts, ts);
    // A shadow that grows, in a ring that closes on it.
    oval(ctx, 0, 0, 0.18 + u * 0.3, 0.06 + u * 0.09, 0, `rgba(30,15,0,${0.25 + u * 0.35})`, 0);
    for (const [w, c] of [[0.13, OUT], [0.065, '#ffd23a']]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.95 - u * 0.4, 0.3 - u * 0.12, 0, 0, TAU);
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(ts, ts);
    part(ctx, 'acorn', 0, 0, now / 140, 1.05);
    ctx.restore();
  }
}

/** Its name and how much is left of it, at the top of the screen. */
export function drawBrambleBar(ctx, b, cheats) {
  const r = bossBarRect(W, H, { cheats });
  const frac = clamp(b.hp / b.maxHp);
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fillStyle = 'rgba(16,12,6,0.78)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = b.state === 'stuck' ? '#ffd23a' : '#8a6a3a';
  ctx.stroke();
  ctx.fillStyle = '#ffeec2';
  ctx.font = '800 13px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  fitText(ctx, 'Old Bramble', r.x + r.w / 2, r.y + 15, r.w - 16);
  const bar = { x: r.x + 8, y: r.y + r.h - 15, w: r.w - 16, h: 10 };
  roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 5);
  ctx.fillStyle = '#2b1c0e';
  ctx.fill();
  if (frac > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = b.state === 'stuck' ? '#ffb52e' : '#6fbf3f';
    ctx.fillRect(bar.x, bar.y, bar.w * frac, bar.h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(bar.x, bar.y + 1.5, bar.w * frac, 2.5);
    ctx.restore();
  }
  // Half way: from here it throws too.
  ctx.fillStyle = 'rgba(255,238,194,0.7)';
  ctx.fillRect(bar.x + bar.w / 2 - 0.75, bar.y, 1.5, bar.h);
  ctx.restore();
}

/**
 * Vector art for every non-block item, painted into a 1x1 box.
 *
 * Tools share one convention: handle butt at lower-left, head at upper-right,
 * along the 45 degree diagonal. The hand can then grip any of them at the same
 * point and one swing animation looks right for all. They are painted in a
 * frame rotated -45 degrees where +x runs from handle to head; a point (u, v)
 * in that frame stays inside the box while |u| + |v| <= 0.707.
 */

import { paintSpawnEgg } from './spawnEggArt.js';
import { WOODS } from '../content/blocks.js';
import { ART } from './woodTones.js';
import { tone } from './hero/gear.js';
import { SPAWN_EGG_IDS } from '../content/spawneggs.js';
import { MATERIALS, TOOL_KINDS, PIECES, materialById } from '../content/materials.js';
import { paintTool, paintIngot, paintGem, ARMOUR_PAINT, part, sparkle } from './materialArt.js';

const OUTLINE = '#3a2418';
const LINE = 0.042;

/** Where the hand holds a tool, along the handle axis. */
const TOOL_GRIP_U = -0.52;
/** Margin so outlines and blade curves never clip at the box edge. */
const TOOL_FIT = 0.885;

function shape(g, build, fill, line) {
  g.beginPath();
  build(g);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line !== 0) {
    g.lineWidth = line || LINE;
    g.strokeStyle = OUTLINE;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
  }
}

function stroke(g, build, color, width) {
  g.beginPath();
  build(g);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.stroke();
}

/** A fill lit from the upper left, so food is round like everything else. */
function lit(g, light, base, shade, x = 0.5, y = 0.55, r = 0.4) {
  const fill = g.createLinearGradient(x - r, y - r, x + r, y + r);
  fill.addColorStop(0, light);
  fill.addColorStop(0.45, base);
  fill.addColorStop(1, shade);
  return fill;
}

function capsule(g, x0, y0, x1, y1, width, color) {
  stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, OUTLINE, width + LINE * 1.6);
  stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, color, width);
}

function oval(c, x, y, rx, ry, rot) {
  c.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0));
  c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}

function paintFish(g, body, fin) {
  shape(g, (c) => { c.moveTo(0.3, 0.52); c.lineTo(0.05, 0.27); c.quadraticCurveTo(0.14, 0.52, 0.05, 0.77); c.closePath(); }, fin, 0.055);
  shape(g, (c) => { c.moveTo(0.4, 0.34); c.quadraticCurveTo(0.54, 0.08, 0.72, 0.33); c.closePath(); }, fin, 0.055);
  const skin = { dark: tone(body, -0.3), shade: tone(body, -0.14), base: body, light: tone(body, 0.45), shine: tone(body, 0.75) };
  part(g, (c) => oval(c, 0.58, 0.54, 0.36, 0.26), skin, { at: [0.58, 0.54, 0.3], lip: 0.03 });
  // Gill, scales and a side fin.
  stroke(g, (c) => { c.moveTo(0.66, 0.34); c.quadraticCurveTo(0.56, 0.54, 0.66, 0.74); }, skin.dark, 0.028);
  for (const [x, y] of [[0.38, 0.46], [0.48, 0.55], [0.38, 0.62]]) {
    stroke(g, (c) => c.arc(x, y, 0.055, -Math.PI / 2, Math.PI / 2), skin.shade, 0.024);
  }
  shape(g, (c) => { c.moveTo(0.55, 0.62); c.quadraticCurveTo(0.5, 0.82, 0.38, 0.8); c.quadraticCurveTo(0.45, 0.66, 0.55, 0.62); }, fin, 0.032);
  shape(g, (c) => oval(c, 0.78, 0.47, 0.072, 0.072), '#ffffff', 0.028);
  shape(g, (c) => oval(c, 0.795, 0.475, 0.04, 0.04), OUTLINE, 0);
  shape(g, (c) => oval(c, 0.783, 0.458, 0.014, 0.014), '#ffffff', 0);
  stroke(g, (c) => { c.moveTo(0.93, 0.57); c.quadraticCurveTo(0.87, 0.6, 0.83, 0.58); }, OUTLINE, 0.026);
}

function paintStick(g) {
  const wood = () => {
    const limbs = [[0.17, 0.83, 0.81, 0.19, 0.12], [0.5, 0.51, 0.49, 0.25, 0.075]];
    for (const [x0, y0, x1, y1, w] of limbs) stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, OUTLINE, w + 0.08);
    for (const [x0, y0, x1, y1, w] of limbs) stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, '#9a6433', w);
  };
  wood();
  stroke(g, (c) => { c.moveTo(0.2, 0.775); c.lineTo(0.77, 0.205); c.moveTo(0.47, 0.45); c.lineTo(0.47, 0.27); }, '#d6a062', 0.036);
  stroke(g, (c) => { c.moveTo(0.23, 0.82); c.lineTo(0.82, 0.23); }, '#6b4020', 0.03);
  stroke(g, (c) => { c.moveTo(0.35, 0.66); c.lineTo(0.42, 0.59); c.moveTo(0.6, 0.44); c.lineTo(0.68, 0.36); }, '#4d2c14', 0.02);
  shape(g, (c) => oval(c, 0.81, 0.19, 0.055, 0.045, -0.78), '#e8c184', 0.022);
}

function paintApple(g) {
  const body = (c) => {
    c.moveTo(0.5, 0.33);
    c.bezierCurveTo(0.68, 0.2, 0.92, 0.34, 0.87, 0.58);
    c.bezierCurveTo(0.83, 0.8, 0.68, 0.94, 0.54, 0.86);
    c.quadraticCurveTo(0.5, 0.84, 0.46, 0.86);
    c.bezierCurveTo(0.32, 0.94, 0.17, 0.8, 0.13, 0.58);
    c.bezierCurveTo(0.08, 0.34, 0.32, 0.2, 0.5, 0.33);
    c.closePath();
  };
  shape(g, body, lit(g, '#ff8a6e', '#e8453c', '#b32430'), 0.055);
  stroke(g, (c) => { c.moveTo(0.76, 0.46); c.quadraticCurveTo(0.8, 0.68, 0.62, 0.8); }, '#b8272f', 0.07);
  shape(g, (c) => oval(c, 0.3, 0.47, 0.065, 0.1, 0.5), '#ff9a86', 0);
  shape(g, (c) => oval(c, 0.28, 0.43, 0.025, 0.035, 0.5), '#ffffff', 0);
  capsule(g, 0.5, 0.34, 0.54, 0.15, 0.045, '#8a5830');
  shape(g, (c) => {
    c.moveTo(0.54, 0.21);
    c.quadraticCurveTo(0.66, 0.05, 0.83, 0.13);
    c.quadraticCurveTo(0.72, 0.31, 0.54, 0.21);
  }, '#6cc04a');
}

function paintBread(g) {
  shape(g, (c) => {
    c.moveTo(0.1, 0.72);
    c.bezierCurveTo(0.02, 0.46, 0.22, 0.26, 0.5, 0.26);
    c.bezierCurveTo(0.8, 0.26, 0.98, 0.46, 0.9, 0.72);
    c.quadraticCurveTo(0.88, 0.8, 0.78, 0.8);
    c.lineTo(0.2, 0.8);
    c.quadraticCurveTo(0.12, 0.8, 0.1, 0.72);
    c.closePath();
  }, lit(g, '#f7cd80', '#dd9c48', '#a8651f'), 0.055);
  stroke(g, (c) => { c.moveTo(0.17, 0.53); c.bezierCurveTo(0.22, 0.37, 0.4, 0.32, 0.55, 0.33); }, '#f6c879', 0.07);
  stroke(g, (c) => { c.moveTo(0.17, 0.74); c.lineTo(0.83, 0.74); }, '#b06c26', 0.06);
  for (const x of [0.3, 0.49, 0.68]) {
    shape(g, (c) => oval(c, x + 0.02, 0.48, 0.045, 0.14, 0.55), '#ffe2a8', 0.024);
  }
}

function paintStew(g) {
  stroke(g, (c) => {
    c.moveTo(0.38, 0.33); c.bezierCurveTo(0.27, 0.24, 0.45, 0.2, 0.36, 0.08);
    c.moveTo(0.6, 0.33); c.bezierCurveTo(0.49, 0.24, 0.67, 0.2, 0.58, 0.08);
  }, 'rgba(255,255,255,0.85)', 0.042);
  shape(g, (c) => {
    c.moveTo(0.08, 0.55);
    c.bezierCurveTo(0.12, 0.99, 0.88, 0.99, 0.92, 0.55);
    c.closePath();
  }, lit(g, '#eba466', '#c4713c', '#84431f', 0.5, 0.72, 0.36), 0.055);
  stroke(g, (c) => { c.moveTo(0.19, 0.67); c.quadraticCurveTo(0.3, 0.83, 0.48, 0.84); }, '#e39a5e', 0.055);
  stroke(g, (c) => { c.moveTo(0.82, 0.65); c.quadraticCurveTo(0.76, 0.76, 0.68, 0.81); }, '#8d4b25', 0.055);
  shape(g, (c) => oval(c, 0.5, 0.54, 0.42, 0.14), '#e0a064');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.34, 0.095), '#a85a2a', 0);
  shape(g, (c) => oval(c, 0.36, 0.55, 0.075, 0.05), '#ff9a3c', 0.022);
  shape(g, (c) => oval(c, 0.56, 0.52, 0.085, 0.052), '#f3dc9a', 0.022);
  shape(g, (c) => oval(c, 0.69, 0.57, 0.055, 0.038), '#6cc04a', 0.022);
}

function paintBoat(g) {
  capsule(g, 0.78, 0.25, 0.3, 0.63, 0.045, '#a9713f');
  shape(g, (c) => oval(c, 0.82, 0.215, 0.095, 0.052, -0.67), '#d9a865');
  const hull = (c) => {
    c.moveTo(0.05, 0.47);
    c.quadraticCurveTo(0.5, 0.6, 0.95, 0.47);
    c.bezierCurveTo(0.88, 0.76, 0.72, 0.84, 0.52, 0.84);
    c.bezierCurveTo(0.3, 0.84, 0.12, 0.74, 0.05, 0.47);
    c.closePath();
  };
  shape(g, hull, '#bd8748');
  stroke(g, (c) => { c.moveTo(0.13, 0.62); c.quadraticCurveTo(0.5, 0.73, 0.87, 0.62); }, '#96652f', 0.028);
  stroke(g, (c) => { c.moveTo(0.3, 0.76); c.quadraticCurveTo(0.52, 0.8, 0.74, 0.75); }, '#96652f', 0.028);
  capsule(g, 0.06, 0.47, 0.5, 0.53, 0.05, '#e3b876');
  capsule(g, 0.5, 0.53, 0.94, 0.47, 0.05, '#e3b876');
}

function paintBucket(g, filling) {
  const iron = materialById('iron');
  const tin = { ...iron, light: '#eef4fb', base: '#bcc9da', shade: '#76889f' };
  const bail = (c) => { c.moveTo(0.17, 0.4); c.bezierCurveTo(0.16, -0.02, 0.84, -0.02, 0.83, 0.4); };
  stroke(g, bail, OUTLINE, 0.11);
  stroke(g, bail, iron.shade, 0.048);
  shape(g, (c) => c.roundRect(0.39, 0.055, 0.22, 0.1, 0.045), '#9a6433', 0.045);
  part(g, (c) => {
    c.moveTo(0.11, 0.39);
    c.lineTo(0.24, 0.87);
    c.quadraticCurveTo(0.5, 0.99, 0.76, 0.87);
    c.lineTo(0.89, 0.39);
    c.closePath();
  }, tin, { at: [0.5, 0.64, 0.38], down: [1, 0], finish: 'metal', lip: 0.03 });
  for (const [y, half] of [[0.56, 0.335], [0.79, 0.275]]) {
    const hoop = (c) => { c.moveTo(0.5 - half, y); c.quadraticCurveTo(0.5, y + 0.1, 0.5 + half, y); };
    stroke(g, hoop, iron.dark, 0.05);
    stroke(g, hoop, iron.base, 0.022);
  }
  // The rim, and what is inside it.
  shape(g, (c) => oval(c, 0.5, 0.39, 0.4, 0.14), '#e6eef8', 0.055);
  shape(g, (c) => oval(c, 0.5, 0.395, 0.32, 0.092), filling || '#5b6a82', 0.022);
  if (!filling) shape(g, (c) => oval(c, 0.5, 0.425, 0.24, 0.055), '#47546a', 0);
  for (const x of [0.15, 0.85]) shape(g, (c) => oval(c, x, 0.41, 0.035, 0.035), iron.shade, 0.024);
}

// ─── Farming ────────────────────────────────────────────────────────────────

function greenLeaf(g, x, y, tx, ty, w, color) {
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  const d = Math.hypot(tx - x, ty - y) || 1;
  const nx = -(ty - y) / d * w;
  const ny = (tx - x) / d * w;
  shape(g, (c) => {
    c.moveTo(x, y);
    c.quadraticCurveTo(mx + nx, my + ny, tx, ty);
    c.quadraticCurveTo(mx - nx, my - ny, x, y);
  }, color || '#5cbc38', 0.032);
}

function paintCarrot(g) {
  greenLeaf(g, 0.66, 0.34, 0.62, 0.05, 0.11, '#8ede52');
  greenLeaf(g, 0.66, 0.34, 0.94, 0.12, 0.11);
  greenLeaf(g, 0.66, 0.34, 0.95, 0.4, 0.09, '#4fae33');
  shape(g, (c) => {
    c.moveTo(0.1, 0.92);
    c.quadraticCurveTo(0.26, 0.5, 0.52, 0.27);
    c.quadraticCurveTo(0.72, 0.22, 0.76, 0.48);
    c.quadraticCurveTo(0.52, 0.76, 0.1, 0.92);
    c.closePath();
  }, lit(g, '#ffb45a', '#ff8c1f', '#c8590a'), 0.055);
  stroke(g, (c) => { c.moveTo(0.28, 0.66); c.quadraticCurveTo(0.42, 0.45, 0.56, 0.35); }, '#ffc066', 0.06);
  stroke(g, (c) => { c.moveTo(0.34, 0.63); c.lineTo(0.43, 0.68); c.moveTo(0.53, 0.45); c.lineTo(0.63, 0.51); }, '#c45a0c', 0.035);
}

function paintWheat(g) {
  for (const [bx, tx, ty, rot] of [[0.4, 0.2, 0.26, -0.4], [0.6, 0.8, 0.26, 0.4], [0.5, 0.5, 0.18, 0]]) {
    capsule(g, bx, 0.93, tx, ty + 0.14, 0.04, '#d9a62f');
    shape(g, (c) => oval(c, tx, ty + 0.04, 0.09, 0.2, rot), '#ffd257', 0.034);
    stroke(g, (c) => {
      for (const y of [-0.06, 0.03, 0.12]) { c.moveTo(tx - 0.07, ty + y - 0.05); c.lineTo(tx, ty + y); c.lineTo(tx + 0.07, ty + y - 0.05); }
    }, '#b4801c', 0.026);
  }
  shape(g, (c) => c.rect(0.33, 0.64, 0.34, 0.1), '#c9523f', 0.035);
}

function paintBerries(g) {
  greenLeaf(g, 0.5, 0.34, 0.1, 0.16, 0.17);
  greenLeaf(g, 0.5, 0.34, 0.9, 0.14, 0.17, '#8ede52');
  for (const [x, y] of [[0.33, 0.5], [0.67, 0.5], [0.5, 0.71]]) {
    shape(g, (c) => oval(c, x, y, 0.2, 0.2), lit(g, '#a983f5', '#7446d8', '#46249a', x, y, 0.2), 0.055);
    shape(g, (c) => oval(c, x - 0.07, y - 0.07, 0.06, 0.05), '#d3bcff', 0);
  }
}

function paintPumpkin(g) {
  const skin = { dark: '#9c4208', shade: '#d9650f', base: '#f5871c', light: '#ffb34a', shine: '#ffdf9a' };
  for (const [x, rx] of [[0.27, 0.21], [0.73, 0.21], [0.38, 0.22], [0.62, 0.22], [0.5, 0.2]]) {
    part(g, (c) => oval(c, x, 0.6, rx, 0.32), skin, { at: [x, 0.6, 0.3], lip: 0.022, edge: 0.05 });
  }
  shape(g, (c) => oval(c, 0.42, 0.45, 0.035, 0.085, 0.4), '#ffe2a8', 0);
  capsule(g, 0.5, 0.29, 0.58, 0.11, 0.1, '#6f8a2c');
  greenLeaf(g, 0.52, 0.28, 0.82, 0.16, 0.11);
}

function paintSoup(g) {
  stroke(g, (c) => {
    c.moveTo(0.4, 0.3); c.bezierCurveTo(0.29, 0.21, 0.47, 0.17, 0.38, 0.06);
    c.moveTo(0.62, 0.3); c.bezierCurveTo(0.51, 0.21, 0.69, 0.17, 0.6, 0.06);
  }, 'rgba(255,255,255,0.85)', 0.042);
  shape(g, (c) => {
    c.moveTo(0.08, 0.55);
    c.bezierCurveTo(0.12, 0.99, 0.88, 0.99, 0.92, 0.55);
    c.closePath();
  }, lit(g, '#8dc0f2', '#4f86c6', '#2d578c', 0.5, 0.72, 0.36), 0.055);
  stroke(g, (c) => { c.moveTo(0.19, 0.67); c.quadraticCurveTo(0.3, 0.83, 0.48, 0.84); }, '#86b6ea', 0.055);
  shape(g, (c) => oval(c, 0.5, 0.54, 0.42, 0.14), '#cfe4fa');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.34, 0.095), '#f08a24', 0);
  for (const [x, y] of [[0.36, 0.55], [0.57, 0.52], [0.68, 0.57]]) shape(g, (c) => oval(c, x, y, 0.065, 0.042), '#ffb45c', 0.022);
  greenLeaf(g, 0.47, 0.57, 0.62, 0.45, 0.05);
}

function paintPie(g) {
  shape(g, (c) => { c.moveTo(0.06, 0.56); c.lineTo(0.14, 0.82); c.quadraticCurveTo(0.5, 0.94, 0.86, 0.82); c.lineTo(0.94, 0.56); c.closePath(); }, '#d99a48');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.44, 0.22), lit(g, '#ffd795', '#f0b862', '#bd7f30'), 0.055);
  shape(g, (c) => oval(c, 0.5, 0.54, 0.34, 0.15), '#e8761a', 0.03);
  shape(g, (c) => oval(c, 0.38, 0.5, 0.09, 0.045, -0.2), '#ffa24a', 0);
  shape(g, (c) => {
    c.moveTo(0.44, 0.54);
    c.bezierCurveTo(0.34, 0.46, 0.46, 0.34, 0.54, 0.4);
    c.bezierCurveTo(0.66, 0.36, 0.72, 0.52, 0.6, 0.55);
    c.closePath();
  }, '#fff6e4', 0.03);
}

/** A seed packet showing what comes up. */
function paintPacket(g, picture) {
  shape(g, (c) => { c.moveTo(0.14, 0.14); c.lineTo(0.86, 0.14); c.lineTo(0.82, 0.93); c.lineTo(0.18, 0.93); c.closePath(); }, '#f3e2b8');
  shape(g, (c) => c.rect(0.12, 0.07, 0.76, 0.14), '#4fae33', 0.035);
  g.save();
  g.translate(0.22, 0.24);
  g.scale(0.56, 0.56);
  picture(g);
  g.restore();
  for (const x of [0.32, 0.5, 0.68]) shape(g, (c) => oval(c, x, 0.86, 0.04, 0.028, 0.5), '#8a5a2a', 0.02);
}

function paintHeartCrystal(g) {
  const heart = (c) => {
    c.moveTo(0.5, 0.92);
    c.lineTo(0.12, 0.52);
    c.lineTo(0.08, 0.3);
    c.lineTo(0.24, 0.13);
    c.lineTo(0.4, 0.15);
    c.lineTo(0.5, 0.28);
    c.lineTo(0.6, 0.15);
    c.lineTo(0.76, 0.13);
    c.lineTo(0.92, 0.3);
    c.lineTo(0.88, 0.52);
    c.closePath();
  };
  part(g, heart, { dark: '#a81f56', shade: '#e22f72', base: '#ff5596', light: '#ff9cc2', shine: '#ffe0ee' }, { at: [0.5, 0.5, 0.42], finish: 'gem', lip: 0.03 });
  stroke(g, (c) => { c.moveTo(0.18, 0.33); c.lineTo(0.29, 0.23); c.lineTo(0.38, 0.25); }, '#ffd0e4', 0.06);
  stroke(g, (c) => { c.moveTo(0.5, 0.32); c.lineTo(0.62, 0.55); c.lineTo(0.5, 0.86); }, '#ff8fbb', 0.035);
  sparkle(g, 0.8, 0.14, 0.11);
}

function paintSapling(g) {
  shape(g, (c) => { c.moveTo(0.18, 0.93); c.quadraticCurveTo(0.24, 0.72, 0.5, 0.72); c.quadraticCurveTo(0.76, 0.72, 0.82, 0.93); c.closePath(); }, '#8b5a2b');
  capsule(g, 0.5, 0.76, 0.5, 0.42, 0.07, '#a9713f');
  greenLeaf(g, 0.5, 0.6, 0.12, 0.42, 0.15);
  greenLeaf(g, 0.5, 0.52, 0.9, 0.34, 0.15, '#8ede52');
  greenLeaf(g, 0.5, 0.46, 0.42, 0.06, 0.15, '#8ede52');
}

const PAINT = Object.create(null);
for (const m of MATERIALS) {
  for (const kind of Object.keys(TOOL_KINDS)) {
    if (m.tools && m.tools[kind]) PAINT[m.id + '_' + kind] = (g) => paintTool(g, m, kind, TOOL_FIT);
  }
  for (const piece of PIECES) {
    if (m.armour) PAINT[m.id + '_' + piece] = (g) => ARMOUR_PAINT[piece](g, m);
  }
  if (m.item) PAINT[m.item] = (g) => (m.finish === 'gem' ? paintGem : paintIngot)(g, m);
}
PAINT.stick = paintStick;
PAINT.firework = (g) => {
  capsule(g, 0.24, 0.9, 0.5, 0.56, 0.06, '#a9713f');
  shape(g, (c) => { c.moveTo(0.34, 0.5); c.lineTo(0.62, 0.22); c.lineTo(0.78, 0.38); c.lineTo(0.5, 0.66); c.closePath(); }, '#e8453c');
  stroke(g, (c) => { c.moveTo(0.48, 0.38); c.lineTo(0.64, 0.54); }, '#ffd23f', 0.07);
  shape(g, (c) => { c.moveTo(0.62, 0.22); c.lineTo(0.86, 0.14); c.lineTo(0.78, 0.38); c.closePath(); }, '#5cc8ff');
  sparkle(g, 0.22, 0.24, 0.13);
  sparkle(g, 0.8, 0.72, 0.09);
};
PAINT.heart_crystal = paintHeartCrystal;
PAINT.apple = paintApple;
PAINT.bread = paintBread;
PAINT.stew = paintStew;
PAINT.boat = paintBoat;
PAINT.fishing_rod = (g) => {
  const pole = (c) => { c.moveTo(0.15, 0.87); c.lineTo(0.79, 0.12); };
  stroke(g, (c) => { c.moveTo(0.79, 0.12); c.quadraticCurveTo(0.96, 0.36, 0.81, 0.66); }, OUTLINE, 0.04);
  stroke(g, pole, OUTLINE, 0.165);
  stroke(g, pole, '#9a6433', 0.085);
  stroke(g, (c) => { c.moveTo(0.17, 0.835); c.lineTo(0.77, 0.13); }, '#d6a062', 0.028);
  const butt = (c) => { c.moveTo(0.15, 0.87); c.lineTo(0.31, 0.68); };
  stroke(g, butt, OUTLINE, 0.19);
  stroke(g, butt, '#b23a30', 0.11);
  stroke(g, (c) => { c.moveTo(0.13, 0.82); c.lineTo(0.2, 0.89); c.moveTo(0.2, 0.74); c.lineTo(0.28, 0.81); c.moveTo(0.27, 0.66); c.lineTo(0.35, 0.73); }, '#f2d29a', 0.026);
  // The reel, under the pole.
  shape(g, (c) => oval(c, 0.47, 0.65, 0.11, 0.11), '#bcc9da', 0.055);
  shape(g, (c) => oval(c, 0.47, 0.65, 0.04, 0.04), '#5f6e86', 0.022);
  shape(g, (c) => oval(c, 0.81, 0.75, 0.115, 0.125), '#ffffff', 0.055);
  shape(g, (c) => { c.ellipse(0.81, 0.75, 0.115, 0.125, 0, Math.PI, Math.PI * 2); c.closePath(); }, '#e8453c', 0.03);
  shape(g, (c) => oval(c, 0.77, 0.69, 0.03, 0.024, -0.6), '#ffd5d0', 0);
};
PAINT.fish = (g) => paintFish(g, '#d5e3ee', '#9fb6c9');
PAINT.cooked_fish = (g) => {
  paintFish(g, '#d08a44', '#a65f28');
  for (const x of [0.4, 0.52, 0.64]) stroke(g, (c) => { c.moveTo(x, 0.4); c.lineTo(x - 0.07, 0.62); }, '#6e3c18', 0.035);
};
PAINT.carrot = paintCarrot;
PAINT.wheat = paintWheat;
PAINT.berries = paintBerries;
PAINT.pumpkin = paintPumpkin;
PAINT.soup = paintSoup;
PAINT.pie = paintPie;
PAINT.sapling = paintSapling;
for (const id of WOODS.slice(1)) {
  const { conifer, frond, leaf, lit, bark } = ART[id].leaf;
  PAINT['sapling_' + id] = (g) => {
    shape(g, (c) => { c.moveTo(0.18, 0.93); c.quadraticCurveTo(0.24, 0.72, 0.5, 0.72); c.quadraticCurveTo(0.76, 0.72, 0.82, 0.93); c.closePath(); }, '#8b5a2b');
    capsule(g, 0.5, 0.76, 0.5, conifer ? 0.56 : 0.4, 0.07, bark);
    if (conifer) {
      for (const [y, half, color] of [[0.64, 0.34, leaf], [0.48, 0.28, lit], [0.32, 0.2, leaf]]) {
        shape(g, (c) => { c.moveTo(0.5, y - 0.28); c.lineTo(0.5 + half, y); c.lineTo(0.5 - half, y); c.closePath(); }, color);
      }
    } else if (frond) {
      for (const [dx, dy, turn, color] of [[-0.2, 0.42, -0.5, leaf], [0.2, 0.42, 0.5, leaf], [-0.13, 0.26, 0.7, lit], [0.13, 0.26, -0.7, lit]]) {
        shape(g, (c) => oval(c, 0.5 + dx, dy, 0.22, 0.08, turn), color);
      }
    } else {
      for (const [x, y, r, color] of [[0.34, 0.42, 0.18, leaf], [0.66, 0.42, 0.18, leaf], [0.5, 0.27, 0.2, lit]]) {
        shape(g, (c) => oval(c, x, y, r, r), color);
      }
    }
  };
}
for (const [id, picture] of [['carrot', paintCarrot], ['wheat', paintWheat], ['berry', paintBerries], ['pumpkin', paintPumpkin]]) {
  PAINT['seed_' + id] = (g) => paintPacket(g, picture);
}
PAINT.bucket_milk = (g) => {
  paintBucket(g, '#fdfdf6');
  shape(g, (c) => oval(c, 0.38, 0.385, 0.08, 0.03), '#ffffff', 0);
};
PAINT.egg = (g) => {
  part(g, egg, { dark: '#b08457', shade: '#dcb88a', base: '#f4dab4', light: '#fff1d8', shine: '#ffffff' }, { at: [0.5, 0.56, 0.38], lip: 0.035 });
  shape(g, (c) => oval(c, 0.35, 0.38, 0.055, 0.095, 0.55), '#ffffff', 0);
  for (const [x, y] of [[0.62, 0.66], [0.55, 0.77], [0.68, 0.54]]) shape(g, (c) => oval(c, x, y, 0.022, 0.018), '#c99e72', 0);
};
PAINT.cooked_egg = (g) => {
  shape(g, (c) => {
    c.moveTo(0.14, 0.56);
    c.bezierCurveTo(0.06, 0.28, 0.4, 0.2, 0.56, 0.24);
    c.bezierCurveTo(0.86, 0.22, 0.98, 0.52, 0.86, 0.68);
    c.bezierCurveTo(0.74, 0.92, 0.44, 0.76, 0.3, 0.82);
    c.bezierCurveTo(0.12, 0.84, 0.16, 0.66, 0.14, 0.56);
  }, '#fffaf0');
  shape(g, (c) => oval(c, 0.52, 0.52, 0.17, 0.15), '#ffbe2e');
  shape(g, (c) => oval(c, 0.46, 0.47, 0.045, 0.035), '#ffe9a0', 0.001);
};
PAINT.wool = (g) => {
  const puffs = [[0.27, 0.6, 0.2], [0.44, 0.35, 0.21], [0.7, 0.42, 0.2], [0.7, 0.67, 0.19], [0.46, 0.7, 0.2], [0.5, 0.52, 0.2]];
  const fleece = { dark: '#c4b29c', shade: '#ddcfbc', base: '#f7efe2', light: '#fffdf8', shine: '#ffffff' };
  for (const [x, y, r] of puffs) stroke(g, (c) => oval(c, x, y, r, r), OUTLINE, 0.1);
  for (const [x, y, r] of puffs) part(g, (c) => oval(c, x, y, r, r), fleece, { at: [x, y, r], lip: 0.022, edge: 0 });
  // Little curls in the fleece.
  for (const [x, y] of [[0.36, 0.56], [0.6, 0.4], [0.62, 0.66], [0.42, 0.74]]) {
    stroke(g, (c) => c.arc(x, y, 0.055, 0.3, Math.PI * 1.55), '#c4b29c', 0.028);
  }
};

function egg(c) {
  c.moveTo(0.5, 0.12);
  c.bezierCurveTo(0.74, 0.12, 0.84, 0.5, 0.82, 0.62);
  c.bezierCurveTo(0.8, 0.96, 0.2, 0.96, 0.18, 0.62);
  c.bezierCurveTo(0.16, 0.5, 0.26, 0.12, 0.5, 0.12);
  c.closePath();
}

PAINT.bucket = (g) => paintBucket(g, null);
PAINT.bucket_water = (g) => {
  paintBucket(g, '#3a9be0');
  stroke(g, (c) => { c.moveTo(0.27, 0.39); c.quadraticCurveTo(0.38, 0.34, 0.5, 0.39); c.quadraticCurveTo(0.6, 0.44, 0.72, 0.39); }, '#c4f0ff', 0.04);
  shape(g, (c) => {
    c.moveTo(0.78, 0.5);
    c.quadraticCurveTo(0.91, 0.67, 0.83, 0.72);
    c.bezierCurveTo(0.72, 0.76, 0.7, 0.63, 0.78, 0.5);
  }, '#6cc6f2', 0.035);
};

/**
 * A back wall item is a piece of room wall (posts, rail and skirting board), so
 * it cannot be taken for the block it is made from.
 */
/** A run of fence with an end post each side, standing on a bit of grass. */
function paintBackFence(g, wood) {
  const { tones } = ART[wood];
  const piece = (x, y, w, h, color) => shape(g, (c) => { c.rect(x, y, w, h); }, color, 0.035);
  for (const y of [0.34, 0.58]) piece(0.1, y, 0.8, 0.11, tones.base);
  for (const x of [0.06, 0.43, 0.8]) {
    piece(x, 0.2, 0.14, 0.64, tones.shade);
    piece(x + 0.015, 0.13, 0.11, 0.09, tones.light);
  }
  piece(0.02, 0.82, 0.96, 0.1, '#6fbf45');
}

function paintWall(g, kind) {
  // The posts, rail and skirting are wood: oak except in another wood's room.
  const boards = kind === 'wood' || kind in ART;
  const { tones, piece } = ART[kind] || ART.oak;
  const { post, rail, skirt } = kind in ART && kind !== 'oak' ? { post: tones.shade, rail: tones.base, skirt: tones.light } : ART.oak.piece;
  const [face, seam] = boards ? [piece?.face || ART[kind]?.wall[1] || ART.oak.piece.face, piece?.seam || ART[kind]?.wall[2] || ART.oak.piece.seam] : {
    stone: ['#848c9c', '#4a505e'], brick: ['#a8503f', '#5a2a22'],
    glass: ['#b9e2f7', '#5c86a4'], sand: ['#c7ac68', '#86703c'], dirt: ['#7a5436', '#4a3020'],
    plaster: ['#e8dcbc', '#b49c70'], screen: ['#f7efd6', '#8a5e3c'], timber: ['#e0d2ae', '#6d432a'], moon: ['#e0d2ae', '#6d432a'],
  }[kind];
  const bar = (x, y, w, h, color) => {
    shape(g, (c) => { c.rect(x, y, w, h); }, color, 0.035);
  };
  g.fillStyle = face;
  g.fillRect(0.14, 0.14, 0.72, 0.62);
  g.strokeStyle = seam;
  g.lineWidth = 0.04;
  g.beginPath();
  const seg = (x0, y0, x1, y1) => { g.moveTo(x0, y0); g.lineTo(x1, y1); };
  if (boards) {
    for (const x of [0.36, 0.5, 0.64]) seg(x, 0.14, x, 0.76);
  } else if (kind === 'stone' || kind === 'brick') {
    const rows = kind === 'stone' ? [0.45] : [0.3, 0.45, 0.6];
    for (const y of rows) seg(0.14, y, 0.86, y);
    [0.14, ...rows].forEach((y, i) => {
      for (const x of i % 2 ? [0.36, 0.64] : [0.5]) seg(x, y, x, rows[i] || 0.76);
    });
  } else if (kind === 'screen') {
    for (const x of [0.36, 0.5, 0.64]) seg(x, 0.14, x, 0.76);
    for (const y of [0.34, 0.54]) seg(0.14, y, 0.86, y);
  } else if (kind === 'sand') {
    for (const y of [0.34, 0.55]) seg(0.14, y, 0.86, y);
  }
  g.stroke();
  if (kind === 'dirt') {
    g.fillStyle = seam;
    for (const [x, y] of [[0.3, 0.3], [0.62, 0.25], [0.5, 0.48], [0.72, 0.56], [0.28, 0.62], [0.55, 0.66]]) {
      g.fillRect(x, y, 0.08, 0.07);
    }
  } else if (kind === 'glass') {
    stroke(g, (c) => { c.moveTo(0.3, 0.45); c.lineTo(0.5, 0.25); c.moveTo(0.36, 0.6); c.lineTo(0.66, 0.3); }, '#ffffff', 0.06);
  }
  if (kind === 'timber') bar(0.43, 0.14, 0.14, 0.62, '#7a4a2c');
  if (kind === 'moon') {
    shape(g, (c) => { c.arc(0.5, 0.45, 0.25, 0, Math.PI * 2); }, '#a8cbd6', 0.06);
    stroke(g, (c) => { c.moveTo(0.5, 0.2); c.lineTo(0.5, 0.7); c.moveTo(0.25, 0.45); c.lineTo(0.75, 0.45); }, '#6d432a', 0.045);
  }
  bar(0.06, 0.08, 0.12, 0.84, post);
  bar(0.82, 0.08, 0.12, 0.84, post);
  bar(0.18, 0.08, 0.64, 0.09, rail);
  bar(0.18, 0.74, 0.64, 0.16, skirt);
}
for (const k of ['wood', 'stone', 'brick', 'glass', 'sand', 'dirt', ...WOODS.slice(1), 'plaster', 'screen', 'timber', 'moon']) PAINT['wall_' + k] = (g) => paintWall(g, k);
for (const w of WOODS) PAINT[w === 'oak' ? 'wall_fence' : 'wall_fence_' + w] = (g) => paintBackFence(g, w);

PAINT.grapple_hook = (g) => {
  stroke(g, (c) => { c.moveTo(0.14, 0.88); c.bezierCurveTo(0.02, 0.5, 0.52, 0.9, 0.5, 0.5); }, '#8a5c30', 0.12);
  stroke(g, (c) => { c.moveTo(0.14, 0.88); c.bezierCurveTo(0.02, 0.5, 0.52, 0.9, 0.5, 0.5); }, '#d8b074', 0.055);
  const claws = (c) => {
    c.moveTo(0.5, 0.5); c.lineTo(0.72, 0.26);
    c.moveTo(0.72, 0.26); c.quadraticCurveTo(0.56, 0.02, 0.36, 0.18);
    c.moveTo(0.72, 0.26); c.quadraticCurveTo(0.98, 0.42, 0.8, 0.62);
    c.moveTo(0.72, 0.26); c.quadraticCurveTo(0.96, 0.1, 0.9, 0.08);
  };
  stroke(g, claws, '#2b3240', 0.17);
  stroke(g, claws, '#cfdae6', 0.085);
};
// The two gadgets are armor shapes in colors of their own.
const GLOW = { finish: 'metal', trim: '#2b6f6a', dark: '#175c58', shade: '#23867f', base: '#3fbfae', light: '#8fe8d6', shine: '#d9fff4' };
const CLOUD = { finish: null, trim: '#5a8fd0', dark: '#5585b4', shade: '#86b4e0', base: '#d6ecff', light: '#f4faff', shine: '#ffffff' };
PAINT.glow_helmet = (g) => {
  ARMOUR_PAINT.helmet(g, GLOW);
  shape(g, (c) => oval(c, 0.5, 0.36, 0.18, 0.17), '#ffd83a', 0.05);
  shape(g, (c) => oval(c, 0.46, 0.32, 0.065, 0.06), '#fffbe0', 0.001);
};
PAINT.cloud_boots = (g) => {
  ARMOUR_PAINT.boots(g, CLOUD);
  for (const x of [0.02, 0.4]) {
    const y = x > 0.1 ? -0.16 : 0;
    shape(g, (c) => { c.moveTo(x + 0.16, 0.56 + y); c.quadraticCurveTo(x, 0.34 + y, x, 0.22 + y); c.quadraticCurveTo(x + 0.1, 0.32 + y, x + 0.13, 0.28 + y); c.quadraticCurveTo(x + 0.17, 0.38 + y, x + 0.23, 0.35 + y); c.lineTo(x + 0.26, 0.5 + y); c.closePath(); }, '#ffffff', 0.035);
  }
};

for (const id of SPAWN_EGG_IDS) PAINT[id] = (g) => paintSpawnEgg(g, id, { shape, stroke, oval, line: OUTLINE });

export const ITEM_ART_IDS = Object.keys(PAINT);

export function hasItemArt(id) {
  return typeof id === 'string' && !!PAINT[id];
}

/** Paint item `id` into the box (x, y, s, s). False when there is no art. */
export function drawItemArt(ctx, id, x, y, s) {
  if (!hasItemArt(id)) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  PAINT[id](ctx);
  ctx.restore();
  return true;
}

const OTHER_GRIPS = {
  stick: { gx: 0.29, gy: 0.71 },
  apple: { gx: 0.5, gy: 0.88 },
  bread: { gx: 0.5, gy: 0.82 },
  carrot: { gx: 0.36, gy: 0.64 },
  soup: { gx: 0.5, gy: 0.9 },
  pie: { gx: 0.5, gy: 0.86 },
  stew: { gx: 0.5, gy: 0.9 },
  boat: { gx: 0.5, gy: 0.68 },
  fishing_rod: { gx: 0.22, gy: 0.8 },
  fish: { gx: 0.25, gy: 0.55 },
  cooked_fish: { gx: 0.25, gy: 0.55 },
  bucket: { gx: 0.5, gy: 0.12 },
  bucket_water: { gx: 0.5, gy: 0.12 },
  bucket_milk: { gx: 0.5, gy: 0.12 },
};

function isToolId(id) {
  if (typeof id !== 'string') return false;
  const [mat, kind] = id.split('_');
  return !!(materialById(mat)?.tools?.[kind]);
}

/** Point of the icon that sits in the hand, normalised to the 1x1 box. */
export function itemGrip(id) {
  if (isToolId(id)) {
    const k = TOOL_GRIP_U * TOOL_FIT * Math.SQRT1_2;
    return { gx: 0.5 + k, gy: 0.5 - k };
  }
  const g = OTHER_GRIPS[id];
  return g ? { gx: g.gx, gy: g.gy } : { gx: 0.5, gy: 0.84 };
}

/** Canvas angle of the icon's handle-to-head axis, so swings can aim it. */
export function itemRest(id) {
  return isToolId(id) || id === 'stick' ? -Math.PI / 4 : -Math.PI / 2;
}

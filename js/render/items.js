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
import { SPAWN_EGG_IDS } from '../content/spawneggs.js';

const OUTLINE = '#3a2418';
const LINE = 0.042;

/** Where the hand holds a tool, along the handle axis. */
const TOOL_GRIP_U = -0.36;
/** Margin so outlines and blade curves never clip at the box edge. */
const TOOL_FIT = 0.93;

export const TIERS = {
  wood:  { light: '#e8bd7c', base: '#c08a4a', shade: '#8d5d2c', bind: '#6d4324' },
  stone: { light: '#c9d0da', base: '#939cab', shade: '#646e80', bind: '#8a5a32' },
  iron:  { light: '#ffffff', base: '#d3dde9', shade: '#8fa0b6', bind: '#3d4a63' },
  gold:  { light: '#fff6b0', base: '#ffcb2e', shade: '#d98f10', bind: '#c9402f' },
};

const METALS = {
  iron_ingot:   { light: '#ffffff', base: '#cfdae6', shade: '#8798ae' },
  gold_ingot:   { light: '#fff3a0', base: '#ffc928', shade: '#cf8a0c' },
  copper_ingot: { light: '#ffc59a', base: '#e2804a', shade: '#a84d24' },
};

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

function capsule(g, x0, y0, x1, y1, width, color) {
  stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, OUTLINE, width + LINE * 1.6);
  stroke(g, (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); }, color, width);
}

function oval(c, x, y, rx, ry, rot) {
  c.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0));
  c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}

function sparkle(g, x, y, r) {
  shape(g, (c) => {
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y);
    c.quadraticCurveTo(x, y, x, y - r);
  }, '#ffffff', 0);
}

// ─── Tools ──────────────────────────────────────────────────────────────────

function handle(g, from, to) {
  capsule(g, from, 0, to, 0, 0.095, '#a9713f');
  stroke(g, (c) => { c.moveTo(from, -0.02); c.lineTo(to, -0.02); }, '#d29a5c', 0.028);
}

function binding(g, u, color) {
  shape(g, (c) => c.rect(u - 0.055, -0.072, 0.11, 0.144), color, 0.03);
}

function paintPick(g, t, tier) {
  handle(g, -0.56, 0.3);
  const rough = tier === 'stone';
  const head = (c) => {
    c.moveTo(0.06, -0.45);
    c.quadraticCurveTo(0.4, -0.3, 0.47, 0);
    c.quadraticCurveTo(0.4, 0.3, 0.06, 0.45);
    if (rough) { c.lineTo(0.14, 0.27); c.lineTo(0.22, 0.14); } else c.quadraticCurveTo(0.22, 0.24, 0.25, 0.09);
    c.lineTo(0.22, 0);
    if (rough) { c.lineTo(0.22, -0.14); c.lineTo(0.14, -0.27); } else { c.lineTo(0.25, -0.09); c.quadraticCurveTo(0.22, -0.24, 0.06, -0.45); }
    c.closePath();
  };
  shape(g, head, t.base);
  stroke(g, (c) => { c.moveTo(0.16, -0.34); c.quadraticCurveTo(0.36, -0.22, 0.405, -0.02); }, t.light, 0.045);
  stroke(g, (c) => { c.moveTo(0.3, 0.13); c.quadraticCurveTo(0.27, 0.24, 0.17, 0.33); }, t.shade, 0.045);
  binding(g, 0.29, t.bind);
}

function paintAxe(g, t, tier) {
  handle(g, -0.56, 0.42);
  const rough = tier === 'stone';
  const head = (c) => {
    c.moveTo(0.18, -0.03);
    c.quadraticCurveTo(0.14, -0.2, 0.02, -0.29);
    if (rough) { c.lineTo(0.13, -0.43); c.lineTo(0.27, -0.42); c.lineTo(0.4, -0.29); } else c.bezierCurveTo(0.16, -0.5, 0.38, -0.42, 0.46, -0.2);
    c.quadraticCurveTo(0.4, -0.13, 0.42, -0.03);
    c.lineTo(0.41, 0.09);
    c.lineTo(0.2, 0.09);
    c.closePath();
  };
  shape(g, head, t.base);
  stroke(g, (c) => { c.moveTo(0.08, -0.3); c.bezierCurveTo(0.18, -0.43, 0.33, -0.38, 0.4, -0.22); }, t.light, 0.05);
  stroke(g, (c) => { c.moveTo(0.23, 0.045); c.lineTo(0.37, 0.045); }, t.shade, 0.045);
  binding(g, 0.3, t.bind);
}

function paintShovel(g, t, tier) {
  capsule(g, -0.565, -0.08, -0.565, 0.08, 0.065, '#a9713f');
  handle(g, -0.56, 0.14);
  const rough = tier === 'stone';
  const blade = (c) => {
    c.moveTo(0.08, -0.09);
    c.lineTo(0.17, -0.19);
    if (rough) { c.lineTo(0.4, -0.2); c.lineTo(0.54, -0.11); c.lineTo(0.6, 0.02); c.lineTo(0.5, 0.15); c.lineTo(0.38, 0.2); } else {
      c.lineTo(0.36, -0.19);
      c.quadraticCurveTo(0.55, -0.15, 0.64, 0);
      c.quadraticCurveTo(0.55, 0.15, 0.36, 0.19);
    }
    c.lineTo(0.17, 0.19);
    c.lineTo(0.08, 0.09);
    c.closePath();
  };
  shape(g, blade, t.base);
  stroke(g, (c) => { c.moveTo(0.19, -0.125); c.lineTo(0.42, -0.125); }, t.light, 0.05);
  stroke(g, (c) => { c.moveTo(0.19, 0.125); c.lineTo(0.4, 0.125); }, t.shade, 0.05);
  stroke(g, (c) => { c.moveTo(0.14, 0); c.lineTo(0.36, 0); }, t.shade, 0.04);
  binding(g, 0.09, t.bind);
}

function paintSword(g, t, tier) {
  capsule(g, -0.53, 0, -0.29, 0, 0.09, t.bind);
  stroke(g, (c) => {
    for (let u = -0.49; u < -0.3; u += 0.07) { c.moveTo(u, -0.042); c.lineTo(u + 0.025, 0.042); }
  }, 'rgba(255,240,210,0.45)', 0.018);
  const w = tier === 'wood' ? 0.1 : 0.092;
  shape(g, (c) => {
    c.moveTo(-0.24, -w);
    c.lineTo(0.48, -w);
    if (tier === 'wood') c.quadraticCurveTo(0.66, -0.05, 0.65, 0);
    if (tier === 'wood') c.quadraticCurveTo(0.66, 0.05, 0.48, w);
    else { c.lineTo(0.68, 0); c.lineTo(0.48, w); }
    c.lineTo(-0.24, w);
    c.closePath();
  }, t.base);
  stroke(g, (c) => { c.moveTo(-0.17, -0.042); c.lineTo(0.5, -0.042); }, t.light, 0.04);
  stroke(g, (c) => { c.moveTo(-0.17, 0.042); c.lineTo(0.5, 0.042); }, t.shade, 0.036);
  // Cross guard and pommel are tinted by tier so swords differ at a glance.
  capsule(g, -0.265, -0.2, -0.265, 0.2, 0.085, tier === 'iron' ? '#5a78b8' : t.shade);
  shape(g, (c) => oval(c, -0.575, 0, 0.066, 0.066), tier === 'iron' ? '#5a78b8' : t.base);
}

const TOOL_PAINT = { pick: paintPick, axe: paintAxe, shovel: paintShovel, sword: paintSword };

function paintTool(g, tier, kind) {
  g.translate(0.5, 0.5);
  g.rotate(-Math.PI / 4);
  g.scale(TOOL_FIT, TOOL_FIT);
  const t = TIERS[tier];
  TOOL_PAINT[kind](g, t, tier);
  if (tier === 'wood') {
    stroke(g, (c) => {
      if (kind === 'sword') { c.moveTo(0.02, 0.005); c.quadraticCurveTo(0.2, -0.02, 0.34, 0.008); }
      else if (kind === 'pick') { c.moveTo(0.33, -0.1); c.quadraticCurveTo(0.37, 0, 0.33, 0.12); }
      else if (kind === 'axe') { c.moveTo(0.12, -0.3); c.quadraticCurveTo(0.26, -0.29, 0.31, -0.17); }
      else { c.moveTo(0.22, -0.055); c.quadraticCurveTo(0.34, -0.09, 0.46, -0.04); }
    }, t.shade, 0.026);
  } else if (tier === 'stone') {
    const spots = { pick: [[0.34, -0.14], [0.37, 0.07]], axe: [[0.18, -0.28], [0.32, -0.2]], shovel: [[0.3, -0.06], [0.45, 0.04]], sword: [[0.1, 0.01], [0.33, -0.005]] }[kind];
    for (const [u, v] of spots) shape(g, (c) => oval(c, u, v, 0.032, 0.024), t.shade, 0);
  }
  if (tier === 'gold' || tier === 'iron') {
    const at = { pick: [0.33, -0.18], axe: [0.24, -0.32], shovel: [0.44, -0.08], sword: [0.36, -0.05] }[kind];
    sparkle(g, at[0], at[1], tier === 'gold' ? 0.1 : 0.075);
    if (tier === 'gold') sparkle(g, at[0] - 0.3, at[1] - 0.04, 0.055);
  }
}

// ─── Food, materials, gear ──────────────────────────────────────────────────

function paintFish(g, body, fin) {
  shape(g, (c) => { c.moveTo(0.3, 0.52); c.lineTo(0.08, 0.3); c.lineTo(0.14, 0.52); c.lineTo(0.08, 0.74); c.closePath(); }, fin);
  shape(g, (c) => { c.moveTo(0.42, 0.34); c.quadraticCurveTo(0.54, 0.14, 0.68, 0.34); c.closePath(); }, fin);
  shape(g, (c) => oval(c, 0.57, 0.52, 0.34, 0.23), body);
  shape(g, (c) => oval(c, 0.75, 0.46, 0.065, 0.065), '#ffffff', 0.025);
  shape(g, (c) => oval(c, 0.765, 0.46, 0.035, 0.035), OUTLINE, 0);
}

function paintStick(g) {
  capsule(g, 0.2, 0.8, 0.79, 0.22, 0.1, '#a9713f');
  capsule(g, 0.52, 0.49, 0.53, 0.29, 0.055, '#a9713f');
  stroke(g, (c) => { c.moveTo(0.2, 0.775); c.lineTo(0.76, 0.225); }, '#d29a5c', 0.03);
  stroke(g, (c) => { c.moveTo(0.36, 0.66); c.lineTo(0.47, 0.55); }, '#7c5028', 0.022);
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
  shape(g, body, '#e8453c');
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
  }, '#dd9c48');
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
  }, '#c4713c');
  stroke(g, (c) => { c.moveTo(0.19, 0.67); c.quadraticCurveTo(0.3, 0.83, 0.48, 0.84); }, '#e39a5e', 0.055);
  stroke(g, (c) => { c.moveTo(0.82, 0.65); c.quadraticCurveTo(0.76, 0.76, 0.68, 0.81); }, '#8d4b25', 0.055);
  shape(g, (c) => oval(c, 0.5, 0.54, 0.42, 0.14), '#e0a064');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.34, 0.095), '#a85a2a', 0);
  shape(g, (c) => oval(c, 0.36, 0.55, 0.075, 0.05), '#ff9a3c', 0.022);
  shape(g, (c) => oval(c, 0.56, 0.52, 0.085, 0.052), '#f3dc9a', 0.022);
  shape(g, (c) => oval(c, 0.69, 0.57, 0.055, 0.038), '#6cc04a', 0.022);
}

function paintIngot(g, m) {
  shape(g, (c) => { c.moveTo(0.07, 0.62); c.lineTo(0.27, 0.35); c.lineTo(0.79, 0.35); c.lineTo(0.63, 0.62); c.closePath(); }, m.light);
  shape(g, (c) => { c.moveTo(0.07, 0.62); c.lineTo(0.63, 0.62); c.lineTo(0.6, 0.83); c.lineTo(0.11, 0.83); c.closePath(); }, m.base);
  shape(g, (c) => { c.moveTo(0.63, 0.62); c.lineTo(0.79, 0.35); c.lineTo(0.93, 0.55); c.lineTo(0.6, 0.83); c.closePath(); }, m.shade);
  stroke(g, (c) => { c.moveTo(0.24, 0.55); c.lineTo(0.34, 0.42); c.lineTo(0.66, 0.42); c.lineTo(0.58, 0.55); c.closePath(); }, m.base, 0.03);
  sparkle(g, 0.33, 0.4, 0.1);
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

function paintBucket(g, water) {
  stroke(g, (c) => { c.moveTo(0.19, 0.38); c.bezierCurveTo(0.2, 0.02, 0.8, 0.02, 0.81, 0.38); }, OUTLINE, 0.085);
  stroke(g, (c) => { c.moveTo(0.19, 0.38); c.bezierCurveTo(0.2, 0.02, 0.8, 0.02, 0.81, 0.38); }, '#aebccd', 0.042);
  shape(g, (c) => {
    c.moveTo(0.15, 0.38);
    c.lineTo(0.27, 0.86);
    c.quadraticCurveTo(0.5, 0.96, 0.73, 0.86);
    c.lineTo(0.85, 0.38);
    c.closePath();
  }, '#c4d0de');
  stroke(g, (c) => { c.moveTo(0.27, 0.5); c.lineTo(0.34, 0.81); }, '#f2f7fc', 0.065);
  stroke(g, (c) => { c.moveTo(0.73, 0.5); c.lineTo(0.66, 0.83); }, '#8798ae', 0.065);
  stroke(g, (c) => { c.moveTo(0.23, 0.69); c.quadraticCurveTo(0.5, 0.77, 0.77, 0.69); }, '#8798ae', 0.035);
  shape(g, (c) => oval(c, 0.5, 0.38, 0.35, 0.115), water ? '#3a9be0' : '#66768e');
  if (water) {
    stroke(g, (c) => { c.moveTo(0.28, 0.37); c.quadraticCurveTo(0.38, 0.32, 0.5, 0.37); c.quadraticCurveTo(0.6, 0.42, 0.7, 0.37); }, '#a8e4fb', 0.035);
    shape(g, (c) => {
      c.moveTo(0.73, 0.46);
      c.quadraticCurveTo(0.84, 0.6, 0.77, 0.65);
      c.bezierCurveTo(0.68, 0.68, 0.66, 0.57, 0.73, 0.46);
    }, '#6cc6f2', 0.025);
  }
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
  }, '#ff8c1f');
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
    shape(g, (c) => oval(c, x, y, 0.2, 0.2), '#7446d8');
    shape(g, (c) => oval(c, x - 0.07, y - 0.07, 0.06, 0.05), '#d3bcff', 0);
  }
}

function paintPumpkin(g) {
  for (const [x, rx] of [[0.29, 0.22], [0.71, 0.22], [0.5, 0.26]]) shape(g, (c) => oval(c, x, 0.6, rx, 0.31), '#f5871c');
  shape(g, (c) => oval(c, 0.41, 0.48, 0.055, 0.11, 0.4), '#ffbe5a', 0);
  capsule(g, 0.5, 0.3, 0.6, 0.12, 0.09, '#6f8a2c');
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
  }, '#4f86c6');
  stroke(g, (c) => { c.moveTo(0.19, 0.67); c.quadraticCurveTo(0.3, 0.83, 0.48, 0.84); }, '#86b6ea', 0.055);
  shape(g, (c) => oval(c, 0.5, 0.54, 0.42, 0.14), '#cfe4fa');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.34, 0.095), '#f08a24', 0);
  for (const [x, y] of [[0.36, 0.55], [0.57, 0.52], [0.68, 0.57]]) shape(g, (c) => oval(c, x, y, 0.065, 0.042), '#ffb45c', 0.022);
  greenLeaf(g, 0.47, 0.57, 0.62, 0.45, 0.05);
}

function paintPie(g) {
  shape(g, (c) => { c.moveTo(0.06, 0.56); c.lineTo(0.14, 0.82); c.quadraticCurveTo(0.5, 0.94, 0.86, 0.82); c.lineTo(0.94, 0.56); c.closePath(); }, '#d99a48');
  shape(g, (c) => oval(c, 0.5, 0.55, 0.44, 0.22), '#f0b862');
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
  shape(g, heart, '#ff4f8f');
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
for (const tier of Object.keys(TIERS)) {
  for (const kind of Object.keys(TOOL_PAINT)) PAINT[tier + '_' + kind] = (g) => paintTool(g, tier, kind);
}
for (const id of Object.keys(METALS)) PAINT[id] = (g) => paintIngot(g, METALS[id]);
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
  capsule(g, 0.16, 0.86, 0.78, 0.14, 0.075, '#a9713f');
  capsule(g, 0.16, 0.86, 0.3, 0.7, 0.1, '#7c5028');
  stroke(g, (c) => { c.moveTo(0.78, 0.14); c.quadraticCurveTo(0.93, 0.38, 0.8, 0.66); }, OUTLINE, 0.035);
  shape(g, (c) => oval(c, 0.8, 0.74, 0.1, 0.11), '#ffffff');
  shape(g, (c) => { c.arc(0.8, 0.74, 0.1, Math.PI, Math.PI * 2); c.closePath(); }, '#e8453c');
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
for (const [id, needles, lit, bark] of [['pine', '#6a9030', '#96bc48', '#b4582a'], ['spruce', '#1f5652', '#33786e', '#48301f']]) {
  PAINT['sapling_' + id] = (g) => {
    shape(g, (c) => { c.moveTo(0.18, 0.93); c.quadraticCurveTo(0.24, 0.72, 0.5, 0.72); c.quadraticCurveTo(0.76, 0.72, 0.82, 0.93); c.closePath(); }, '#8b5a2b');
    capsule(g, 0.5, 0.76, 0.5, 0.56, 0.07, bark);
    for (const [y, half, color] of [[0.64, 0.34, needles], [0.48, 0.28, lit], [0.32, 0.2, needles]]) {
      shape(g, (c) => { c.moveTo(0.5, y - 0.28); c.lineTo(0.5 + half, y); c.lineTo(0.5 - half, y); c.closePath(); }, color);
    }
  };
}
for (const [id, picture] of [['carrot', paintCarrot], ['wheat', paintWheat], ['berry', paintBerries], ['pumpkin', paintPumpkin]]) {
  PAINT['seed_' + id] = (g) => paintPacket(g, picture);
}
PAINT.bucket_milk = (g) => {
  paintBucket(g, false);
  shape(g, (c) => oval(c, 0.5, 0.38, 0.35, 0.115), '#fdfdf6');
};
PAINT.egg = (g) => shape(g, egg, '#f6dfbf');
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
  const puffs = [[0.3, 0.6, 0.2], [0.46, 0.4, 0.21], [0.68, 0.45, 0.2], [0.66, 0.66, 0.19], [0.46, 0.68, 0.2]];
  for (const [x, y, r] of puffs) stroke(g, (c) => oval(c, x, y, r, r), OUTLINE, 0.08);
  for (const [x, y, r] of puffs) shape(g, (c) => oval(c, x, y, r, r), '#fbf4e8', 0.001);
  stroke(g, (c) => { c.moveTo(0.32, 0.56); c.quadraticCurveTo(0.42, 0.48, 0.52, 0.56); c.moveTo(0.52, 0.68); c.quadraticCurveTo(0.62, 0.62, 0.7, 0.68); }, '#d8cbbb', 0.035);
};

function egg(c) {
  c.moveTo(0.5, 0.12);
  c.bezierCurveTo(0.74, 0.12, 0.84, 0.5, 0.82, 0.62);
  c.bezierCurveTo(0.8, 0.96, 0.2, 0.96, 0.18, 0.62);
  c.bezierCurveTo(0.16, 0.5, 0.26, 0.12, 0.5, 0.12);
  c.closePath();
}

PAINT.bucket = (g) => paintBucket(g, false);
PAINT.bucket_water = (g) => paintBucket(g, true);

/**
 * A back wall item is a piece of room wall (posts, rail and skirting board), so
 * it cannot be taken for the block it is made from.
 */
function paintWall(g, kind) {
  // The posts, rail and skirting are wood: oak except in a pine or spruce room.
  const [post, rail, skirt] = { pine: ['#9c4722', '#c96430', '#e8894a'], spruce: ['#4a332c', '#66493d', '#866858'] }[kind]
    || ['#8a5c30', '#a8763f', '#d9a865'];
  const boards = kind === 'wood' || kind === 'pine' || kind === 'spruce';
  const [face, seam] = {
    pine: ['#b05a2c', '#63280f'], spruce: ['#584036', '#2a1b16'],
    wood: ['#9a7446', '#5a3d20'], stone: ['#848c9c', '#4a505e'], brick: ['#a8503f', '#5a2a22'],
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
for (const k of ['wood', 'stone', 'brick', 'glass', 'sand', 'dirt', 'pine', 'spruce', 'plaster', 'screen', 'timber', 'moon']) PAINT['wall_' + k] = (g) => paintWall(g, k);

function paintArmour(g, piece, m) {
  if (piece === 'helmet') {
    shape(g, (c) => { c.moveTo(0.12, 0.74); c.bezierCurveTo(0.08, 0.06, 0.92, 0.06, 0.88, 0.74); c.lineTo(0.64, 0.74); c.lineTo(0.62, 0.62); c.quadraticCurveTo(0.5, 0.57, 0.38, 0.62); c.lineTo(0.36, 0.74); c.closePath(); }, m.base);
    stroke(g, (c) => { c.moveTo(0.16, 0.56); c.quadraticCurveTo(0.5, 0.45, 0.84, 0.56); }, m.shade, 0.07);
    stroke(g, (c) => { c.moveTo(0.5, 0.21); c.lineTo(0.5, 0.45); }, m.shade, 0.07);
    stroke(g, (c) => { c.moveTo(0.23, 0.5); c.quadraticCurveTo(0.27, 0.3, 0.4, 0.26); }, m.light, 0.07);
  } else if (piece === 'chestplate') {
    shape(g, (c) => { c.moveTo(0.08, 0.26); c.lineTo(0.3, 0.12); c.quadraticCurveTo(0.5, 0.34, 0.7, 0.12); c.lineTo(0.92, 0.26); c.lineTo(0.84, 0.46); c.lineTo(0.76, 0.42); c.lineTo(0.76, 0.86); c.quadraticCurveTo(0.5, 0.94, 0.24, 0.86); c.lineTo(0.24, 0.42); c.lineTo(0.16, 0.46); c.closePath(); }, m.base);
    stroke(g, (c) => { c.moveTo(0.5, 0.36); c.lineTo(0.5, 0.8); c.moveTo(0.3, 0.7); c.quadraticCurveTo(0.5, 0.78, 0.7, 0.7); }, m.shade, 0.055);
    stroke(g, (c) => { c.moveTo(0.33, 0.6); c.lineTo(0.33, 0.36); }, m.light, 0.07);
  } else if (piece === 'leggings') {
    shape(g, (c) => { c.moveTo(0.22, 0.1); c.lineTo(0.78, 0.1); c.lineTo(0.84, 0.9); c.lineTo(0.58, 0.9); c.lineTo(0.5, 0.42); c.lineTo(0.42, 0.9); c.lineTo(0.16, 0.9); c.closePath(); }, m.base);
    stroke(g, (c) => { c.moveTo(0.25, 0.24); c.lineTo(0.75, 0.24); }, m.shade, 0.07);
    for (const x of [0.29, 0.71]) shape(g, (c) => oval(c, x, 0.6, 0.085, 0.1), m.light, 0.028);
  } else {
    for (const x of [0.06, 0.52]) {
      shape(g, (c) => { c.moveTo(x + 0.06, 0.24); c.lineTo(x + 0.26, 0.24); c.lineTo(x + 0.26, 0.58); c.quadraticCurveTo(x + 0.44, 0.6, x + 0.42, 0.8); c.lineTo(x + 0.04, 0.8); c.closePath(); }, m.base);
      stroke(g, (c) => { c.moveTo(x + 0.08, 0.34); c.lineTo(x + 0.24, 0.34); }, m.shade, 0.06);
      stroke(g, (c) => { c.moveTo(x + 0.12, 0.45); c.lineTo(x + 0.12, 0.68); }, m.light, 0.05);
    }
  }
}
for (const [metal, m] of Object.entries(METALS)) {
  const tier = metal.split('_')[0];
  for (const piece of ['helmet', 'chestplate', 'leggings', 'boots']) PAINT[tier + '_' + piece] = (g) => paintArmour(g, piece, m);
}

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
PAINT.glow_helmet = (g) => {
  paintArmour(g, 'helmet', { light: '#d9fff4', base: '#3fbfae', shade: '#23867f', deep: '#175c58' });
  shape(g, (c) => oval(c, 0.5, 0.33, 0.17, 0.16), '#ffd83a', 0.045);
  shape(g, (c) => oval(c, 0.46, 0.29, 0.06, 0.055), '#fffbe0', 0.01);
};
PAINT.cloud_boots = (g) => {
  paintArmour(g, 'boots', { light: '#ffffff', base: '#d6ecff', shade: '#86b4e0', deep: '#5585b4' });
  for (const x of [0.02, 0.48]) {
    shape(g, (c) => { c.moveTo(x + 0.16, 0.54); c.quadraticCurveTo(x + 0.02, 0.3, x, 0.2); c.quadraticCurveTo(x + 0.1, 0.3, x + 0.13, 0.26); c.quadraticCurveTo(x + 0.17, 0.36, x + 0.22, 0.34); c.lineTo(x + 0.24, 0.5); c.closePath(); }, '#ffffff', 0.03);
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
  return typeof id === 'string' && /^(wood|stone|iron|gold)_(pick|axe|shovel|sword)$/.test(id);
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

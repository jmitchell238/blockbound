/**
 * Crops and tall grass, drawn like the other props: flat colour, a dark outline
 * and one highlight. Unit coordinates, soil at y = 1.
 */
import { BLOCK, WOODS, SAPLING_OF } from '../content/blocks.js';
import { ART } from './woodTones.js';
import { hasTuft } from '../interact/farming.js';

const OUTLINE = '#3a2418';
const LINE = 0.035;
const LEAF = { light: '#8ede52', base: '#4fae33', shade: '#2f7a25' };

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

function oval(g, x, y, rx, ry, rot, fill, line) {
  shape(g, (c) => c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2), fill, line);
}

/** An outlined, round-ended stalk that may bend through (cx, cy). */
function stem(g, x0, y0, x1, y1, color, width, cx, cy) {
  for (const [c, w] of [[OUTLINE, width + LINE * 1.7], [color, width]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(cx == null ? (x0 + x1) / 2 : cx, cy == null ? (y0 + y1) / 2 : cy, x1, y1);
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.stroke();
  }
}

/** A pointed leaf from (x, y) to (tx, ty), `w` wide. */
function leaf(g, x, y, tx, ty, w, fill) {
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  const d = Math.hypot(tx - x, ty - y) || 1;
  const nx = -(ty - y) / d * w;
  const ny = (tx - x) / d * w;
  shape(g, (c) => {
    c.moveTo(x, y);
    c.quadraticCurveTo(mx + nx, my + ny, tx, ty);
    c.quadraticCurveTo(mx - nx, my - ny, x, y);
  }, fill || LEAF.base, 0.028);
}

/** Turned earth, so even a new seed shows where it is. */
function mound(g) {
  shape(g, (c) => {
    c.moveTo(0.1, 1);
    c.quadraticCurveTo(0.2, 0.86, 0.5, 0.85);
    c.quadraticCurveTo(0.8, 0.86, 0.9, 1);
    c.closePath();
  }, '#7a4a24');
  g.fillStyle = '#a06c3c';
  g.fillRect(0.3, 0.89, 0.09, 0.045);
  g.fillRect(0.58, 0.9, 0.11, 0.045);
}

function sprout(g, x, h) {
  stem(g, x, 0.9, x, 0.9 - h, LEAF.base, 0.04);
  leaf(g, x, 0.92 - h, x - 0.14, 0.84 - h, 0.08, LEAF.light);
  leaf(g, x, 0.92 - h, x + 0.14, 0.82 - h, 0.08, LEAF.base);
}

function paintCarrot(g, stage) {
  mound(g);
  if (stage === 0) { sprout(g, 0.32, 0.05); sprout(g, 0.68, 0.07); return; }
  const tall = [0, 0.24, 0.42, 0.42][stage];
  const at = stage === 1 ? [0.3, 0.7] : [0.26, 0.74];
  for (const x of at) {
    const top = stage === 3 ? 0.72 : 0.88;
    for (const [dx, h] of [[-0.19, 0.8], [0.19, 0.85], [-0.03, 1.15]]) {
      leaf(g, x, top, x + dx, top - tall * h, 0.085, dx < 0 ? LEAF.light : LEAF.base);
    }
    if (stage === 3) {
      // Ripe: the orange shoulders stand well out of the ground.
      shape(g, (c) => {
        c.moveTo(x - 0.15, 0.74);
        c.quadraticCurveTo(x - 0.14, 0.66, x, 0.66);
        c.quadraticCurveTo(x + 0.14, 0.66, x + 0.15, 0.74);
        c.quadraticCurveTo(x + 0.1, 0.92, x, 1);
        c.quadraticCurveTo(x - 0.1, 0.92, x - 0.15, 0.74);
        c.closePath();
      }, '#ff8c1f');
      oval(g, x - 0.055, 0.73, 0.04, 0.035, 0, '#ffc066', 0);
      g.fillStyle = '#c45a0c';
      g.fillRect(x - 0.01, 0.82, 0.09, 0.025);
    }
  }
}

function paintWheat(g, stage) {
  mound(g);
  const gold = stage === 3;
  const h = [0.12, 0.32, 0.6, 0.66][stage];
  const stalk = gold ? '#e0b23c' : LEAF.base;
  const at = stage === 0 ? [0.3, 0.5, 0.7] : [0.18, 0.34, 0.5, 0.66, 0.82];
  at.forEach((x, i) => {
    const tip = x + (i - (at.length - 1) / 2) * 0.035;
    const top = 0.9 - h - (i % 2 ? 0 : 0.07);
    stem(g, x, 0.92, tip, top, stalk, 0.032, x, 0.6);
    if (stage === 1) leaf(g, x, 0.8, x + (i % 2 ? 0.14 : -0.14), 0.66, 0.05, LEAF.light);
    if (stage >= 2) {
      const head = gold ? '#ffd257' : '#9fd860';
      oval(g, tip, top - 0.04, 0.055, gold ? 0.13 : 0.09, (i - 2) * 0.09, head, 0.028);
      g.strokeStyle = gold ? '#b4801c' : LEAF.shade;
      g.lineWidth = 0.022;
      g.beginPath();
      for (const y of [-0.08, -0.02, 0.04]) {
        g.moveTo(tip - 0.045, top + y - 0.04);
        g.lineTo(tip, top + y - 0.01);
        g.lineTo(tip + 0.045, top + y - 0.04);
      }
      g.stroke();
    }
  });
}

function bush(g, blobs) {
  for (const [x, y, r] of blobs) oval(g, x, y, r, r * 0.92, 0, LEAF.shade, 0.04);
  for (const [x, y, r] of blobs) oval(g, x, y, r * 0.86, r * 0.78, 0, LEAF.base, 0);
  for (const [x, y, r] of blobs) oval(g, x - r * 0.3, y - r * 0.35, r * 0.32, r * 0.2, -0.6, LEAF.light, 0);
}

function paintBerry(g, stage) {
  mound(g);
  if (stage === 0) { sprout(g, 0.5, 0.11); return; }
  if (stage === 1) {
    // Low and wide, so it is not taken for a young tree.
    bush(g, [[0.26, 0.8, 0.13], [0.74, 0.8, 0.13], [0.43, 0.75, 0.15], [0.6, 0.76, 0.14]]);
    return;
  }
  bush(g, [[0.27, 0.73, 0.21], [0.73, 0.73, 0.21], [0.36, 0.5, 0.21], [0.65, 0.49, 0.21], [0.5, 0.68, 0.24]]);
  if (stage === 2) {
    // Blossom: fruit is coming.
    for (const [x, y] of [[0.3, 0.6], [0.55, 0.45], [0.72, 0.68], [0.45, 0.76]]) {
      oval(g, x, y, 0.05, 0.05, 0, '#fff6fb', 0.022);
      oval(g, x, y, 0.018, 0.018, 0, '#ffd23a', 0);
    }
    return;
  }
  for (const [x, y] of [[0.23, 0.68], [0.42, 0.46], [0.68, 0.45], [0.77, 0.72], [0.52, 0.66], [0.37, 0.8], [0.62, 0.83]]) {
    oval(g, x, y, 0.085, 0.085, 0, '#7446d8', 0.03);
    oval(g, x - 0.028, y - 0.03, 0.026, 0.022, 0, '#d3bcff', 0);
  }
}

function paintPumpkin(g, stage) {
  mound(g);
  if (stage === 0) { sprout(g, 0.5, 0.08); return; }
  stem(g, 0.08, 0.92, 0.92, 0.9, LEAF.shade, 0.045, 0.5, 0.66);
  if (stage === 1) {
    leaf(g, 0.42, 0.82, 0.14, 0.55, 0.19, LEAF.light);
    leaf(g, 0.56, 0.82, 0.88, 0.58, 0.19, LEAF.base);
    return;
  }
  if (stage === 2) {
    leaf(g, 0.3, 0.86, 0.04, 0.5, 0.2, LEAF.light);
    leaf(g, 0.66, 0.84, 0.97, 0.48, 0.2, LEAF.base);
    oval(g, 0.5, 0.78, 0.2, 0.18, 0, '#86bd3c');
    oval(g, 0.5, 0.78, 0.08, 0.175, 0, '#9fd04e', 0.022);
    stem(g, 0.5, 0.6, 0.56, 0.5, LEAF.shade, 0.05);
    return;
  }
  leaf(g, 0.22, 0.86, 0.01, 0.34, 0.2, LEAF.base);
  leaf(g, 0.78, 0.86, 0.99, 0.38, 0.18, LEAF.light);
  for (const [x, rx] of [[0.29, 0.21], [0.71, 0.21], [0.5, 0.25]]) oval(g, x, 0.68, rx, 0.3, 0, '#f5871c', 0.038);
  oval(g, 0.4, 0.55, 0.05, 0.1, 0.4, '#ffbe5a', 0);
  stem(g, 0.5, 0.4, 0.62, 0.27, '#6f8a2c', 0.08, 0.5, 0.28);
}

function paintSapling(g, stage) {
  mound(g);
  const top = [0.66, 0.5, 0.42, 0.34][stage];
  stem(g, 0.5, 0.92, 0.5, top, '#8a5a32', stage < 2 ? 0.055 : 0.1);
  if (stage === 0) {
    leaf(g, 0.5, 0.68, 0.24, 0.55, 0.12, LEAF.light);
    leaf(g, 0.5, 0.68, 0.76, 0.52, 0.12, LEAF.base);
  } else if (stage === 1) {
    for (const [x, y, c] of [[0.2, 0.6, LEAF.light], [0.8, 0.58, LEAF.base], [0.26, 0.36, LEAF.base], [0.74, 0.34, LEAF.light], [0.5, 0.22, LEAF.light]]) {
      leaf(g, 0.5, x === 0.5 ? 0.52 : y + 0.1, x, y, 0.13, c);
    }
  } else if (stage === 2) {
    bush(g, [[0.34, 0.45, 0.17], [0.66, 0.45, 0.17], [0.5, 0.3, 0.19]]);
  } else {
    bush(g, [[0.26, 0.46, 0.21], [0.74, 0.46, 0.21], [0.35, 0.24, 0.2], [0.65, 0.24, 0.2], [0.5, 0.4, 0.24]]);
  }
}

/** A young conifer: tiers of needles that widen as it grows. */
function paintConifer(g, stage, needles, lit, bark) {
  mound(g);
  const top = [0.62, 0.46, 0.3, 0.12][stage];
  stem(g, 0.5, 0.92, 0.5, top + 0.1, bark, 0.06);
  const tiers = stage + 1;
  for (let i = 0; i < tiers; i++) {
    const y = top + ((0.78 - top) * (i + 1)) / tiers;
    const half = 0.1 + (0.26 * (i + 1)) / tiers;
    g.beginPath();
    g.moveTo(0.5, y - 0.22);
    g.lineTo(0.5 + half, y);
    g.lineTo(0.5 - half, y);
    g.closePath();
    g.fillStyle = i % 2 ? needles : lit;
    g.fill();
  }
}

/** A young tree with a round head of leaves. */
function paintCrown(g, stage, leaf, lit, bark) {
  mound(g);
  const top = [0.62, 0.48, 0.34, 0.22][stage];
  stem(g, 0.5, 0.92, 0.5, top, bark, 0.07);
  const r = 0.1 + stage * 0.045;
  for (const [dx, dy, color] of [[-1, 0.3, leaf], [1, 0.3, leaf], [0, -0.5, lit]]) {
    g.beginPath();
    g.arc(0.5 + dx * r * 0.85, top + dy * r, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
}

/** A young palm: fronds arching out from the tip. */
function paintFrond(g, stage, leaf, lit, bark) {
  mound(g);
  const top = [0.66, 0.52, 0.4, 0.3][stage];
  stem(g, 0.5, 0.92, 0.5, top, bark, 0.08);
  const long = 0.18 + stage * 0.08;
  g.lineCap = 'round';
  for (const [dx, up, color] of [[-1, 0.2, leaf], [1, 0.2, leaf], [-0.7, 0.9, lit], [0.7, 0.9, lit]]) {
    g.beginPath();
    g.moveTo(0.5, top);
    g.quadraticCurveTo(0.5 + dx * long * 0.6, top - long * up, 0.5 + dx * long * 1.2, top + long * (0.6 - up * 0.5));
    g.strokeStyle = color;
    g.lineWidth = 0.09;
    g.stroke();
  }
}

/** block id → painter(g, stage), for the furniture cache. */
export const CROP_PAINTERS = {
  [BLOCK.CARROT_CROP]: paintCarrot,
  [BLOCK.WHEAT_CROP]: paintWheat,
  [BLOCK.BERRY_CROP]: paintBerry,
  [BLOCK.PUMPKIN_CROP]: paintPumpkin,
  [BLOCK.SAPLING]: paintSapling,
  ...Object.fromEntries(WOODS.slice(1).map(w => {
    const { conifer, frond, leaf, lit, bark } = ART[w].leaf;
    const paint = conifer ? paintConifer : frond ? paintFrond : paintCrown;
    return [SAPLING_OF[w], (g, stage) => paint(g, stage, leaf, lit, bark)];
  })),
};

/** A small glint on a crop that is ready to pick. */
export function drawRipeTwinkle(ctx, sx, sy, ts, seed, now, alpha) {
  const t = (now * 0.0011 + (seed % 17) * 0.37) % 2.4;
  if (t > 0.8) return;
  const r = ts * 0.13 * Math.sin(t / 0.8 * Math.PI);
  const x = sx + ts * (0.3 + (seed % 5) * 0.1);
  const y = sy + ts * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fffbe0';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

/** Tall grass on the grass blocks that have it, into the cached ground layer. */
export function drawTufts(g, world, vis) {
  for (const t of vis) {
    if (t.id !== BLOCK.GRASS || !hasTuft(world, t.wx, t.ty)) continue;
    g.save();
    g.translate(t.x, t.y);
    g.scale(t.w, t.h);
    const lean = ((t.wx * 7) % 5 - 2) * 0.025;
    // Root x, tip x, height. Soft green edges: this is grass, not a thing placed.
    const blades = [[0.28, 0.06, 0.3], [0.72, 0.95, 0.32], [0.4, 0.27, 0.52], [0.62, 0.77, 0.46], [0.5, 0.5, 0.4]];
    blades.forEach(([x, tip, h], i) => {
      const tx = tip + lean;
      const y = 0.1;
      shape(g, (c) => {
        c.moveTo(x - 0.09, y);
        c.quadraticCurveTo(x - 0.05, y - h * 0.65, tx, y - h);
        c.quadraticCurveTo(x + 0.1, y - h * 0.55, x + 0.09, y);
        c.closePath();
      }, null, 0);
      g.fillStyle = i < 2 ? '#4aa82f' : i === 4 ? '#93e256' : '#72cb41';
      g.fill();
      g.strokeStyle = '#2f7a25';
      g.lineWidth = 0.022;
      g.stroke();
    });
    g.restore();
  }
}

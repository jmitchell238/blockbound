/**
 * The newer skirts, dresses and tops. Skirts are drawn in body space round the
 * legs as they are posed; tops in the torso's own frame.
 */
import { LINE, OUT, TAU, ell, paint } from './ink.js';

/** Corner points of the convex shape round `pts` (x, y pairs). */
export function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return half(pts).concat(half(pts.slice().reverse()));
}

/**
 * `down` is how far the hem comes: up to 1 is along the thigh, past 1 carries on
 * down the shin. The shape is round the whole leg, so nothing pokes through.
 */
const SKIRTS = {
  party: { down: 0.9, flare: 0.14 },
  sun: { down: 1.02, flare: 0.108 },
  dot: { down: 0.92, flare: 0.118 },
  flower: { down: 0.92, flare: 0.118 },
  gown: { down: 1.7, flare: 0.11 },
  pinafore: { down: 0.86, flare: 0.092 },
  cozy: { down: 0.86, flare: 0.07 },
  pleats: { down: 0.7, flare: 0.112 },
  // Stiff net: it stands out from the waist and does not follow the legs.
  tutu: { down: 0, flare: 0.2 },
  long: { down: 1.6, flare: 0.08 },
};

/** The outline of a skirt, and a way to place things on it that moves with it. */
function shape(J, sway, { down, flare }) {
  const { hip, nearLeg, farLeg } = J;
  const c = Math.cos(J.lean), s = Math.sin(J.lean);
  const on = (x, y) => [hip.x + x * c - y * s, hip.y + x * s + y * c];
  const off = (p) => [(p[0] - hip.x) * c + (p[1] - hip.y) * s, -(p[0] - hip.x) * s + (p[1] - hip.y) * c];
  const pts = [on(-0.087, -0.075), on(0.093, -0.075), on(-0.1, -0.02), on(0.1, -0.02)];
  const ends = [];
  if (!down) {
    for (const sign of [-1, 1]) {
      const p = on(sign * flare + sway.x * 0.5, 0.035 + sway.y * 0.5);
      pts.push(p, on(sign * flare * 0.6, 0.075));
      ends.push(p);
    }
  } else for (const leg of [nearLeg, farLeg]) {
    const thigh = down <= 1;
    const a = thigh ? leg.hip : leg.knee, b = thigh ? leg.knee : leg.ankle;
    const k = thigh ? down : down - 1;
    const ax = b.x - a.x, ay = b.y - a.y;
    const d = Math.hypot(ax, ay) || 1;
    const x = a.x + ax * k, y = a.y + ay * k;
    const nx = -ay / d * flare, ny = ax / d * flare;
    if (!thigh) {
      // The knee has to be inside too.
      const w = 0.07;
      pts.push([leg.knee.x + w, leg.knee.y], [leg.knee.x - w, leg.knee.y], [leg.knee.x, leg.knee.y + 0.04]);
    }
    for (const sign of [1, -1]) {
      // Sat down, the cloth lies close along the top of the thigh.
      const k2 = thigh && sign < 0 ? 1 - 0.65 * ((J.pose && J.pose.sat) || 0) : 1;
      const p = [x + nx * sign * k2 + sway.x, y + ny * sign * k2 + sway.y * 0.5];
      pts.push(p);
      ends.push(p);
    }
  }
  const edge = hull(pts);
  // The two ends of the hem, found in the body's own upright.
  let L = ends[0], R = ends[0], lv = 1e9, rv = -1e9;
  for (const p of ends) {
    const [x, y] = off(p);
    if (x - y * 0.5 < lv) { lv = x - y * 0.5; L = p; }
    if (x + y * 0.5 > rv) { rv = x + y * 0.5; R = p; }
  }
  const W0 = on(-0.092, -0.06), W1 = on(0.097, -0.06);
  /** u runs across from back to front, v from the waist (0) to the hem (1). */
  const at = (u, v) => {
    const sag = 4 * u * (1 - u) * 0.022 * v;
    const x0 = W0[0] + (W1[0] - W0[0]) * u, y0 = W0[1] + (W1[1] - W0[1]) * u;
    const x1 = L[0] + (R[0] - L[0]) * u, y1 = L[1] + (R[1] - L[1]) * u;
    return [x0 + (x1 - x0) * v - s * sag, y0 + (y1 - y0) * v + c * sag];
  };
  return { edge, on, at, c, s, hipY: hip.y };
}

/** The whole outline: corners rounded off, the lower edges sagging or scalloped. */
function outline(S, scallop) {
  const { edge, on, c, s } = S;
  const p = new Path2D();
  const n = edge.length;
  const o = on(0, 0);
  const low = (q) => -(q[0] - o[0]) * s + (q[1] - o[1]) * c > 0.01;
  // Where each side starts and stops short of its corners.
  const sides = edge.map((a, i) => {
    const b = edge[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const cut = (q) => (low(q) ? Math.min(scallop ? 0.012 : 0.045, len * 0.4) / len : 0);
    const at = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    return { a: at(cut(a)), b: at(1 - cut(b)), len, hem: low(a) && low(b) };
  });
  p.moveTo(...sides[0].a);
  for (let i = 0; i < n; i++) {
    const { a, b, len, hem } = sides[i];
    if (hem) {
      const m = scallop ? Math.max(1, Math.round(len / 0.085)) : 1;
      const bulge = scallop ? 0.024 : 0.016;
      for (let k = 1; k <= m; k++) {
        const f = (k - 0.5) / m, g = k / m;
        p.quadraticCurveTo(a[0] + (b[0] - a[0]) * f - s * bulge, a[1] + (b[1] - a[1]) * f + c * bulge,
          a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g);
      }
    } else p.lineTo(...b);
    p.quadraticCurveTo(...edge[(i + 1) % n], ...sides[(i + 1) % n].a);
  }
  p.closePath();
  return p;
}

/** A flounce from the waist down to v; only its scalloped edge is inked. */
function tier(ctx, S, v, n, wide, color) {
  const fill = new Path2D(), edge = new Path2D();
  fill.moveTo(...S.at(0, 0));
  fill.lineTo(...S.at(1, 0));
  fill.lineTo(...S.at(1 + wide, v));
  edge.moveTo(...S.at(1 + wide, v));
  for (let i = n - 1; i >= 0; i--) {
    const u = (i / n) * (1 + 2 * wide) - wide, m = ((i + 0.5) / n) * (1 + 2 * wide) - wide;
    const q = S.at(m, v), e = S.at(u, v);
    for (const p of [fill, edge]) p.quadraticCurveTo(q[0] - S.s * 0.034, q[1] + S.c * 0.034, e[0], e[1]);
  }
  fill.closePath();
  ctx.fillStyle = color;
  ctx.fill(fill);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.012;
  ctx.stroke(edge);
}

/** A line across the skirt at depth v. */
function across(ctx, S, v, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...S.at(0, v));
  const m = S.at(0.5, v), a = S.at(0, v), b = S.at(1, v);
  ctx.quadraticCurveTo(2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2, b[0], b[1]);
  ctx.stroke();
}

/** Soft folds falling from the waist, and a shaded side away from the light. */
function folds(ctx, C, S, lx, list, from = 0.14) {
  ctx.strokeStyle = C.clothLo;
  ctx.lineWidth = 0.017;
  ctx.beginPath();
  for (const u of list) {
    ctx.moveTo(...S.at(u, from));
    ctx.lineTo(...S.at(u + (u - 0.5) * 0.16, 0.9));
  }
  const side = lx > 0 ? 0.93 : 0.07;
  ctx.moveTo(...S.at(side, 0.12));
  ctx.lineTo(...S.at(side + (lx > 0 ? 0.02 : -0.02), 0.9));
  ctx.stroke();
}

function highlight(ctx, C, S, lx) {
  const u = lx > 0 ? 0.2 : 0.8;
  ctx.strokeStyle = C.clothHi;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(...S.at(u, 0.16));
  ctx.lineTo(...S.at(u - (lx > 0 ? 0.07 : -0.07), 0.62));
  ctx.stroke();
}

/** A five-petaled flower as one closed line. */
function bloom(p, x, y, r) {
  const at = (i, k) => [x + Math.cos(i * TAU / 5 - 0.3) * r * k, y + Math.sin(i * TAU / 5 - 0.3) * r * k];
  p.moveTo(...at(0, 0.9));
  for (let i = 0; i < 5; i++) p.bezierCurveTo(...at(i + 0.1, 2.1), ...at(i + 0.9, 2.1), ...at(i + 1, 0.9));
  p.closePath();
}

function flowers(ctx, C, spots, r) {
  const petals = new Path2D(), mid = new Path2D();
  for (const [x, y] of spots) {
    bloom(petals, x, y, r);
    mid.rect(x - r * 0.5, y - r * 0.5, r, r);
  }
  ctx.fillStyle = C.trim;
  ctx.fill(petals);
  ctx.fillStyle = '#ffd84a';
  ctx.fill(mid);
}

function dots(ctx, C, S, spots, r) {
  const p = new Path2D();
  for (const [u, v] of spots) {
    const [x, y] = S.at(u, v);
    ell(p, x, y, r, r);
  }
  ctx.fillStyle = C.trim;
  ctx.fill(p);
}

const DOTS = [[0.14, 0.34], [0.42, 0.28], [0.72, 0.34], [0.95, 0.42], [0.02, 0.62], [0.28, 0.6], [0.57, 0.56],
  [0.84, 0.66], [0.13, 0.86], [0.43, 0.84], [0.7, 0.86], [0.97, 0.88]];
const BLOOMS = [[0.2, 0.44], [0.68, 0.36], [0.44, 0.76], [0.9, 0.76]];

export function drawFancySkirt(ctx, C, J, kind, sway, lx) {
  const spec = SKIRTS[kind];
  if (!spec) return;
  const S = shape(J, sway, spec);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const base = outline(S, kind === 'party' || kind === 'tutu');
  if (kind === 'tutu') {
    paint(ctx, base, C.clothLo);
    tier(ctx, S, 0.86, 6, 0.01, C.clothHi);
    tier(ctx, S, 0.5, 5, -0.03, C.cloth);
    ctx.strokeStyle = C.clothHi;
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (const u of [0.16, 0.38, 0.62, 0.84]) {
      ctx.moveTo(...S.at(u, 0.6));
      ctx.lineTo(...S.at(u + (u - 0.5) * 0.14, 0.92));
    }
    ctx.stroke();
    across(ctx, S, 0.08, C.trim, 0.02);
    return;
  }
  if (kind === 'party') {
    paint(ctx, base, C.cloth);
    tier(ctx, S, 0.68, 4, 0.04, C.clothHi);
    tier(ctx, S, 0.36, 3, 0.02, C.cloth);
    dots(ctx, C, S, [[0.2, 0.84], [0.5, 0.92], [0.8, 0.82]], 0.01);
    return;
  }
  paint(ctx, base, C.cloth);
  if (kind === 'sun') {
    folds(ctx, C, S, lx, [0.32, 0.66]);
    highlight(ctx, C, S, lx);
    across(ctx, S, 0.72, C.trim, 0.022);
    across(ctx, S, 0.87, C.trim, 0.013);
  } else if (kind === 'dot') {
    folds(ctx, C, S, lx, [0.34, 0.68]);
    dots(ctx, C, S, DOTS, 0.0145);
  } else if (kind === 'flower') {
    folds(ctx, C, S, lx, [0.34, 0.72]);
    flowers(ctx, C, BLOOMS.map(([u, v]) => S.at(u, v)), 0.016);
  } else if (kind === 'gown') {
    folds(ctx, C, S, lx, [0.2, 0.36, 0.86]);
    // The overskirt parts in front over a paler one.
    const p = new Path2D();
    p.moveTo(...S.at(0.6, 0.02));
    p.quadraticCurveTo(...S.at(0.54, 0.55), ...S.at(0.4, 0.98));
    p.quadraticCurveTo(...S.at(0.64, 1.04), ...S.at(0.88, 0.98));
    p.quadraticCurveTo(...S.at(0.7, 0.55), ...S.at(0.6, 0.02));
    paint(ctx, p, C.clothHi, LINE * 0.6);
    across(ctx, S, 0.9, C.trim, 0.024);
    dots(ctx, C, S, [[0.12, 0.79], [0.27, 0.79], [0.95, 0.79]], 0.012);
    highlight(ctx, C, S, lx);
  } else if (kind === 'pinafore') {
    folds(ctx, C, S, lx, [0.45]);
    highlight(ctx, C, S, lx);
    across(ctx, S, 0.86, C.clothHi, 0.009);
    for (const u of [0.12, 0.62]) {
      const p = new Path2D();
      p.moveTo(...S.at(u, 0.36));
      p.lineTo(...S.at(u + 0.26, 0.36));
      p.quadraticCurveTo(...S.at(u + 0.27, 0.7), ...S.at(u + 0.13, 0.7));
      p.quadraticCurveTo(...S.at(u - 0.01, 0.7), ...S.at(u, 0.36));
      paint(ctx, p, C.cloth, LINE * 0.6);
    }
  } else if (kind === 'cozy') {
    ctx.strokeStyle = C.clothLo;
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (const u of [0.12, 0.31, 0.5, 0.69, 0.88]) {
      ctx.moveTo(...S.at(u, 0.04));
      ctx.lineTo(...S.at(u, 0.76));
    }
    ctx.stroke();
    across(ctx, S, 0.87, C.clothLo, 0.046);
    across(ctx, S, 0.78, C.trim, 0.016);
    ctx.strokeStyle = C.clothHi;
    ctx.lineWidth = 0.007;
    ctx.beginPath();
    for (let u = 0.06; u < 1; u += 0.11) {
      ctx.moveTo(...S.at(u, 0.83));
      ctx.lineTo(...S.at(u, 0.95));
    }
    ctx.stroke();
  } else if (kind === 'pleats') {
    const dark = new Path2D(), lines = new Path2D();
    for (let i = 0; i < 6; i++) {
      const u = i / 6;
      dark.moveTo(...S.at(u + 0.085, 0.1));
      dark.lineTo(...S.at(u + 0.17, 0.99));
      dark.lineTo(...S.at(u + 0.085, 1.02));
      dark.closePath();
      lines.moveTo(...S.at(u + 0.085, 0.1));
      lines.lineTo(...S.at(u + 0.085, 1.02));
    }
    ctx.fillStyle = C.clothLo;
    ctx.fill(dark);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 0.007;
    ctx.stroke(lines);
    across(ctx, S, 0.1, C.clothLo, 0.026);
  } else if (kind === 'long') {
    folds(ctx, C, S, lx, [0.28, 0.5, 0.74]);
    highlight(ctx, C, S, lx);
    // A deep ruffle round the bottom.
    const p = new Path2D();
    const N = 6;
    p.moveTo(...S.at(0, 0.76));
    for (let i = 0; i < N; i++) p.quadraticCurveTo(...S.at((i + 0.5) / N, 0.69), ...S.at((i + 1) / N, 0.76));
    p.lineTo(...S.at(1, 0.98));
    p.quadraticCurveTo(...S.at(0.5, 1.02), ...S.at(0, 0.98));
    p.closePath();
    paint(ctx, p, C.clothHi, LINE * 0.6);
    across(ctx, S, 0.1, C.clothLo, 0.024);
  }
}

// ---------------------------------------------------------------- tops

function line(ctx, color, width, pts) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i + 3 < pts.length; i += 4) ctx.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
  ctx.stroke();
}

function dotsAt(ctx, color, list, r) {
  const p = new Path2D();
  for (const [x, y] of list) ell(p, x, y, r, r);
  ctx.fillStyle = color;
  ctx.fill(p);
}

const sash = (ctx, C, color = C.accent) => line(ctx, color, 0.028, [-0.092, -0.062, 0.005, -0.032, 0.096, -0.062]);

/** A round collar in two halves. */
function collar(ctx, color, rx = 0.032, ry = 0.018) {
  const p = new Path2D();
  ell(p, -0.012, -0.232, rx, ry, 0.35);
  ell(p, 0.05, -0.232, rx, ry, -0.35);
  paint(ctx, p, color, LINE * 0.5);
}

/** The bib and straps of a pinafore or overalls, in the given color. */
export function drawBib(ctx, base, hi, button) {
  const p = new Path2D();
  p.moveTo(-0.048, -0.175);
  p.quadraticCurveTo(0.015, -0.163, 0.07, -0.178);
  p.lineTo(0.082, -0.062);
  p.lineTo(0.096, -0.036);
  p.quadraticCurveTo(0.005, -0.004, -0.09, -0.036);
  p.lineTo(-0.074, -0.066);
  p.closePath();
  for (const pts of [[-0.038, -0.168, -0.07, -0.22, -0.056, -0.256], [0.062, -0.17, 0.086, -0.215, 0.064, -0.252]]) {
    line(ctx, OUT, 0.026 + LINE, pts);
    line(ctx, base, 0.026, pts);
  }
  paint(ctx, p, base, LINE * 0.7);
  line(ctx, hi, 0.008, [-0.066, -0.06, 0.005, -0.036, 0.075, -0.06]);
  dotsAt(ctx, button, [[-0.036, -0.158], [0.058, -0.16]], 0.013);
}

/** A tee showing between the fronts of something open, with their edges. */
function open(ctx, under, edge) {
  const p = new Path2D();
  p.moveTo(-0.028, -0.26);
  p.quadraticCurveTo(0.022, -0.2, 0.008, -0.02);
  p.lineTo(0.056, -0.022);
  p.quadraticCurveTo(0.058, -0.2, 0.076, -0.253);
  p.quadraticCurveTo(0.02, -0.25, -0.028, -0.26);
  ctx.fillStyle = under;
  ctx.fill(p);
  line(ctx, OUT, 0.009, [-0.028, -0.26, 0.022, -0.2, 0.008, -0.02]);
  line(ctx, OUT, 0.009, [0.076, -0.253, 0.058, -0.2, 0.056, -0.022]);
  line(ctx, edge, 0.013, [-0.043, -0.254, 0.006, -0.194, -0.007, -0.03]);
  line(ctx, edge, 0.013, [0.09, -0.246, 0.072, -0.19, 0.07, -0.032]);
}

function heart(ctx, color, x, y, r) {
  const p = new Path2D();
  p.moveTo(x, y + r);
  p.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.9, y - r * 1.35, x, y - r * 0.45);
  p.bezierCurveTo(x + r * 0.9, y - r * 1.35, x + r * 1.7, y - r * 0.1, x, y + r);
  p.closePath();
  paint(ctx, p, color, LINE * 0.5);
}

function star(ctx, color, x, y, r) {
  const p = new Path2D();
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10 - Math.PI / 2, k = i % 2 ? r * 0.48 : r;
    p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  p.closePath();
  paint(ctx, p, color, LINE * 0.5);
}

const PALE = '#fdf8ec';

/** `top` is the choice in interact/look.js; drawn over the plain shirt. */
export function drawGarmentTop(ctx, C, top, torso) {
  if (top === 5) {                                  // party dress
    collar(ctx, C.clothHi);
    sash(ctx, C);
    const p = new Path2D();
    ell(p, -0.082, -0.066, 0.03, 0.019, 0.5);
    ell(p, -0.092, -0.035, 0.012, 0.03, 0.35);
    ell(p, -0.07, -0.06, 0.012, 0.012);
    paint(ctx, p, C.accent, LINE * 0.6);
    dotsAt(ctx, C.trim, [[0.052, -0.13], [0.012, -0.108]], 0.009);
  } else if (top === 6) {                           // sundress over a tee
    const yoke = new Path2D();
    yoke.moveTo(-0.103, -0.165);
    yoke.bezierCurveTo(-0.108, -0.2, -0.1, -0.22, -0.082, -0.238);
    yoke.quadraticCurveTo(-0.05, -0.268, 0.008, -0.268);
    yoke.quadraticCurveTo(0.066, -0.268, 0.09, -0.228);
    yoke.quadraticCurveTo(0.103, -0.2, 0.105, -0.168);
    yoke.quadraticCurveTo(0.005, -0.148, -0.103, -0.165);
    ctx.fillStyle = C.tee;
    ctx.fill(yoke);
    line(ctx, C.teeLo, 0.016, [-0.035, -0.256, 0.025, -0.215, 0.07, -0.252]);
    line(ctx, OUT, 0.01, [-0.106, -0.168, 0.005, -0.15, 0.104, -0.17]);
    for (const pts of [[-0.052, -0.162, -0.066, -0.215, -0.05, -0.255], [0.062, -0.162, 0.08, -0.21, 0.062, -0.253]]) {
      line(ctx, OUT, 0.022 + LINE, pts);
      line(ctx, C.shirt, 0.022, pts);
    }
    line(ctx, C.trim, 0.012, [-0.092, -0.15, 0.005, -0.132, 0.092, -0.152]);
  } else if (top === 7) {                           // polka dots
    dotsAt(ctx, C.trim, [[-0.06, -0.19], [0.0, -0.17], [0.062, -0.19], [-0.035, -0.12], [0.04, -0.12], [-0.07, -0.1],
      [0.074, -0.1]], 0.0135);
    collar(ctx, PALE);
    sash(ctx, C, C.trim);
  } else if (top === 8) {                           // flower print
    flowers(ctx, C, [[0.045, -0.13], [-0.045, -0.165]], 0.013);
    line(ctx, C.trim, 0.016, [-0.035, -0.248, 0.022, -0.208, 0.07, -0.246]);
    sash(ctx, C, C.clothLo);
  } else if (top === 9) {                           // princess gown
    line(ctx, C.clothLo, 0.008, [-0.04, -0.2, -0.02, -0.12, -0.04, -0.07]);
    line(ctx, C.clothLo, 0.008, [0.068, -0.2, 0.046, -0.12, 0.064, -0.07]);
    line(ctx, C.accent, 0.022, [-0.072, -0.236, 0.015, -0.17, 0.084, -0.232]);
    line(ctx, C.accent, 0.024, [-0.09, -0.076, -0.03, -0.062, 0.016, -0.034, 0.056, -0.064, 0.096, -0.074]);
    const gem = new Path2D();
    ell(gem, 0.016, -0.19, 0.017, 0.02);
    paint(ctx, gem, '#ffd84a', LINE * 0.5);
  } else if (top === 10) {                          // pinafore over a blouse
    ctx.fillStyle = C.tee;
    ctx.fill(torso);
    line(ctx, C.teeLo, 0.014, [-0.06, -0.14, -0.04, -0.12, -0.02, -0.13]);
    drawBib(ctx, C.shirt, C.shirtHi, C.trim);
    collar(ctx, PALE, 0.03, 0.017);
  } else if (top === 11) {                          // cozy sweater dress
    ctx.strokeStyle = C.shirtLo;
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (const x of [-0.062, -0.024, 0.014, 0.052]) {
      ctx.moveTo(x, -0.185);
      ctx.lineTo(x, -0.05);
    }
    ctx.stroke();
    line(ctx, C.trim, 0.022, [-0.11, -0.18, 0.005, -0.15, 0.11, -0.182]);
    const roll = new Path2D();
    roll.moveTo(-0.05, -0.268);
    roll.quadraticCurveTo(0.012, -0.236, 0.074, -0.264);
    roll.quadraticCurveTo(0.082, -0.222, 0.062, -0.216);
    roll.quadraticCurveTo(0.012, -0.19, -0.042, -0.218);
    roll.quadraticCurveTo(-0.062, -0.23, -0.05, -0.268);
    paint(ctx, roll, C.shirtHi, LINE * 0.7);
  } else if (top === 12) {                          // cardigan over a tee
    open(ctx, C.tee, C.shirtHi);
    dotsAt(ctx, PALE, [[-0.014, -0.14], [-0.013, -0.098], [-0.015, -0.058]], 0.0115);
    line(ctx, C.shirtLo, 0.022, [-0.092, -0.042, -0.05, -0.022, -0.012, -0.02]);
    line(ctx, C.shirtLo, 0.022, [0.064, -0.022, 0.082, -0.03, 0.098, -0.044]);
  } else if (top === 13) {                          // puff-sleeve blouse
    collar(ctx, PALE, 0.028, 0.015);
    const p = new Path2D();
    ell(p, 0.0, -0.202, 0.022, 0.015, 0.45);
    ell(p, 0.038, -0.202, 0.022, 0.015, -0.45);
    ell(p, 0.019, -0.205, 0.01, 0.012);
    paint(ctx, p, C.accent, LINE * 0.55);
    dotsAt(ctx, PALE, [[0.019, -0.15], [0.02, -0.108]], 0.01);
    line(ctx, C.shirtLo, 0.026, [-0.09, -0.055, 0.005, -0.028, 0.094, -0.055]);
  } else if (top === 14) {                          // frilly collar
    const p = new Path2D();
    for (const [x, y] of [[-0.062, -0.238], [-0.038, -0.214], [-0.008, -0.198], [0.026, -0.196], [0.056, -0.21],
      [0.076, -0.232]]) ell(p, x, y, 0.024, 0.024);
    paint(ctx, p, PALE, LINE * 0.55);
    line(ctx, C.accent, 0.012, [-0.052, -0.254, 0.02, -0.2, 0.072, -0.25]);
    line(ctx, PALE, 0.018, [0.016, -0.17, 0.03, -0.11, 0.016, -0.05]);
    dotsAt(ctx, C.accent, [[0.021, -0.14], [0.022, -0.096]], 0.0095);
  } else if (top === 15) {                          // heart tee
    heart(ctx, C.trim, 0.04, -0.135, 0.043);
  } else if (top === 16) {                          // star tee
    star(ctx, C.trim, 0.04, -0.132, 0.055);
  } else if (top === 17) {                          // patterned sweater
    ctx.fillStyle = C.trim;
    const band = new Path2D();
    band.moveTo(-0.1, -0.15);
    for (let i = 0; i < 7; i++) band.lineTo(-0.094 + i * 0.032, i % 2 ? -0.175 : -0.142);
    band.lineTo(0.101, -0.152);
    band.lineTo(0.098, -0.11);
    for (let i = 6; i >= 0; i--) band.lineTo(-0.094 + i * 0.032, i % 2 ? -0.135 : -0.102);
    band.lineTo(-0.1, -0.11);
    band.closePath();
    ctx.fill(band);
    dotsAt(ctx, C.trim, [[-0.07, -0.196], [-0.02, -0.2], [0.03, -0.2], [0.08, -0.196], [-0.07, -0.082], [-0.02, -0.075],
      [0.03, -0.075], [0.08, -0.082]], 0.008);
    line(ctx, C.shirtLo, 0.03, [-0.092, -0.046, 0.005, -0.016, 0.098, -0.046]);
    line(ctx, C.shirtLo, 0.028, [-0.042, -0.258, 0.022, -0.214, 0.074, -0.254]);
  } else if (top === 18) {                          // denim jacket
    open(ctx, C.shirt, C.denimHi);
    for (const pts of [[-0.082, -0.158, -0.056, -0.152, -0.03, -0.16], [-0.082, -0.158, -0.082, -0.11, -0.056, -0.112,
      -0.03, -0.114, -0.03, -0.16], [0.07, -0.16, 0.084, -0.154, 0.1, -0.162]]) line(ctx, C.stitch, 0.008, pts);
    dotsAt(ctx, '#ffd84a', [[-0.056, -0.142], [-0.012, -0.12], [-0.01, -0.076]], 0.0095);
    line(ctx, C.denimLo, 0.026, [-0.092, -0.044, -0.05, -0.024, -0.012, -0.022]);
    line(ctx, C.denimLo, 0.026, [0.062, -0.024, 0.08, -0.032, 0.098, -0.046]);
    const flaps = new Path2D();
    flaps.moveTo(-0.048, -0.262);
    flaps.lineTo(-0.022, -0.204);
    flaps.lineTo(0.004, -0.242);
    flaps.closePath();
    flaps.moveTo(0.05, -0.244);
    flaps.lineTo(0.076, -0.21);
    flaps.lineTo(0.09, -0.252);
    flaps.closePath();
    paint(ctx, flaps, C.denimHi, LINE * 0.6);
  }
}

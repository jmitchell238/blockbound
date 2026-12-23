/** Skirts, tops and the little extras. */
import { LINE, OUT, R, TAU, ell, headLine, headShape, paint } from './ink.js';

/** Corner points of the convex shape round `pts` (x, y pairs). */
function hull(pts) {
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
 * A skirt from the waist to part way down the thighs. It is the shape round the
 * waist and both thighs, so no leg can poke through it whatever he is doing.
 */
export function drawSkirt(ctx, C, J, dress, sway, lx) {
  const { hip, nearLeg, farLeg } = J;
  const down = dress ? 0.9 : 0.72;
  const c = Math.cos(J.lean), s = Math.sin(J.lean);
  const on = (x, y) => [hip.x + x * c - y * s, hip.y + x * s + y * c];
  const pts = [on(-0.087, -0.075), on(0.093, -0.075), on(-0.1, -0.02), on(0.1, -0.02)];
  const flare = dress ? 0.098 : 0.086;
  let low = null;
  for (const leg of [nearLeg, farLeg]) {
    const ax = leg.knee.x - leg.hip.x, ay = leg.knee.y - leg.hip.y;
    const d = Math.hypot(ax, ay) || 1;
    const x = leg.hip.x + ax * down, y = leg.hip.y + ay * down;
    const nx = -ay / d * flare, ny = ax / d * flare;
    // The hem trails a little behind him.
    pts.push([x + nx + sway.x, y + ny + sway.y * 0.5], [x - nx + sway.x, y - ny + sway.y * 0.5]);
    if (!low || y > low) low = y;
  }
  const edge = hull(pts);
  const p = new Path2D();
  const n = edge.length;
  p.moveTo(edge[0][0], edge[0][1]);
  for (let i = 1; i <= n; i++) {
    const a = edge[i - 1], b = edge[i % n];
    // The hem sags a touch between its corners.
    if (a[1] > hip.y + 0.03 && b[1] > hip.y + 0.03) {
      p.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.018, b[0], b[1]);
    } else p.lineTo(b[0], b[1]);
  }
  p.closePath();
  paint(ctx, p, C.cloth);
  // Folds, a shaded side and the hem trim, all kept inside without a clip.
  let left = edge[0], right = edge[0];
  for (const q of edge) {
    if (q[1] < hip.y + 0.03) continue;
    if (q[0] < left[0] || left[1] < hip.y + 0.03) left = q;
    if (q[0] > right[0] || right[1] < hip.y + 0.03) right = q;
  }
  const end = lx > 0 ? right : left;
  const side = lx > 0 ? 1 : -1;
  const [sx, sy] = on(side * 0.074, -0.05);
  ctx.strokeStyle = C.clothLo;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(end[0] - side * 0.02, end[1] - 0.018);
  for (const k of [-0.042, 0.038]) {
    const [x0, y0] = on(k * 0.5, -0.04);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (left[0] + right[0] - 2 * x0) * 0.25 + k * 0.6, y0 + (low - y0) * 0.8);
  }
  ctx.stroke();
  if (dress) {
    ctx.strokeStyle = C.clothHi;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(left[0] + 0.018, left[1] - 0.022);
    ctx.quadraticCurveTo((left[0] + right[0]) / 2, (left[1] + right[1]) / 2 - 0.004, right[0] - 0.018, right[1] - 0.022);
    ctx.stroke();
  }
}

/** The hood lies behind the neck; drawn in the torso's own frame, under it. */
export function drawHood(ctx, C) {
  const p = new Path2D();
  ell(p, -0.07, -0.245, 0.072, 0.05, -0.35);
  paint(ctx, p, C.shirtLo);
}

/** Over the shirt, in the torso's frame. `torso` is its outline. */
export function drawTopDetail(ctx, C, top, torso) {
  ctx.lineCap = 'round';
  if (top === 2) {
    // Hoodie: front pocket and two cords.
    ctx.strokeStyle = C.shirtLo;
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(-0.062, -0.05);
    ctx.lineTo(-0.038, -0.11);
    ctx.lineTo(0.052, -0.11);
    ctx.lineTo(0.074, -0.05);
    ctx.stroke();
    ctx.strokeStyle = '#fdf8ec';
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(0.004, -0.232);
    ctx.quadraticCurveTo(-0.002, -0.19, -0.006, -0.162);
    ctx.moveTo(0.042, -0.234);
    ctx.quadraticCurveTo(0.048, -0.195, 0.046, -0.168);
    ctx.stroke();
  } else if (top === 3) {
    ctx.save();
    ctx.clip(torso);
    ctx.strokeStyle = C.stripe;
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    for (const y of [-0.19, -0.128, -0.066]) {
      ctx.moveTo(-0.14, y - 0.012);
      ctx.quadraticCurveTo(0, y + 0.018, 0.14, y - 0.012);
    }
    ctx.stroke();
    ctx.restore();
  } else if (top === 5) {
    // A cross-collared robe: one side folded over the other, and a wide sash.
    const band = (pts, width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
      ctx.stroke();
    };
    band([0.074, -0.252, 0.05, -0.19, 0.012, -0.165], 0.03, C.stripe);
    band([-0.04, -0.258, 0.02, -0.17, 0.082, -0.092], 0.04, OUT);
    band([-0.04, -0.258, 0.02, -0.17, 0.082, -0.092], 0.028, C.stripe);
    band([-0.092, -0.068, 0.005, -0.038, 0.096, -0.068], 0.062, OUT);
    band([-0.09, -0.068, 0.005, -0.04, 0.094, -0.068], 0.048, C.accent);
    band([0.04, -0.052, 0.046, -0.01, 0.036, 0.022], 0.016, C.stripe);
  } else if (top === 4) {
    // Dress: a sash and a little collar.
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 0.026;
    ctx.beginPath();
    ctx.moveTo(-0.092, -0.062);
    ctx.quadraticCurveTo(0.005, -0.032, 0.096, -0.062);
    ctx.stroke();
    const p = new Path2D();
    ell(p, -0.012, -0.232, 0.032, 0.018, 0.35);
    ell(p, 0.05, -0.232, 0.032, 0.018, -0.35);
    paint(ctx, p, '#fdf8ec', LINE * 0.5);
  }
}

/** Bow, glasses or flower, in head units. */
export function drawExtra(ctx, C, extra, covered) {
  if (extra === 2) {
    ctx.strokeStyle = '#2c3742';
    ctx.lineWidth = 0.016;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y, rx, ry] of [[0.2, 0.19, 0.27, 0.31], [0.74, 0.18, 0.19, 0.29]]) {
      ctx.moveTo((x + rx) * R, y * R);
      ctx.ellipse(x * R, y * R, rx * R, ry * R, 0, 0, TAU);
    }
    ctx.moveTo(0.47 * R, 0.14 * R);
    ctx.quadraticCurveTo(0.52 * R, 0.07 * R, 0.57 * R, 0.14 * R);
    ctx.moveTo(-0.07 * R, 0.16 * R);
    ctx.lineTo(-0.5 * R, 0.24 * R);
    ctx.stroke();
    return;
  }
  if (extra === 1) {
    const [x, y] = covered ? [-1.12, 0.1] : [-0.26, -1.22];
    ctx.save();
    ctx.translate(x * R, y * R);
    ctx.rotate(covered ? -1.1 : -0.2);
    ctx.scale(0.82, 0.82);
    for (const s of [-1, 1]) {
      paint(ctx, headShape((M, Q) => {
        M(0, 0); Q(s * 0.4, -0.5, s * 0.66, -0.3); Q(s * 0.76, 0, s * 0.62, 0.3); Q(s * 0.36, 0.42, 0, 0);
      }), C.accent, LINE * 0.8);
      headLine(ctx, C.accentLo, 0.012, (M, Q) => { M(s * 0.14, 0); Q(s * 0.3, -0.06, s * 0.46, -0.12); });
    }
    const knot = new Path2D();
    ell(knot, 0, 0, 0.16 * R, 0.18 * R);
    paint(ctx, knot, C.accent, LINE * 0.7);
    ctx.restore();
    return;
  }
  const [x, y] = covered ? [-0.9, 0.0] : [-0.7, -0.66];
  const petals = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 - 0.3;
    ell(petals, (x + Math.cos(a) * 0.23) * R, (y + Math.sin(a) * 0.23) * R, 0.19 * R, 0.19 * R);
  }
  paint(ctx, petals, C.accent, LINE * 0.8);
  const heart = new Path2D();
  ell(heart, x * R, y * R, 0.14 * R, 0.14 * R);
  paint(ctx, heart, '#ffe066', LINE * 0.5);
  ctx.strokeStyle = OUT;
}

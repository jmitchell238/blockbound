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
  // Folds and a shaded side.
  ctx.save();
  ctx.clip(p);
  ctx.strokeStyle = C.clothLo;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  for (const k of [-0.042, 0.038]) {
    const [x0, y0] = on(k * 0.5, -0.04);
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + k * 0.4, y0 + 0.07, hip.x + k * 1.9 + sway.x, low + 0.03);
  }
  ctx.stroke();
  ctx.fillStyle = C.clothLo;
  ctx.beginPath();
  const side = lx > 0 ? 1 : -1;
  const [sx, sy] = on(side * 0.075, -0.07);
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(sx + side * 0.01, sy + 0.09, sx + side * 0.075 + sway.x, low + 0.05);
  ctx.lineTo(sx + side * 0.2, low + 0.05);
  ctx.lineTo(sx + side * 0.2, sy);
  ctx.fill();
  if (dress) {
    ctx.strokeStyle = C.clothHi;
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    for (let i = 1; i <= n; i++) {
      const a = edge[i - 1], b = edge[i % n];
      if (a[1] > hip.y + 0.04 && b[1] > hip.y + 0.04) {
        ctx.moveTo(a[0], a[1] - 0.024);
        ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.006, b[0], b[1] - 0.024);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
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
  } else if (top === 4) {
    // Dress: a sash and a little collar.
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 0.026;
    ctx.beginPath();
    ctx.moveTo(-0.092, -0.062);
    ctx.quadraticCurveTo(0.005, -0.032, 0.096, -0.062);
    ctx.stroke();
    for (const [x, a] of [[-0.012, 0.35], [0.05, -0.35]]) {
      const p = new Path2D();
      ell(p, x, -0.232, 0.032, 0.018, a);
      paint(ctx, p, '#fdf8ec', LINE * 0.5);
    }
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

/** The Forest Stone and its beam, painted by code. */

const cache = new Map();
const U = 32; // pixels of art to a tile

function path(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x * U, y * U) : g.moveTo(x * U, y * U)));
  g.closePath();
}

const BODY = [[0.42, 3], [0.3, 2.2], [0.5, 1.2], [0.72, 0.5], [1.2, 0.1], [1.85, 0.06], [2.34, 0.45], [2.56, 1.3], [2.72, 2.25], [2.6, 3]];

function heart(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s, x, y - s * 0.3);
  g.bezierCurveTo(x + s * 0.7, y - s, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  g.closePath();
}

function blob(g, x, y, rx, ry, color) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x * U, y * U, rx * U, ry * U, 0, 0, Math.PI * 2);
  g.fill();
}

/** 'asleep', 'portal' or 'done'; `shade` paints only the outline, black. */
function paint(g, look, shade) {
  path(g, BODY);
  if (shade) {
    g.fillStyle = '#05080c';
    g.fill();
    return;
  }
  const rock = g.createLinearGradient(0, 0, 3 * U, 0);
  rock.addColorStop(0, '#a3aa9c');
  rock.addColorStop(0.45, '#868f82');
  rock.addColorStop(1, '#565f58');
  g.fillStyle = rock;
  g.fill();
  g.save();
  g.clip();
  // Pits and cracks.
  for (const [x, y, r] of [[0.62, 1.7, 0.07], [2.2, 1.0, 0.09], [2.35, 2.2, 0.06], [0.8, 2.5, 0.08], [1.9, 2.75, 0.05], [1.0, 0.75, 0.05]]) {
    blob(g, x, y, r, r * 0.7, 'rgba(40,46,42,0.45)');
  }
  g.strokeStyle = 'rgba(40,46,42,0.5)';
  g.lineWidth = 2;
  for (const line of [[[2.3, 0.6], [2.1, 0.95], [2.25, 1.25]], [[0.45, 2.0], [0.75, 2.15], [0.72, 2.45]]]) {
    g.beginPath();
    line.forEach(([x, y], i) => (i ? g.lineTo(x * U, y * U) : g.moveTo(x * U, y * U)));
    g.stroke();
  }
  // Moss over the head and round the foot.
  for (const [x, y, rx, ry] of [[1.45, 0.1, 0.62, 0.24], [0.85, 0.42, 0.34, 0.2], [2.08, 0.34, 0.3, 0.16], [0.55, 2.92, 0.42, 0.3], [2.45, 2.95, 0.46, 0.34], [1.5, 3.04, 0.6, 0.18]]) {
    blob(g, x, y, rx, ry, '#4f7f38');
    blob(g, x - 0.06, y - 0.05, rx * 0.68, ry * 0.55, '#6fa548');
  }
  blob(g, 1.12, 0.36, 0.07, 0.16, '#4f7f38');
  blob(g, 1.86, 0.3, 0.06, 0.12, '#4f7f38');
  g.restore();
  path(g, BODY);
  g.strokeStyle = '#333b35';
  g.lineWidth = 2.5;
  g.stroke();
  if (look === 'asleep') {
    // The small carved heart.
    heart(g, 1.5 * U, 1.45 * U, 0.26 * U);
    g.fillStyle = '#4a534b';
    g.fill();
    g.strokeStyle = 'rgba(225,235,215,0.55)';
    g.lineWidth = 1.5;
    g.stroke();
    return;
  }
  // The way in: a dark hollow the swirl turns in.
  blob(g, 1.5, 1.75, 0.74, 1.02, look === 'done' ? '#1d5a34' : '#143a26');
  g.strokeStyle = look === 'done' ? '#ffe57a' : '#d8c24e';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(1.5 * U, 1.75 * U, 0.74 * U, 1.02 * U, 0, 0, Math.PI * 2);
  g.stroke();
  heart(g, 1.5 * U, 0.48 * U, 0.17 * U);
  g.fillStyle = look === 'done' ? '#fff08a' : '#e4cf5a';
  g.fill();
}

function sprite(look, shade) {
  const key = look + (shade ? '-shade' : '');
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 3 * U;
    c.height = 3 * U + 2;
    paint(c.getContext('2d'), look, shade);
    cache.set(key, c);
  }
  return c;
}

/**
 * The stone with its top left corner at (x, y). `light` is how lit the ground
 * about it is, 0 to 1; the swirl shines by its own light. `t` in seconds.
 */
export function drawForestStone(ctx, x, y, ts, look, light, t) {
  const w = 3 * ts;
  const h = (3 * U + 2) / U * ts;
  ctx.drawImage(sprite(look, false), x, y, w, h);
  const dark = Math.max(0, Math.min(0.7, 1 - light));
  if (dark > 0.02) {
    ctx.save();
    ctx.globalAlpha = dark;
    ctx.drawImage(sprite(look, true), x, y, w, h);
    ctx.restore();
  }
  if (look === 'asleep') return;
  const bright = look === 'done';
  const cx = x + 1.5 * ts;
  const cy = y + 1.75 * ts;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.72, 1);
  ctx.lineCap = 'round';
  ctx.lineWidth = ts * 0.11;
  // Three arms of green and gold, turning slowly.
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = arm === 1 ? (bright ? '#fff3a0' : '#e8d257') : (bright ? '#b6ff8a' : '#72d86a');
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = arm * (Math.PI * 2 / 3) + i * 0.27 + t * 0.9;
      const r = ts * (0.1 + i * 0.057);
      if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, ts * 1.9);
  glow.addColorStop(0, bright ? 'rgba(235,255,150,0.5)' : 'rgba(150,230,110,0.3)');
  glow.addColorStop(1, 'rgba(150,230,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-ts * 1.9, -ts * 1.9, ts * 3.8, ts * 3.8);
  ctx.restore();
}

/** A thin soft light from `bottom` to the top of the screen, `a` strong. */
export function drawStoneBeam(ctx, x, bottom, ts, a) {
  if (a <= 0.01 || bottom <= 0) return;
  const half = ts * 0.7;
  const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
  g.addColorStop(0, 'rgba(200,255,170,0)');
  g.addColorStop(0.38, `rgba(200,255,170,${0.14 * a})`);
  g.addColorStop(0.5, `rgba(255,250,200,${0.55 * a})`);
  g.addColorStop(0.62, `rgba(200,255,170,${0.14 * a})`);
  g.addColorStop(1, 'rgba(200,255,170,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - half, 0, half * 2, bottom);
  ctx.restore();
}

/** Fireworks: purely for looks. Each burst is worked out from its age, so there is nothing to keep per spark. */
import { getTile, isSolid, wrapDeltaX } from '../world/index.js';
import { isPlatform } from '../content/blocks.js';
import { SKY_LIMIT, W, H } from '../core/constants.js';

export const MAX_FIREWORKS = 3;
const RISE = 0.9;
export const BURST_END = RISE + 1.8;
const SPARKS = 24;
const COLORS = ['#ff5c6c', '#ffd23f', '#5cff8f', '#5cc8ff', '#d98cff', '#ff9d42'];

/** Open sky above his head: no roof and no platform. */
export function outdoors(world, player) {
  const x = Math.floor(player.x);
  for (let y = Math.floor(player.y - player.h); y >= SKY_LIMIT; y--) {
    if (isSolid(world, x, y) || isPlatform(getTile(world, x, y))) return false;
  }
  return true;
}

/** False when enough are up already. */
export function launchFirework(list, x, y, rand = Math.random) {
  if (list.length >= MAX_FIREWORKS) return false;
  const c = Math.floor(rand() * COLORS.length);
  list.push({
    x: x + (rand() - 0.5) * 2, y0: y - 1.5, high: 3.5 + rand() * 1.5, t: 0,
    color: COLORS[c], second: COLORS[(c + 2) % COLORS.length],
  });
  return true;
}

/** Age them. Returns how many burst just now. */
export function updateFireworks(list, dt) {
  let burst = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    if (f.t < RISE && f.t + dt >= RISE) burst++;
    f.t += dt;
    if (f.t >= BURST_END) list.splice(i, 1);
  }
  return burst;
}

export function drawFireworks(ctx, cam, ts, list) {
  if (!list || !list.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of list) {
    const sx = wrapDeltaX(cam.x, f.x) * ts + W / 2;
    const rise = Math.min(1, f.t / RISE);
    const top = f.y0 - f.high * (1 - (1 - rise) * (1 - rise));
    const sy = (top - cam.y) * ts + H / 2;
    if (f.t < RISE) {
      line(ctx, sx, sy, sx, sy + ts * 0.7, '#ffb347', ts * 0.16);
      dot(ctx, sx, sy, ts * 0.14, f.color);
      continue;
    }
    const a = f.t - RISE;
    const life = BURST_END - RISE;
    ctx.globalAlpha = Math.min(1, (life - a) / 0.7);
    for (let i = 0; i < SPARKS; i++) {
      const inner = i % 2;
      const ang = (i / SPARKS) * Math.PI * 2;
      const r = ts * (inner ? 1.8 : 3.2) * (1 - Math.exp(-a * 3.5));
      const x = sx + Math.cos(ang) * r;
      const y = sy + Math.sin(ang) * r + ts * a * a * 0.6;
      line(ctx, x - Math.cos(ang) * ts * 0.35, y - Math.sin(ang) * ts * 0.35, x, y, inner ? f.second : f.color, ts * 0.1);
      dot(ctx, x, y, ts * 0.1, inner ? f.second : f.color);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function line(ctx, x0, y0, x1, y1, color, w) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

import { W, H, TILE } from '../core/constants.js';
import { wrapDeltaX } from '../world/index.js';

/** Lightweight mining / place / spark particles. */
export function makeParticleSystem() {
  return { list: [] };
}

export function spawnBurst(ps, x, y, color, n) {
  n = n || 8;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.5 + Math.random() * 3.5;
    ps.list.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 1.5,
      life: 0.35 + Math.random() * 0.4,
      max: 0.7,
      size: 2 + Math.random() * 3,
      color: color || '#c4a060',
    });
  }
}

export function updateParticles(ps, dt) {
  for (let i = ps.list.length - 1; i >= 0; i--) {
    const p = ps.list[i];
    p.life -= dt;
    if (p.life <= 0) {
      ps.list.splice(i, 1);
      continue;
    }
    p.vy += 12 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

/**
 * Tumbling rounded chips and soft dust puffs. Which one a particle is comes
 * from its size, so nothing extra has to be stored on it.
 */
export function drawParticles(ctx, ps, cam, ts) {
  const unit = ts / TILE;
  ctx.save();
  for (const p of ps.list) {
    const sx = wrapDeltaX(cam.x, p.x) * ts + W / 2;
    const sy = (p.y - cam.y) * ts + H / 2;
    if (sx < -ts || sx > W + ts || sy < -ts || sy > H + ts) continue;
    const fade = Math.max(0, Math.min(1, p.life / p.max));
    const r = p.size * unit * 0.7;
    ctx.fillStyle = p.color;
    if (p.size < 3.1) {
      // dust: grows as it fades, two discs give it a soft edge
      const d = r * (1.5 - fade * 0.5);
      ctx.globalAlpha = fade * 0.3;
      ctx.beginPath();
      ctx.arc(sx, sy, d * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = fade * 0.75;
      ctx.beginPath();
      ctx.arc(sx, sy, d * 0.8, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const a = p.life * 9 + p.size * 5;
    const c = Math.cos(a) * r;
    const s = Math.sin(a) * r;
    // a lopsided pebble with rounded corners
    ctx.globalAlpha = Math.min(1, fade * 1.8);
    ctx.beginPath();
    ctx.moveTo(sx + c, sy + s);
    ctx.quadraticCurveTo(sx + (c - s) * 0.85, sy + (s + c) * 0.85, sx - s * 0.8, sy + c * 0.8);
    ctx.quadraticCurveTo(sx - (c + s) * 0.85, sy - (s - c) * 0.85, sx - c, sy - s);
    ctx.quadraticCurveTo(sx - (c - s) * 0.7, sy - (s + c) * 0.7, sx + s * 0.75, sy - c * 0.75);
    ctx.quadraticCurveTo(sx + (c + s) * 0.85, sy + (s - c) * 0.85, sx + c, sy + s);
    ctx.fill();
    ctx.globalAlpha = fade * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx - r * 0.22, sy - r * 0.25, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

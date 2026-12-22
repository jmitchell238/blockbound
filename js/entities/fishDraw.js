/** Fish, and the fishing line and float. */
import { W, H } from '../core/constants.js';
import { wrapDeltaX } from '../world/index.js';
import { FISH } from './fish.js';
import { OUTLINE } from './draw.js';

const COLORS = {
  silver: { body: '#d5e3ee', fin: '#9fb6c9', belly: '#ffffff' },
  orange: { body: '#ff9a2e', fin: '#e8661c', belly: '#ffd58a' },
  blue: { body: '#3f7fe0', fin: '#2a55b0', belly: '#a8d0ff' },
};

// One picture per kind and size; facing and wiggle are done when it is stamped.
const SPRITES = new Map();
const MAX_SPRITES = 12;
export const fishCacheSize = () => SPRITES.size;

function surface(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** A fish one unit long, centred, facing right. */
function paintBody(g, c) {
  g.lineWidth = 0.07;
  g.lineJoin = 'round';
  g.strokeStyle = OUTLINE;
  const draw = (fill) => { g.fillStyle = fill; g.fill(); g.stroke(); };
  g.beginPath(); g.moveTo(-0.08, -0.2); g.quadraticCurveTo(0, -0.42, 0.16, -0.2); g.closePath(); draw(c.fin);
  g.beginPath(); g.ellipse(0.08, 0, 0.38, 0.25, 0, 0, Math.PI * 2); draw(c.body);
  g.fillStyle = c.belly;
  g.beginPath(); g.ellipse(0.1, 0.1, 0.24, 0.09, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(0.28, -0.05, 0.085, 0, Math.PI * 2); g.fill();
  g.fillStyle = OUTLINE;
  g.beginPath(); g.arc(0.3, -0.05, 0.045, 0, Math.PI * 2); g.fill();
}

function sprite(kind, px) {
  const key = kind + px;
  let img = SPRITES.get(key);
  if (img) return img;
  img = surface(px, px);
  const g = img && img.getContext('2d');
  if (!g) return null;
  g.translate(px / 2, px / 2);
  g.scale(px, px);
  paintBody(g, COLORS[kind]);
  if (SPRITES.size >= MAX_SPRITES) SPRITES.delete(SPRITES.keys().next().value);
  SPRITES.set(key, img);
  return img;
}

export function drawFish(ctx, ents, cam, ts) {
  for (const f of (ents && ents.fish) || []) {
    const sx = wrapDeltaX(cam.x, f.x) * ts + W / 2;
    const sy = (f.y - cam.y) * ts + H / 2;
    if (sx < -ts || sx > W + ts || sy < -ts || sy > H + ts) continue;
    const size = FISH[f.kind].len * ts;
    const c = COLORS[f.kind];
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(f.dir, 1);
    // The tail is the only part that moves.
    ctx.save();
    ctx.translate(-size * 0.27, 0);
    ctx.rotate(Math.sin(f.t * 8) * 0.3);
    ctx.beginPath();
    ctx.moveTo(size * 0.02, 0);
    ctx.lineTo(-size * 0.24, -size * 0.2);
    ctx.lineTo(-size * 0.18, 0);
    ctx.lineTo(-size * 0.24, size * 0.2);
    ctx.closePath();
    ctx.fillStyle = c.fin;
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
    const img = sprite(f.kind, Math.ceil(size * 2));
    if (img) ctx.drawImage(img, -size / 2, -size / 2, size, size);
    else { ctx.scale(size, size); paintBody(ctx, c); }
    ctx.restore();
  }
}

/** The line from the rod's tip, and the float. It bobs while waiting and dips on a bite. */
export function drawFishingLine(ctx, f, player, cam, ts, now) {
  if (!f) return;
  const way = player.facing < 0 ? -1 : 1;
  const hx = wrapDeltaX(cam.x, player.x) * ts + W / 2 + way * ts * 0.52;
  const hy = (player.y - 1.05 - cam.y) * ts + H / 2;
  const tx = wrapDeltaX(cam.x, f.tx + 0.5) * ts + W / 2;
  const water = (f.ty - cam.y) * ts + H / 2 + ts * 0.14;
  // The first moments are the float flying out.
  const k = Math.min(1, f.t / 0.3);
  const bite = f.state === 'bite';
  const bob = bite ? ts * 0.22 + Math.sin(now / 60) * ts * 0.04 : Math.sin(now / 380) * ts * 0.04;
  const x = hx + (tx - hx) * k;
  const y = hy + (water + bob - hy) * k - Math.sin(Math.PI * k) * ts;
  ctx.save();
  ctx.lineCap = 'round';
  const line = () => {
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo((hx + x) / 2, Math.max(hy, y) - (bite ? 0 : ts * 0.15), x, y - ts * 0.2);
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(58,36,24,0.7)'; ctx.lineWidth = 2.4; line();
  ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 1; line();
  const r = ts * 0.17;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  for (const [a0, a1, fill] of [[Math.PI, Math.PI * 2, '#e8453c'], [0, Math.PI, '#ffffff']]) {
    ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
  }
  if (bite) {
    // A splash ring and a shout, so the moment is hard to miss.
    const spread = (now % 500) / 500;
    ctx.strokeStyle = 'rgba(255,255,255,' + (1 - spread) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, water, r + spread * ts * 0.7, (r + spread * ts * 0.7) * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '900 ' + Math.round(ts * 0.8) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = '#ffe27a';
    ctx.strokeText('!', x, water - ts * 0.6);
    ctx.fillText('!', x, water - ts * 0.6);
  }
  ctx.restore();
}

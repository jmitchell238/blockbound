/**
 * The portal: a stone arch with a slow swirl. Painted in a 2 x 3 space (one tile
 * = 1, y down). The stone is still and cached like furniture; the swirl is one
 * pre-drawn sprite turned each frame, so a portal costs a couple of draws.
 */
const OUTLINE = '#2b2233';

/** The doorway inside the frame. */
function opening(g) {
  g.beginPath();
  g.moveTo(0.34, 2.78);
  g.lineTo(0.34, 1.06);
  g.arc(1, 1.06, 0.66, Math.PI, Math.PI * 2);
  g.lineTo(1.66, 2.78);
  g.closePath();
}

export function paintPortalFrame(g) {
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0.04, 2.86);
  g.lineTo(0.04, 1.02);
  g.arc(1, 1.02, 0.96, Math.PI, Math.PI * 2);
  g.lineTo(1.96, 2.86);
  g.closePath();
  g.fillStyle = '#8f98a7';
  g.fill();
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.07;
  g.stroke();

  // Joints between the stones, up the posts and round the arch.
  g.strokeStyle = '#596174';
  g.lineWidth = 0.035;
  g.beginPath();
  for (const y of [1.06, 1.5, 1.94, 2.38]) {
    g.moveTo(0.05, y); g.lineTo(0.34, y);
    g.moveTo(1.66, y); g.lineTo(1.95, y);
  }
  for (let i = 1; i < 6; i++) {
    const a = Math.PI + i * Math.PI / 6;
    g.moveTo(1 + Math.cos(a) * 0.66, 1.06 + Math.sin(a) * 0.66);
    g.lineTo(1 + Math.cos(a) * 0.95, 1.02 + Math.sin(a) * 0.95);
  }
  g.stroke();

  opening(g);
  const deep = g.createLinearGradient(0, 0.4, 0, 2.8);
  deep.addColorStop(0, '#3b2a86');
  deep.addColorStop(1, '#171244');
  g.fillStyle = deep;
  g.fill();
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.07;
  g.stroke();

  // Step, gold keystone and two glass studs: what it is made of.
  g.fillStyle = '#6b7385';
  g.fillRect(0.02, 2.78, 1.96, 0.21);
  g.fillStyle = '#bcc4d0';
  g.fillRect(0.02, 2.78, 1.96, 0.06);
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.045;
  g.strokeRect(0.02, 2.78, 1.96, 0.2);
  g.beginPath();
  g.moveTo(1, 0.02); g.lineTo(1.19, 0.21); g.lineTo(1, 0.44); g.lineTo(0.81, 0.21); g.closePath();
  g.fillStyle = '#ffd04a';
  g.fill();
  g.stroke();
  for (const x of [0.19, 1.81]) {
    g.beginPath();
    g.arc(x, 1.28, 0.085, 0, Math.PI * 2);
    g.fillStyle = '#a8e4ff';
    g.fill();
    g.stroke();
  }
}

let swirl = null;
let halo = null;

function sprite(size, paint) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  paint(g, size / 2);
  return c;
}

function paintSwirl(g, r) {
  g.translate(r, r);
  g.lineCap = 'round';
  for (let arm = 0; arm < 4; arm++) {
    const turn = arm * Math.PI / 2;
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      const a = turn + t * 3.6;
      const d = r * (0.08 + 0.86 * t);
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.035 + 0.07 * t), 0, Math.PI * 2);
      g.fillStyle = arm % 2 ? `rgba(120,230,255,${0.75 - t * 0.5})` : `rgba(214,150,255,${0.85 - t * 0.5})`;
      g.fill();
    }
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.4);
  core.addColorStop(0, 'rgba(255,255,255,0.95)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(-r, -r, r * 2, r * 2);
}

function paintHalo(g, r) {
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(150,120,255,0.75)');
  grad.addColorStop(0.55, 'rgba(120,120,255,0.25)');
  grad.addColorStop(1, 'rgba(120,120,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
}

/** The turning light inside the arch. `angle` in radians. */
export function paintPortalSwirl(g, angle) {
  swirl = swirl || sprite(160, paintSwirl);
  if (!swirl) return;
  g.save();
  opening(g);
  g.clip();
  g.translate(1, 1.62);
  g.scale(0.82, 1.3);
  g.rotate(angle);
  g.drawImage(swirl, -1, -1, 2, 2);
  g.restore();
}

/** Soft light spilling round a portal whose top-left is at (x, y). */
export function drawPortalGlow(ctx, x, y, ts, alpha) {
  halo = halo || sprite(96, paintHalo);
  if (!halo || !(alpha > 0.01)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(halo, x - ts, y - ts * 0.6, ts * 4, ts * 4.2);
  ctx.restore();
}

export function drawPortalSwirl(ctx, x, y, ts, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(ts, ts);
  paintPortalSwirl(ctx, angle);
  ctx.restore();
}

/** The whole portal inside one square, for the hotbar and menus. */
export function drawPortalIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x + s / 6, y);
  ctx.scale(s / 3, s / 3);
  paintPortalFrame(ctx);
  paintPortalSwirl(ctx, 0.6);
  ctx.restore();
}

/** The cover over the screen while travelling; t runs 0..1. */
export function drawTravelSwirl(ctx, W, H, t) {
  const cover = Math.max(0, Math.min(1, Math.sin(Math.PI * t) * 1.7));
  ctx.save();
  ctx.globalAlpha = cover;
  ctx.fillStyle = '#1a1248';
  ctx.fillRect(0, 0, W, H);
  swirl = swirl || sprite(160, paintSwirl);
  if (swirl) {
    const size = Math.hypot(W, H) * (0.55 + 0.6 * Math.sin(Math.PI * t));
    ctx.translate(W / 2, H / 2);
    ctx.rotate(t * 7);
    ctx.drawImage(swirl, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
}

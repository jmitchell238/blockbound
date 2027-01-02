/** Pictures and facts the debug menu draws over the game. Only drawn when asked for. */
import { W, H, TILE, WORLD_H } from '../core/constants.js';
import { CHROME, trayEnd } from './hudLayout.js';
import { wrapX, wrapDeltaX, getLight } from '../world/index.js';
import { infoLines } from '../session/debugTools.js';
import { fitText } from './index.js';

/** Frames since the last time the numbers were worked out. */
const frames = { last: 0, sum: 0, n: 0, worst: 0, since: 0, shown: { fps: 0, ms: 0, worst: 0 } };

function count() {
  const now = performance.now();
  const ms = now - frames.last;
  frames.last = now;
  if (!(ms > 0) || ms > 1000) return frames.shown;
  frames.sum += ms;
  frames.n++;
  frames.worst = Math.max(frames.worst, ms);
  if (now - frames.since > 500) {
    const avg = frames.sum / frames.n;
    frames.shown = { fps: 1000 / avg, ms: avg, worst: frames.worst };
    frames.sum = frames.n = frames.worst = 0;
    frames.since = now;
  }
  return frames.shown;
}

/** Screen place of a world point. */
function view(s) {
  const ts = TILE * (s.cam.zoom || 1);
  return {
    ts,
    x: (wx) => wrapDeltaX(s.cam.x, wx) * ts + W / 2,
    // Already within half a world of the view.
    col: (tx) => (tx - s.cam.x) * ts + W / 2,
    y: (wy) => (wy - s.cam.y) * ts + H / 2,
  };
}

function box(ctx, v, cx, feet, w, h, color) {
  ctx.strokeStyle = color;
  ctx.strokeRect(v.x(cx) - (w * v.ts) / 2, v.y(feet - h), w * v.ts, h * v.ts);
}

const creatures = (ents) => [...ents.animals, ...ents.critters, ...ents.hostiles, ...(ents.fish || [])];

function tiles(s, v, each) {
  const x0 = Math.floor(s.cam.x - W / (2 * v.ts));
  const y0 = Math.max(0, Math.floor(s.cam.y - H / (2 * v.ts)));
  for (let y = y0; y <= Math.min(WORLD_H - 1, y0 + Math.ceil(H / v.ts) + 1); y++) {
    for (let x = x0; x <= x0 + Math.ceil(W / v.ts) + 1; x++) each(x, y);
  }
}

export function drawOverlay(ctx, s) {
  const d = s.dbg;
  if (!d) return;
  const frame = count();
  d.frame = frame;
  const show = d.show || {};
  const v = view(s);
  const { player, ents, world } = s;
  ctx.save();
  ctx.lineWidth = 1;
  if (show.grid) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    tiles(s, v, (x, y) => ctx.strokeRect(v.col(x), v.y(y), v.ts, v.ts));
  }
  if (show.light) {
    ctx.font = '700 9px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    tiles(s, v, (x, y) => {
      const n = String(getLight(world, wrapX(x), y));
      const cx = v.col(x + 0.5);
      const cy = v.y(y + 0.5);
      ctx.strokeText(n, cx, cy);
      ctx.fillStyle = n > 7 ? '#ffe58a' : '#9fd2ff';
      ctx.fillText(n, cx, cy);
    });
    ctx.lineWidth = 1;
  }
  if (show.rooms && d.room) {
    ctx.fillStyle = d.room.ok ? 'rgba(90,255,140,0.28)' : 'rgba(255,110,110,0.28)';
    // An open sky is not a room: only the part near him is shaded.
    for (const key of d.room.cells) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(v.x(x), v.y(y), v.ts + 0.5, v.ts + 0.5);
    }
  }
  if (show.rooms && world.meta.villages) {
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 2;
    for (const q of world.meta.villages) ctx.strokeRect(v.x(q.cx + 0.5) - q.half * v.ts, v.y(q.g - 10), q.half * 2 * v.ts, 12 * v.ts);
    ctx.lineWidth = 1;
  }
  if (show.hitboxes) {
    ctx.lineWidth = 1.5;
    box(ctx, v, player.x, player.y, player.w, player.h, '#00ffff');
    for (const a of ents.animals) box(ctx, v, a.x, a.y, a.w, a.h, '#7dff6a');
    for (const a of ents.critters) box(ctx, v, a.x, a.y, a.w, a.h, '#7dff6a');
    for (const a of ents.hostiles) box(ctx, v, a.x, a.y, a.w, a.h, '#ff5a5a');
    for (const a of ents.fish || []) box(ctx, v, a.x, a.y + (a.h || 0.3) / 2, a.w || 0.5, a.h || 0.3, '#6ab8ff');
    for (const a of ents.drops) box(ctx, v, a.x, a.y, 0.3, 0.3, '#ffd34d');
    for (const a of s.folk || []) box(ctx, v, a.x, a.y, a.w || 0.6, a.h || 1.5, '#d98cff');
  }
  if (show.states) {
    ctx.font = '700 10px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const a of [...creatures(ents), ...(s.folk || [])]) {
      const words = [a.kind || (a.resident && a.resident.kind), a.state, a.tame ? 'tame' : '', a.egg ? 'egg' : ''].filter(Boolean).join(' ');
      const x = v.x(a.x);
      const y = v.y(a.y - (a.h || 1)) - 4;
      const wide = Math.min(140, ctx.measureText(words).width + 6);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x - wide / 2, y - 10, wide, 13);
      ctx.fillStyle = '#ffffff';
      fitText(ctx, words, x, y, wide - 4);
    }
  }
  if (show.camera) {
    ctx.strokeStyle = '#ff4df0';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.beginPath();
    ctx.moveTo(W / 2 - 9, H / 2);
    ctx.lineTo(W / 2 + 9, H / 2);
    ctx.moveTo(W / 2, H / 2 - 9);
    ctx.lineTo(W / 2, H / 2 + 9);
    ctx.stroke();
  }
  // There is no other picture of being on fire.
  if (d.fire > 0) {
    const t = performance.now() / 90;
    for (let i = 0; i < 5; i++) {
      const x = v.x(player.x) + (i - 2) * 4.5;
      const y = v.y(player.y) - 4 - (i % 2) * 7;
      const high = 14 + Math.sin(t + i * 2) * 5;
      ctx.fillStyle = i % 2 ? '#ffd23f' : '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.quadraticCurveTo(x - 3, y - high * 0.6, x, y - high);
      ctx.quadraticCurveTo(x + 3, y - high * 0.6, x + 4, y);
      ctx.fill();
    }
  }
  if (show.info) panel(ctx, infoLines(s, frame));
  ctx.restore();
}

/** The facts, top left under the Menu button. */
function panel(ctx, lines) {
  const narrow = W < H;
  const x = 6 + CHROME.left;
  // Below the tour card and any opened buttons.
  const opened = trayEnd(W, H);
  const y = Math.max((narrow ? 214 : 120) + CHROME.top, opened && opened + 6);
  const wide = Math.min(narrow ? W - 12 : 360, W - 12) - CHROME.left - CHROME.right;
  ctx.fillStyle = 'rgba(0,0,0,0.68)';
  ctx.fillRect(x, y, wide, lines.length * 14 + 8);
  ctx.font = '600 11px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#d8ffe4';
  lines.forEach((line, i) => fitText(ctx, line, x + 6, y + 15 + i * 14, wide - 12));
}

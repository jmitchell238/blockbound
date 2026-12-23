/**
 * The red panda from painted art: a puppet for standing and walking, whole
 * pictures for everything else. Creature units (100 = hitbox height, feet at
 * the origin, facing +x); inside, "sheet units" are pixels of the pose pictures.
 */
import { fillPath, part, oval, footAt, vitals, creatureSpace, drawMobShadow } from './draw.js';
import { pose as animalPose, collar, hearts, chunk } from './animalDraw.js';
import { wrapDeltaX } from '../world/index.js';
import { BOXES, blit, pandaArtReady } from './redpandaArt.js';
import { drawPlainPanda, zzz } from './redpandaPlain.js';

/** Creature units to one sheet pixel. One number for every pose, so it never grows or shrinks. */
export const K = 0.56;

// Whole pictures: `ax` is the column that stands over the feet, the bottom row
// is the ground. `collar` is [x, y, rx, ry, turn] in the picture; where paws or
// bamboo are in the way, a `bow` by the ear marks a friend instead.
export const POSES = {
  sit: { ax: 86, shadow: 92, collar: [97, 131, 28, 10, 0] },
  sitShut: { ax: 86, shadow: 92, collar: [97, 131, 28, 10, 0] },
  munch: { ax: 86, shadow: 92, bow: [57, 37, -0.5] },
  munchShut: { ax: 86, shadow: 92, bow: [57, 37, -0.5] },
  petted: { ax: 80, shadow: 92, collar: [80, 134, 26, 9, -0.22] },
  nap: { ax: 115, shadow: 110, bow: [112, 47, -0.45] },
  // Standing up: halfway, then tall. The three tall ones share a size and a foot place.
  rise: { ax: 135, shadow: 84, collar: [163, 122, 22, 8, 0.3], heart: 150 },
  rear: { ax: 145, shadow: 82, collar: [156, 123, 27, 8, -0.08], heart: 180 },
  rearShut: { ax: 145, shadow: 82, collar: [156, 123, 27, 8, -0.08], heart: 180 },
  rearHappy: { ax: 145, shadow: 82, collar: [156, 123, 27, 8, -0.08], heart: 180 },
  back: { ax: 112, shadow: 84, collar: [146, 122, 25, 9, -0.15] },
  leap: { ax: 124, shadow: 80, collar: [184, 122, 20, 9, -0.3] },
};

// ─── The walk ───────────────────────────────────────────────────────────────

export const STRIDE = 46;   // how far a paw travels on the ground, sheet units
export const DUTY = 0.64;   // the share of a step it is down
export const LIFT = 13;
export const CYCLE = STRIDE / DUTY;   // ground covered by one full step
const HIP = 52;

// Far legs first. `off` is the leg's place in the four beat walk:
// near hind, near fore, far hind, far fore.
export const LEGS = [
  { name: 'hindleg', x: -10, y: -4, off: 0.5, ax: 90, sx: 0.25, sy: 0.24, far: true },
  { name: 'foreleg', x: 46, y: -4, off: 0.25, ax: 85, sx: 0.25, sy: 0.24, far: true },
  { name: 'hindleg', x: -42, y: 0, off: 0, ax: 90, sx: 0.26, sy: 0.25 },
  { name: 'foreleg', x: 22, y: 0, off: 0.75, ax: 85, sx: 0.26, sy: 0.25 },
];

/** Sheet units walked for this many tiles. */
export const toSheet = (tiles, h) => tiles * (100 / (K * h));

/** Where a paw is: [ahead of its rest, above it (negative)]. */
export const paw = (dist, off) => footAt(dist / CYCLE + off, STRIDE, LIFT, DUTY);

// ─── What to show ───────────────────────────────────────────────────────────

/** The picture for this moment: 'walk' and 'stand' are the puppet. */
export function pickPose(m, t, air) {
  if (air) return 'leap';
  if (m.moving) return 'walk';
  if (m.state === 'eat') return 'munch';
  if (m.loveT > 0) return 'petted';
  if (m.state === 'nap' || m.state === 'munch' || m.state === 'sit' || m.state === 'rear') return m.state;
  return t % 13 > 10.6 ? 'back' : 'stand';
}

// Timing for the drawing only; kept off the animal, so it is never saved.
const SEEN = new WeakMap();

function track(m, now) {
  let s = SEEN.get(m);
  if (!s) {
    s = { x: m.x, y: m.y, now, dist: 0, amp: m.moving ? 1 : 0, fall: 0, pose: '', since: -1e9, up: false, turned: -1e9 };
    SEEN.set(m, s);
  }
  const dt = Math.min(0.1, (now - s.now) / 1000);
  const dx = Math.abs(wrapDeltaX(s.x, m.x));
  if (dx < 1) s.dist += toSheet(dx, m.h);
  if (dt > 0) {
    s.fall = (m.y - s.y) / dt > 3 ? 0.08 : Math.max(0, s.fall - dt);
    s.amp = Math.max(0, Math.min(1, s.amp + (m.moving ? dt : -dt) * 7));
    s.now = now;
    s.y = m.y;
  }
  s.x = m.x;
  return s;
}

// ─── Drawing ────────────────────────────────────────────────────────────────

export function drawRedPanda(ctx, m, ts) {
  if (!pandaArtReady()) { drawPlainPanda(ctx, m, ts); return; }
  const v = vitals(m);
  const now = performance.now();
  const s = track(m, now);
  let name = pickPose(m, v.t, m.hopT > 0 || s.fall > 0);
  if (name === 'stand' && s.amp > 0) name = 'walk';
  // halfway for a moment on the way up and down
  if ((name === 'rear') !== s.up) { s.up = !s.up; s.turned = now; }
  if (now - s.turned < 160 && name !== 'walk' && name !== 'leap') name = 'rise';
  // eyes and chewing are the same pose, so they do not squash
  if (s.pose && s.pose !== name && !(isPuppet(name) && isPuppet(s.pose))) s.since = now;
  s.pose = name;

  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, isPuppet(name) ? 100 : POSES[name].shadow);
  ctx.translate(0, -animalPose(m).hop);
  const flash = m.hurtT > 0 ? (Math.sin(now / 35) > 0 ? 0.75 : 0.25) : 0;
  // a short soft squash, so a new pose does not pop
  const k = (now - s.since) / 150;
  const squash = k >= 0 && k < 1 ? Math.sin(Math.PI * k) : 0;
  ctx.save();
  if (squash) ctx.scale(1 + 0.05 * squash, 1 - 0.08 * squash);
  // screen pixels to one sheet pixel, taken before anything moves or breathes
  const at = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const res = at ? Math.hypot(at.a, at.b) * K : 1;
  if (isPuppet(name)) puppet(ctx, m, v, s, res, flash);
  else picture(ctx, m, v, name, res, flash);
  ctx.restore();
  hearts(ctx, m, (POSES[name] && POSES[name].heart) || 122);
  ctx.restore();
}

const isPuppet = (name) => name === 'walk' || name === 'stand';

/** Draw part `name` so that its point (ax, ay) lands on (x, y). */
function place(ctx, name, ax, ay, x, y, sx, sy, res, flash, variant, turn) {
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  ctx.scale(sx, sy);
  const r = res * Math.max(sx, sy);
  blit(ctx, name, -ax, -ay, r, variant);
  if (flash) {
    ctx.globalAlpha = flash;
    blit(ctx, name, -ax, -ay, r, variant === 'soft' ? 'softhurt' : 'hurt');
  }
  ctx.restore();
}

function puppet(ctx, m, v, s, res, flash) {
  const amp = s.amp;
  const ph = s.dist / CYCLE;
  const still = 1 - amp;
  // two soft bobs to a step, or slow breathing
  const bob = amp * (1 - Math.cos(ph * Math.PI * 4)) * 1.3 + still * (v.breath + 1) * 0.6;
  const sway = amp * Math.sin(ph * Math.PI * 2 - 1.6) * 0.085 + still * Math.sin(v.t * 1.5) * 0.09;

  ctx.save();
  ctx.scale(K, K);
  place(ctx, 'tail', 250, 250, -36, -62 - bob, 0.38, 0.4, res, flash, '', 0.08 + sway);
  LEGS.filter(l => l.far).forEach(l => leg(ctx, l, s, bob, res, flash));
  // The near thigh stands out behind the body, so it is there in full as well as melting into it.
  leg(ctx, LEGS[2], s, bob, res, flash, '');
  const swell = still * v.breath * 0.012;
  place(ctx, 'body', 155, 108, 5, -56 - bob, 0.42 * (1 - swell), 0.36 * (1 + swell), res, flash, '',
    amp * Math.sin(ph * Math.PI * 4) * 0.012);
  LEGS.filter(l => !l.far).forEach(l => leg(ctx, l, s, bob, res, flash));
  ctx.restore();

  const hx = 49;
  const hy = -112 - bob * 0.45;
  if (m.tame) collar(ctx, m, 39 * K, (hy + 51) * K, 21 * K * 1.4, 11 * K * 1.3, -0.12);
  const happy = m.tame && v.t % 7 < 1.3;
  const face = v.blink || m.loveT > 0 ? 'headShut' : happy && still > 0.5 ? 'headOpen' : 'head';
  // the head stays level while walking, and tips now and then at rest
  const tilt = still * (Math.sin(v.t * 0.7) ** 3) * 0.09;
  ctx.save();
  ctx.scale(K, K);
  // turned about the neck
  ctx.translate(hx - 20, hy + 45);
  ctx.rotate(tilt);
  place(ctx, face, 150, 135, 20, -45, 0.445, 0.445, res, flash);
  ctx.restore();
}

/**
 * A leg swings from the hip. It leans part of the way and is sheared the rest,
 * so the paw stays flat and lands exactly where the walk wants it.
 */
function leg(ctx, l, s, bob, res, flash, variant = l.far ? 'far' : 'soft') {
  const [sx, sy] = s.amp > 0 ? paw(s.dist, l.off) : [0, 0];
  const fx = sx * s.amp;
  const lift = -sy * s.amp;
  const up = lift / LIFT;
  const hipY = l.y - HIP - bob;
  const tall = HIP + bob;
  const fore = l.name === 'foreleg';
  const turn = -0.55 * Math.atan2(fx, tall) + up * (fore ? 0.12 : 0.3);
  const rx = -HIP * Math.sin(turn);
  const ry = HIP * Math.cos(turn);
  ctx.save();
  ctx.translate(l.x, hipY);
  ctx.transform(1, 0, (fx - rx) / ry, (tall - lift) / ry, 0, 0);
  ctx.rotate(turn);
  // the front paw curls while it is well off the ground
  if (fore && up > 0.6) {
    place(ctx, 'forelegBent', 66, 0, -4, HIP - 269 * l.sy + 1, l.sx * 1.04, l.sy * 1.04, res, flash, variant);
  } else {
    place(ctx, l.name, l.ax, BOXES[l.name][3], 0, HIP, l.sx, l.sy, res, flash, variant);
  }
  ctx.restore();
}

const MUNCH_NECK = 122;

function picture(ctx, m, v, pose, res, flash) {
  let name = pose;
  const munch = pose === 'munch';
  if (pose === 'sit' && v.blink) name = 'sitShut';
  if (pose === 'rear') name = v.blink ? 'rearShut' : m.tame ? 'rearHappy' : 'rear';
  if (munch && (v.blink || Math.sin(v.t * 0.9) > 0.55)) name = 'munchShut';
  const P = POSES[name];
  const h = BOXES[name][3];
  // breathing: a small stretch from the feet
  const swell = pose === 'leap' || pose === 'rise' ? 0 : v.breath * (pose === 'nap' ? 0.022 : 0.012);
  const sway = pose === 'petted' ? Math.sin(v.t * 5) * 0.035 : pose === 'rear' ? Math.sin(v.t * 2.3) * 0.03 : 0;
  ctx.save();
  ctx.scale(K, K);
  if (sway) ctx.rotate(sway);
  ctx.scale(1 - swell * 0.4, 1 + swell);
  const x = -P.ax;
  const paint = (variant) => {
    if (!munch) { blit(ctx, name, x, -h, res, variant); return; }
    // chewing: the head alone dips a touch
    const chew = 1 - Math.abs(Math.sin(v.t * 11)) * 0.022;
    blit(ctx, name, x, -h, res, variant, MUNCH_NECK, h);
    ctx.save();
    ctx.translate(0, MUNCH_NECK - h);
    ctx.scale(1, chew);
    blit(ctx, name, x, -MUNCH_NECK, res, variant, 0, MUNCH_NECK + 1);
    ctx.restore();
  };
  paint('');
  if (flash) {
    ctx.globalAlpha = flash;
    paint('hurt');
    ctx.globalAlpha = 1;
  }
  if (m.tame) {
    ctx.scale(1 / K, 1 / K);
    if (P.collar) {
      const [cx, cy, rx, ry, turn] = P.collar;
      collar(ctx, m, (x + cx) * K, (cy - h) * K, rx * K, ry * K, turn);
    } else bow(ctx, m, (x + P.bow[0]) * K, (P.bow[1] - h) * K, P.bow[2]);
  }
  ctx.restore();

  if (munch) leaves(ctx, v.t, (x + 122) * K, (112 - h) * K);
  if (pose === 'nap') zzz(ctx, v.t, 18, -90);
}

/** A red ribbon with a gold bead, for the poses a collar would not sit on. */
function bow(ctx, m, x, y, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  chunk(ctx, m, 'pandaBow', -16, -12, 32, 28, (g) => {
    for (const d of [-1, 1]) {
      part(g, (c) => { c.moveTo(0, 0); c.lineTo(d * 12, -7); c.quadraticCurveTo(d * 15, 0, d * 12, 7); c.closePath(); }, '#e2434b', '#b8262f');
    }
    part(g, (c) => oval(c, 0, 0, 4.2, 4.2), '#ffd24a', '#d99a1e');
  });
  ctx.restore();
}

/** Crumbs of bamboo leaf falling from the mouth. */
function leaves(ctx, t, x, y) {
  for (let i = 0; i < 2; i++) {
    const f = (t * 0.8 + i * 0.5) % 1;
    fillPath(ctx, (c) => oval(c, x + f * 14 + i * 5, y + f * -y * 0.9, 3.4, 1.7, f * 5), '#8fc94a');
  }
}

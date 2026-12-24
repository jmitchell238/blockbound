/**
 * Paints the hero with paths. Everything here works in "hero heights" with the
 * feet at the origin; drawHero scales that up to canvas units.
 */
import { animate } from './animator.js';
import { armCoversEyes, clamp, coversEyes } from './pose.js';
import { tone } from './gear.js';
import { LINE, OUT, R, TAU, ell, headLine, headShape, paint } from './ink.js';
import { BRAIDS, PIGTAILS, SIDE_BRAID, drawHairBehind, drawHairFront, paintHairShadow, paintStyleBack, paintStyleFront } from './hair.js';
import { drawHood, drawSkirt, drawTopDetail } from './outfit.js';
import { drawBib } from './garments.js';
import { RAINBOOTS, drawNewHat, drawShoe, rainShaft } from './accessories.js';
import {
  CAPE, PACK, WINGS, drawCape, drawFaceExtra, drawHeadExtra, drawNeck, drawPack, drawWatch, drawWings,
} from './extras.js';

const BASE = {
  iris: '#7a4322', nose: '#cf8660', blush: 'rgba(240,104,92,0.34)',
  cloth: '#4373b8', clothLo: '#38639f', clothHi: '#6f98cf', stripe: '#f9d9cb',
  sock: '#f4f1e8', sockFar: '#c9c4b8', accent: '#e2457c', accentLo: '#b32f5e',
  skin: '#f8c9a1', skinLo: '#e5a57d', skinFar: '#d99c74', skinFarLo: '#c08260',
  shirt: '#ea6340', shirtHi: '#f7875c', shirtLo: '#cb4a30', shirtFar: '#b9452d', shirtFarLo: '#96331f',
  jean: '#4373b8', jeanLo: '#38639f', jeanFar: '#33589a', jeanFarLo: '#2b4b83',
  cuff: '#93badf', cuffFar: '#6d90bd',
  boot: '#8a5530', bootLo: '#663c21', bootFar: '#69401f', bootFarLo: '#4d2d16', sole: '#4a2d1b',
  hair: '#80462a', hairLo: '#5d301c', hairHi: '#ae6a3c', hairShine: '#cc8a52',
};
// What he has on for this draw; paintHero swaps them and puts them back.
let C = BASE;
let GEAR = null;
let PATHS = null;                   // head shapes, built on first draw

/** Tapered round-ended segment, always wound the same way so unions fill. */
function capsule(path, ax, ay, ra, bx, by, rb) {
  const th = Math.atan2(by - ay, bx - ax);
  const d = Math.hypot(bx - ax, by - ay);
  if (d <= Math.abs(ra - rb) + 1e-4) {
    const r = Math.max(ra, rb);
    path.moveTo(ax + r, ay);
    path.arc(ax, ay, r, 0, TAU);
    return;
  }
  const off = Math.acos((ra - rb) / d);
  path.moveTo(ax + Math.cos(th + off) * ra, ay + Math.sin(th + off) * ra);
  path.arc(ax, ay, ra, th + off, th - off + TAU);
  path.arc(bx, by, rb, th - off, th + off);
  path.closePath();
}

function union(segs, grow, shift, lx, thin) {
  const p = new Path2D();
  for (const [ax, ay, ra, bx, by, rb] of segs) {
    // The shaded strip is a narrower capsule pushed toward the lower right.
    const oa = ra * shift, ob = rb * shift;
    capsule(p, ax + oa * 0.75 * lx, ay + oa * 0.65, ra * thin + grow,
      bx + ob * 0.75 * lx, by + ob * 0.65, rb * thin + grow);
  }
  return p;
}

/**
 * A jointed limb. The outline is the same shape grown a little and filled
 * first, so parts that overlap merge and a joint never shows a seam. Filling
 * twice is far cheaper than stroking and clipping every frame.
 */
function limb(ctx, segs, base, shade, lx) {
  ctx.fillStyle = OUT;
  ctx.fill(union(segs, LINE, 0, lx, 1));
  ctx.fillStyle = base;
  ctx.fill(union(segs, 0, 0, lx, 1));
  ctx.fillStyle = shade;
  ctx.fill(union(segs, 0, 0.57, lx, 0.42));
}

/**
 * A limb as one smooth curve through its joint, so a bent knee or elbow is a
 * bend and not two sticks. The curve passes most of the way to the joint.
 */
function curve(a, j, b) {
  const cx = j.x + (j.x - (a.x + b.x) / 2) * 0.42;
  const cy = j.y + (j.y - (a.y + b.y) / 2) * 0.42;
  const at = (t) => {
    const u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
      y: u * u * a.y + 2 * u * t * cy + t * t * b.y,
    };
  };
  // A nearly straight limb needs few pieces, and most of them are.
  const bend = Math.hypot(j.x - (a.x + b.x) / 2, j.y - (a.y + b.y) / 2);
  at.pieces = bend < 0.022 ? 2 : bend < 0.055 ? 4 : 6;
  return at;
}

/** Capsule list along a curve from 0 to `end`, tapering r0 -> r1 -> r2. */
function taper(at, end, r0, r1, r2) {
  const N = at.pieces;
  const segs = [];
  let q = at(0), r = r0;
  for (let i = 1; i <= N; i++) {
    const f = i / N;
    const n = at(f * end);
    const rn = f < 0.55 ? r0 + (r1 - r0) * (f / 0.55) : r1 + (r2 - r1) * ((f - 0.55) / 0.45);
    segs.push([q.x, q.y, r, n.x, n.y, rn]);
    q = n; r = rn;
  }
  return segs;
}

// ---------------------------------------------------------------- legs, torso

function drawBoot(ctx, leg, far, lx) {
  ctx.save();
  ctx.translate(leg.ankle.x, leg.ankle.y);
  ctx.rotate(leg.footA);
  const shoe = GEAR ? GEAR.shoe | 0 : 0;
  if (shoe) drawShoe(ctx, C, shoe, far, ankleColor(far), far ? C.skinFar : C.skin);
  else drawLaceBoot(ctx, far);
  if (GEAR && GEAR.boots) bootPlate(ctx, far);
  if (GEAR && GEAR.wings) bootWing(ctx, far);
  ctx.restore();
}

/** What shows between a low shoe and the hem above it. */
function ankleColor(far) {
  if (GEAR.tights) return GEAR.tights[far ? 2 : 0];
  if (GEAR.bare) return far ? C.skinFar : C.skin;
  return far ? C.jeanFar : C.jean;
}

function drawLaceBoot(ctx, far) {
  const p = new Path2D();
  p.moveTo(-0.048, -0.028);
  p.quadraticCurveTo(0, -0.046, 0.04, -0.026);
  p.bezierCurveTo(0.052, -0.008, 0.1, -0.012, 0.102, 0.022);
  p.quadraticCurveTo(0.103, 0.045, 0.072, 0.045);
  p.lineTo(-0.036, 0.045);
  p.quadraticCurveTo(-0.063, 0.043, -0.056, 0.012);
  p.closePath();
  paint(ctx, p, far ? C.bootFar : C.boot);
  ctx.fillStyle = C.sole;
  ctx.beginPath();
  ctx.moveTo(-0.055, 0.024);
  ctx.quadraticCurveTo(0.02, 0.032, 0.1, 0.026);
  ctx.quadraticCurveTo(0.1, 0.045, 0.072, 0.045);
  ctx.lineTo(-0.036, 0.045);
  ctx.quadraticCurveTo(-0.055, 0.042, -0.055, 0.024);
  ctx.fill();
  if (!far) {
    ctx.strokeStyle = 'rgba(255,214,170,0.55)';
    ctx.lineWidth = 0.011;
    ctx.beginPath();
    ctx.moveTo(0.042, -0.006);
    ctx.quadraticCurveTo(0.068, -0.004, 0.08, 0.008);
    ctx.stroke();
  }
}

function drawLeg(ctx, leg, far, lx, hip) {
  const { knee: k, ankle: a } = leg;
  drawBoot(ctx, leg, far, lx);
  const at = curve(leg.hip, k, a);
  // Shorts, skirts and dresses leave the leg bare, down to a sock.
  const bare = !!(GEAR && GEAR.bare);
  const segs = bare ? taper(at, 0.87, 0.052, 0.042, 0.037) : taper(at, 0.87, 0.063, 0.049, 0.045);
  // The seat of his jeans belongs to the near leg so there is no hip gap.
  const seat = hip && [hip.x - 0.032, hip.y - 0.012, 0.06, hip.x + 0.032, hip.y - 0.012, 0.06];
  const tights = GEAR && GEAR.tights;
  if (tights) {
    const snug = taper(at, 0.9, 0.055, 0.043, 0.037);
    if (seat) snug.push(seat);
    limb(ctx, snug, tights[far ? 2 : 0], tights[far ? 3 : 1], lx);
  } else if (bare) {
    limb(ctx, segs, far ? C.skinFar : C.skin, far ? C.skinFarLo : C.skinLo, lx);
    if (GEAR.shorts) {
      const short = taper(at, 0.46, 0.067, 0.058, 0.056);
      if (seat) short.push(seat);
      limb(ctx, short, far ? C.jeanFar : C.jean, far ? C.jeanFarLo : C.jeanLo, lx);
    }
  } else {
    if (seat) segs.push(seat);
    limb(ctx, segs, far ? C.jeanFar : C.jean, far ? C.jeanFarLo : C.jeanLo, lx);
  }
  const shoe = GEAR ? GEAR.shoe | 0 : 0;
  if (shoe === RAINBOOTS) rainShaft(ctx, C, at, far);
  // Turned-up cuff, square across the shin. Leggings and low shoes on bare legs have none.
  else if (!tights && !(bare && (shoe === 1 || shoe === 3))) drawCuff(ctx, at, far, bare);
  if (GEAR && GEAR.legs) legPlate(ctx, at, far);
}

function drawCuff(ctx, at, far, bare) {
  const c0 = at(0.84), c1 = at(0.9);
  ctx.save();
  ctx.translate(c0.x, c0.y);
  ctx.rotate(Math.atan2(c1.y - c0.y, c1.x - c0.x) - Math.PI / 2);
  const q = new Path2D();
  q.moveTo(-0.052, -0.022);
  q.quadraticCurveTo(0, -0.012, 0.052, -0.022);
  q.quadraticCurveTo(0.062, 0.004, 0.052, 0.02);
  q.quadraticCurveTo(0, 0.033, -0.052, 0.02);
  q.quadraticCurveTo(-0.062, 0.004, -0.052, -0.022);
  paint(ctx, q, bare ? (far ? C.sockFar : C.sock) : far ? C.cuffFar : C.cuff, LINE * 0.8);
  ctx.restore();
}

/** Into the torso's frame: the hips at the origin, leaning with him. */
function torsoFrame(ctx, J) {
  const { hip, chest } = J;
  ctx.translate(hip.x, hip.y);
  ctx.rotate(Math.atan2(chest.x - hip.x, hip.y - chest.y));
  ctx.scale(1, 0.91);
}

/** How far a cape streams out behind, by what he is doing. */
const BLOW = { walk: 0.3, run: 0.75, skid: 0.5, jump: 0.7, apex: 0.8, fall: 1, fly: 1, swim: 0.9, row: 0.2 };

/** Wings, a backpack or a cape, worn behind him. */
function drawOnBack(ctx, J, { v, color }) {
  ctx.save();
  torsoFrame(ctx, J);
  if (v === WINGS) {
    const aloft = J.clip === 'fly' || J.clip === 'jump' || J.clip === 'apex' || J.clip === 'fall';
    drawWings(ctx, color, aloft ? Math.abs(Math.sin(performance.now() / 110)) : 0);
  } else if (v === PACK) drawPack(ctx, color);
  else {
    // Sat down, its hem is drawn up to lie on the seat instead of hanging through it.
    const sat = (J.pose && J.pose.sat) || 0;
    const sway = swing(J, J.lean, 0.8);
    drawCape(ctx, color, BLOW[J.clip] || 0, { x: sway.x + 0.04 * sat, y: sway.y - 0.24 * sat });
  }
  ctx.restore();
}

function drawTorso(ctx, J, lx) {
  ctx.save();
  torsoFrame(ctx, J);
  const tw = J.twist * 0.008;
  const p = new Path2D();
  p.moveTo(-0.092, -0.038);
  p.bezierCurveTo(-0.11, -0.12, -0.118, -0.2, -0.082 + tw, -0.238);
  p.quadraticCurveTo(-0.05, -0.268, 0.008, -0.268);
  p.quadraticCurveTo(0.066 - tw, -0.268, 0.09 - tw, -0.228);
  p.bezierCurveTo(0.12, -0.175, 0.095, -0.1, 0.098, -0.038);
  p.quadraticCurveTo(0.005, -0.004, -0.092, -0.038);
  p.closePath();
  const top = (GEAR && GEAR.top) || 0;
  const [shirt, shirtHi, shirtLo] = (GEAR && GEAR.body) || [C.shirt, C.shirtHi, C.shirtLo];
  if (top === 2) drawHood(ctx, C);
  paint(ctx, p, shirt);
  // Shade down whichever side is away from the light.
  const sh = new Path2D();
  if (lx > 0) {
    sh.moveTo(0.078, -0.232);
    sh.bezierCurveTo(0.12, -0.17, 0.095, -0.1, 0.098, -0.038);
    sh.quadraticCurveTo(0.05, -0.018, 0.0, -0.022);
    sh.quadraticCurveTo(0.07, -0.05, 0.068, -0.11);
    sh.quadraticCurveTo(0.082, -0.18, 0.078, -0.232);
  } else {
    sh.moveTo(-0.074, -0.232);
    sh.bezierCurveTo(-0.118, -0.18, -0.11, -0.12, -0.092, -0.038);
    sh.quadraticCurveTo(-0.045, -0.018, 0.0, -0.022);
    sh.quadraticCurveTo(-0.066, -0.05, -0.064, -0.11);
    sh.quadraticCurveTo(-0.08, -0.18, -0.074, -0.232);
  }
  ctx.fillStyle = shirtLo;
  ctx.fill(sh);
  // Hem, collar, a soft fold and a light patch high on the chest.
  ctx.lineCap = 'round';
  ctx.strokeStyle = shirtLo;
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(-0.08, -0.05);
  ctx.quadraticCurveTo(0.005, -0.022, 0.086, -0.05);
  ctx.moveTo(-0.06, -0.11);
  ctx.quadraticCurveTo(-0.03, -0.09, 0.012, -0.098);
  ctx.stroke();
  ctx.strokeStyle = shirtHi;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.072 * lx + 0.004, -0.19);
  ctx.quadraticCurveTo(-0.064 * lx + 0.004, -0.228, -0.028 * lx + 0.004, -0.24);
  ctx.stroke();
  ctx.strokeStyle = shirtLo;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.035, -0.256);
  ctx.quadraticCurveTo(0.025, -0.215, 0.07, -0.252);
  ctx.stroke();
  if (top) drawTopDetail(ctx, C, top, p);
  if (GEAR && GEAR.overalls) drawBib(ctx, C.jean, C.cuff, '#ffd84a');
  if (GEAR && GEAR.bib) {
    const bib = new Path2D();
    bib.moveTo(-0.045, -0.215);
    bib.lineTo(0.062, -0.215);
    bib.lineTo(0.07, -0.13);
    bib.quadraticCurveTo(0.1, -0.08, 0.095, -0.036);
    bib.quadraticCurveTo(0.005, -0.004, -0.088, -0.036);
    bib.quadraticCurveTo(-0.08, -0.1, -0.052, -0.13);
    bib.closePath();
    paint(ctx, bib, GEAR.bib, LINE * 0.6);
  }
  if (GEAR && GEAR.chest) chestPlate(ctx, lx);
  const ex = GEAR && GEAR.extras;
  // A backpack's strap and a cape's clasp go on over the shirt, then what is round the neck.
  if (ex && ex.back && ex.back.v !== WINGS) drawNeck(ctx, ex.back.v, ex.back.color, STILL);
  if (ex && ex.neck) drawNeck(ctx, ex.neck.v, ex.neck.color, swing(J, J.lean, 0.5));
  ctx.restore();
}

// ---------------------------------------------------------------- arms, item

/** The forearm below a short sleeve: two strokes, far cheaper than a limb. */
function bareArm(ctx, at, far) {
  const a = at(0.2), m = at(0.55), b = at(0.9);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(2 * m.x - (a.x + b.x) / 2, 2 * m.y - (a.y + b.y) / 2, b.x, b.y);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.062 + LINE * 2;
  ctx.stroke();
  ctx.strokeStyle = far ? C.skinFar : C.skin;
  ctx.lineWidth = 0.062;
  ctx.stroke();
}

function drawSleeve(ctx, arm, far, lx) {
  const { shoulder: s, elbow: e, hand: h } = arm;
  const at = curve(s, e, h);
  const short = !!(GEAR && GEAR.short);
  const end = short ? 0.28 : 0.87;
  if (short) bareArm(ctx, at, far);
  const own = GEAR && GEAR.sleeve;
  const color = own ? own[far ? 2 : 0] : far ? C.shirtFar : C.shirt;
  const shade = own ? own[far ? 3 : 1] : far ? C.shirtFarLo : C.shirtLo;
  limb(ctx, short ? taper(at, end, 0.051, 0.048, 0.044) : taper(at, end, 0.05, 0.04, 0.035), color, shade, lx);
  const w = at(end - 0.01), v = at(end - 0.07);
  const wx = w.x, wy = w.y;
  // Cuff rib.
  const d = Math.hypot(w.x - v.x, w.y - v.y) || 1;
  const nx = -(w.y - v.y) / d, ny = (w.x - v.x) / d;
  ctx.lineCap = 'round';
  ctx.strokeStyle = shade;
  ctx.lineWidth = 0.017;
  ctx.beginPath();
  ctx.moveTo(wx + nx * 0.028, wy + ny * 0.028);
  ctx.lineTo(wx - nx * 0.028, wy - ny * 0.028);
  ctx.stroke();
  if (GEAR && GEAR.puff) puffSleeve(ctx, at, far, color, shade);
  if (GEAR && GEAR.chest) shoulderPlate(ctx, s, e, far);
  const watch = !far && GEAR && GEAR.extras && GEAR.extras.wrist;
  if (watch) {
    const p = at(0.65), q = at(0.58);
    drawWatch(ctx, watch.color, p.x, p.y, Math.atan2(p.y - q.y, p.x - q.x));
  }
}

/** A round puff over the top of a short sleeve. */
function puffSleeve(ctx, at, far, color, shade) {
  const a = at(0.02), b = at(0.2);
  const turn = Math.atan2(b.y - a.y, b.x - a.x);
  const p = new Path2D();
  ell(p, b.x * 0.62 + a.x * 0.38, b.y * 0.62 + a.y * 0.38, 0.06, 0.067, turn);
  paint(ctx, p, color, LINE * 0.8);
  ctx.strokeStyle = shade;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  for (const k of [-0.022, 0.022]) {
    const x = b.x + Math.cos(turn) * 0.014, y = b.y + Math.sin(turn) * 0.014;
    ctx.moveTo(x - Math.sin(turn) * k, y + Math.cos(turn) * k);
    ctx.lineTo(x - Math.sin(turn) * k - Math.cos(turn) * 0.03, y + Math.cos(turn) * k - Math.sin(turn) * 0.03);
  }
  ctx.stroke();
}

/** Where the palm sits: just past the wrist. */
export function palmOf(arm) {
  const { elbow: e, hand: h } = arm;
  return { x: h.x, y: h.y, a: Math.atan2(h.y - e.y, h.x - e.x) };
}

function drawPalm(ctx, arm, far) {
  const h = palmOf(arm);
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.a);
  const p = new Path2D();
  ell(p, 0.004, 0, 0.043, 0.038);
  ell(p, -0.006, -0.03, 0.019, 0.015, -0.5);       // thumb
  paint(ctx, p, far ? C.skinFar : C.skin, 0.014);
  ctx.restore();
}

/**
 * A closed hand round whatever he holds. It is painted after the thing and the
 * sleeve, so the handle runs through it and the wrist joins the cuff.
 * `along` is the canvas angle of the handle; the fingers lie across it.
 */
function drawFist(ctx, arm, along) {
  const h = palmOf(arm);
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.save();
  ctx.rotate(h.a);
  const p = new Path2D();
  ell(p, 0.002, 0, 0.046, 0.043);
  paint(ctx, p, C.skin, 0.014);
  ctx.restore();
  ctx.rotate(along);
  // Three gaps between four fingers, curled over the handle from below.
  ctx.strokeStyle = C.skinLo;
  ctx.lineWidth = LINE * 0.6;
  ctx.beginPath();
  for (const x of [-0.018, 0, 0.018]) {
    ctx.moveTo(x, -0.002);
    ctx.quadraticCurveTo(x + 0.006, 0.014, x + 0.001, 0.03);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Canvas rotation of the held icon. At rest it is the caller's restAngle; in a
 * swing the line from grip to icon centre leads the forearm like a real handle.
 */
export function itemAngle(J, item) {
  const rest = (item.restAngle || 0) + Math.sin(J.near.handA) * 0.12;
  // Only tools swing on their handle; a bucket or an apple keeps upright-ish.
  if (!J.actionW || !hasHandle(item)) return rest;
  // Easing into an overhead swing, the wrist turns down and back; the short
  // way round would sweep the pick up across his face. Same angle once there.
  const swing = J.toolA - iconAxis(item) + (J.high > 0.5 ? TAU : 0);
  return rest + (swing - rest) * J.actionW;
}

const gripOf = (item) => [item.gripX == null ? 0.5 : item.gripX, item.gripY == null ? 0.5 : item.gripY];
const iconAxis = (item) => { const [gx, gy] = gripOf(item); return Math.atan2(0.5 - gy, 0.5 - gx); };

function hasHandle(item) {
  const [gx, gy] = gripOf(item);
  return (item.kind === 'tool' || item.kind === 'weapon') && Math.hypot(0.5 - gx, 0.5 - gy) > 0.12;
}

function itemSize(J, item, h) {
  // A touch bigger mid-swing, more so overhead, so it clears his hair.
  const grow = hasHandle(item) ? 1 + (J.actionW || 0) * (0.15 + 0.2 * (J.high || 0)) : 1;
  return (item.size || h * 0.34) * grow;
}

/** Centre of the tool's head (or of whatever he holds), in hero heights. */
export function toolHead(J, item, h, k = 1.5) {
  const [gx, gy] = gripOf(item);
  const a = itemAngle(J, item) + iconAxis(item);
  const reach = Math.hypot(0.5 - gx, 0.5 - gy) * (itemSize(J, item, h) / h) * k;
  return { x: J.near.hand.x + Math.cos(a) * reach, y: J.near.hand.y + Math.sin(a) * reach };
}

/**
 * Outline points of what he holds, as [along, across] in multiples of the grip
 * to icon-centre distance. Tools use the pickaxe's crescent, the widest head
 * in items.js; a sword is long and narrow.
 */
const OUTLINE = {
  tool: [[0.4, 0], [0.8, 0], [1.2, 0], [1.6, 0], [2.17, 0], [1.17, 1.25], [1.56, 1.06], [1.92, 0.67],
    [1.17, -1.25], [1.56, -1.06], [1.92, -0.67]],
  weapon: [[0.4, 0], [0.8, 0], [1.2, 0], [1.6, 0], [2, 0], [2.4, 0], [0.7, 0.5], [0.7, -0.5]],
  other: [[0.4, 0], [1, 0], [1.5, 0]],
};

/** Would the thing in his hand be painted across his eyes? */
export function itemCoversEyes(J, item, h) {
  if (!item) return false;
  const [gx, gy] = gripOf(item);
  const a = itemAngle(J, item) + iconAxis(item);
  const reach = Math.hypot(0.5 - gx, 0.5 - gy) * (itemSize(J, item, h) / h);
  const c = Math.cos(a), s = Math.sin(a);
  return (OUTLINE[item.kind] || OUTLINE.other).some(([u, v]) => coversEyes(J,
    J.near.hand.x + (c * u - s * v) * reach, J.near.hand.y + (s * u + c * v) * reach, 0.012));
}

/**
 * Whether the near arm, and what it holds, goes in front of the head or behind.
 * A swing is always in front: a tool that steps behind his head for a few
 * frames reads as a glitch, so its path keeps off his face instead.
 */
export function armLayer(J) {
  return !J.actionW && armCoversEyes(J) ? 'back' : 'front';
}

function drawItem(ctx, J, item, h) {
  if (!item || typeof item.draw !== 'function') return;
  const palm = palmOf(J.near);
  const size = itemSize(J, item, h);
  const [gx, gy] = gripOf(item);
  ctx.save();
  ctx.translate(palm.x, palm.y);
  ctx.rotate(itemAngle(J, item));
  ctx.scale(1 / h, 1 / h);          // the item draws in canvas units
  ctx.translate(-gx * size, -gy * size);
  try { item.draw(ctx, size); } catch (_) { /* a missing icon must not blank him */ }
  ctx.restore();
}

function drawNearArm(ctx, J, lx, item, h, over = null) {
  if (item) drawItem(ctx, J, item, h);
  drawSleeve(ctx, J.near, false, lx);
  if (item) drawFist(ctx, J.near, hasHandle(item) ? itemAngle(J, item) + iconAxis(item) : 0);
  else drawPalm(ctx, J.near, false);
  if (over) over();
}

/**
 * A plait lies on top of a hanging arm, but a raised or swinging arm passes in
 * front of it.
 */
const plaited = (gear) => gear.style === BRAIDS || gear.style === SIDE_BRAID;

function plaitOverArm(J) {
  const { shoulder, elbow, hand } = J.near;
  return !J.actionW && hand.y >= shoulder.y + 0.03 && elbow.y >= shoulder.y;
}

// ---------------------------------------------------------------------- head

function headPaths() {
  if (PATHS) return PATHS;
  const P = (build) => { const p = new Path2D(); build(p); return p; };
  const r = (x, y) => [x * R, y * R];
  const M = (p, x, y) => p.moveTo(...r(x, y));
  const Q = (p, a, b, c, d) => p.quadraticCurveTo(...r(a, b), ...r(c, d));
  const B = (p, a, b, c, d, e, f) => p.bezierCurveTo(...r(a, b), ...r(c, d), ...r(e, f));
  PATHS = {
    // A rounder cheek and a smaller chin.
    faceSoft: P((p) => {
      M(p, 0, -1);
      B(p, 0.6, -1, 1.0, -0.55, 0.98, -0.05);
      B(p, 0.97, 0.2, 1.05, 0.34, 0.95, 0.56);
      B(p, 0.82, 0.84, 0.56, 0.98, 0.3, 0.98);
      B(p, -0.14, 0.98, -0.68, 0.8, -0.87, 0.42);
      B(p, -1.08, -0.05, -0.9, -1, 0, -1);
      p.closePath();
    }),
    face: P((p) => {
      M(p, 0, -1);
      B(p, 0.6, -1, 1.0, -0.55, 0.99, -0.05);
      B(p, 0.98, 0.2, 1.08, 0.34, 1.0, 0.56);      // far cheek
      B(p, 0.9, 0.86, 0.6, 1.02, 0.28, 1.01);      // chin
      B(p, -0.22, 1.01, -0.72, 0.82, -0.9, 0.42);
      B(p, -1.1, -0.05, -0.9, -1, 0, -1);
      p.closePath();
    }),
    // Mass behind the face: chunky tufts round the back and crown.
    hairBack: P((p) => {
      M(p, 0.86, -0.5);
      Q(p, 1.0, -0.4, 1.1, -0.4);
      Q(p, 1.14, -0.46, 1.19, -0.54);
      Q(p, 1.2, -0.9, 0.82, -1.02);
      Q(p, 0.86, -1.24, 0.98, -1.3);
      Q(p, 0.56, -1.36, 0.4, -1.2);
      Q(p, 0.2, -1.46, -0.06, -1.44);
      Q(p, -0.04, -1.34, -0.1, -1.28);
      Q(p, -0.46, -1.42, -0.72, -1.24);
      Q(p, -0.64, -1.18, -0.66, -1.1);
      Q(p, -1.08, -1.12, -1.2, -0.76);
      Q(p, -1.08, -0.76, -1.06, -0.66);
      Q(p, -1.4, -0.46, -1.3, -0.08);
      Q(p, -1.18, -0.18, -1.1, -0.12);
      Q(p, -1.3, 0.24, -1.1, 0.52);
      Q(p, -1.02, 0.4, -0.94, 0.42);
      Q(p, -0.96, 0.74, -0.66, 0.9);
      Q(p, -0.66, 0.66, -0.4, 0.58);
      Q(p, 0.2, 0.2, 0.86, -0.5);
      p.closePath();
    }),
    // Crown and fringe over the face: locks sweeping forward, one sideburn.
    bangs: P((p) => {
      M(p, -0.62, 0.34);
      Q(p, -0.5, 0.14, -0.56, -0.08);
      Q(p, -0.42, -0.2, -0.42, -0.38);
      Q(p, -0.24, -0.2, -0.02, -0.22);
      Q(p, -0.1, -0.34, -0.08, -0.48);
      Q(p, 0.16, -0.26, 0.5, -0.32);
      Q(p, 0.38, -0.44, 0.38, -0.56);
      Q(p, 0.62, -0.36, 0.9, -0.34);
      Q(p, 0.82, -0.46, 0.82, -0.56);
      Q(p, 0.94, -0.46, 1.08, -0.42);
      Q(p, 1.14, -0.92, 0.7, -1.1);
      Q(p, 0.24, -1.34, -0.36, -1.2);
      Q(p, -0.96, -1.02, -1.04, -0.42);
      Q(p, -1.08, 0.02, -0.9, 0.36);
      Q(p, -0.84, 0.2, -0.76, 0.14);
      Q(p, -0.74, 0.3, -0.62, 0.34);
      p.closePath();
    }),
    // Only the lower edge of the fringe is inked; the crown merges into the back.
    fringe: P((p) => {
      M(p, -0.9, 0.36);
      Q(p, -0.84, 0.2, -0.76, 0.14);
      Q(p, -0.74, 0.3, -0.62, 0.34);
      Q(p, -0.5, 0.14, -0.56, -0.08);
      Q(p, -0.42, -0.2, -0.42, -0.38);
      Q(p, -0.24, -0.2, -0.02, -0.22);
      Q(p, -0.1, -0.34, -0.08, -0.48);
      Q(p, 0.16, -0.26, 0.5, -0.32);
      Q(p, 0.38, -0.44, 0.38, -0.56);
      Q(p, 0.62, -0.36, 0.9, -0.34);
      Q(p, 0.82, -0.46, 0.82, -0.56);
      Q(p, 0.94, -0.46, 1.08, -0.42);
    }),
    // Shade shapes, one for each way he can face, so light stays upper left.
    faceShadeR: P((p) => {
      M(p, 0.98, -0.1);
      B(p, 0.99, 0.2, 1.08, 0.34, 1.0, 0.56);
      B(p, 0.9, 0.86, 0.6, 1.02, 0.28, 1.01);
      B(p, -0.1, 1.01, -0.45, 0.92, -0.66, 0.74);
      B(p, -0.2, 0.9, 0.3, 0.92, 0.6, 0.8);
      B(p, 0.9, 0.62, 0.86, 0.2, 0.98, -0.1);
      p.closePath();
    }),
    faceShadeL: P((p) => {
      M(p, -0.9, 0.42);
      B(p, -0.72, 0.82, -0.22, 1.01, 0.28, 1.01);
      B(p, 0.55, 1.02, 0.76, 0.94, 0.9, 0.8);
      B(p, 0.55, 0.9, 0.1, 0.92, -0.25, 0.84);
      B(p, -0.55, 0.74, -0.75, 0.55, -0.9, 0.42);
      p.closePath();
    }),
    browShadow: P((p) => {
      M(p, -0.56, -0.08);
      Q(p, -0.42, -0.2, -0.42, -0.38);
      Q(p, -0.24, -0.2, -0.02, -0.22);
      Q(p, -0.1, -0.34, -0.08, -0.48);
      Q(p, 0.16, -0.26, 0.5, -0.32);
      Q(p, 0.38, -0.44, 0.38, -0.56);
      Q(p, 0.62, -0.36, 0.9, -0.34);
      Q(p, 0.94, -0.3, 0.94, -0.2);
      Q(p, 0.6, -0.24, 0.42, -0.18);
      Q(p, 0.14, -0.14, 0.02, -0.08);
      Q(p, -0.24, -0.06, -0.38, -0.12);
      Q(p, -0.4, -0.04, -0.56, 0.06);
      p.closePath();
    }),
    backShadeR: P((p) => {
      M(p, -1.1, 0.52);
      Q(p, -1.02, 0.4, -0.94, 0.42);
      Q(p, -0.96, 0.74, -0.66, 0.9);
      Q(p, -0.66, 0.66, -0.4, 0.58);
      Q(p, -0.9, 0.5, -1.0, 0.0);
      Q(p, -0.96, 0.3, -1.1, 0.52);
      p.closePath();
    }),
    backShadeL: P((p) => {
      M(p, -1.3, -0.08);
      Q(p, -1.18, -0.18, -1.1, -0.12);
      Q(p, -1.3, 0.24, -1.1, 0.52);
      Q(p, -1.02, 0.4, -0.94, 0.42);
      Q(p, -0.96, 0.74, -0.66, 0.9);
      Q(p, -0.66, 0.66, -0.4, 0.58);
      Q(p, -1.0, 0.45, -1.02, -0.3);
      Q(p, -1.08, -0.1, -1.3, -0.08);
      p.closePath();
    }),
    bangShadeR: P((p) => {
      M(p, 1.08, -0.42);
      Q(p, 1.14, -0.92, 0.7, -1.1);
      Q(p, 0.9, -0.82, 0.82, -0.56);
      Q(p, 0.94, -0.46, 1.08, -0.42);
      p.closePath();
    }),
    bangShadeL: P((p) => {
      M(p, -0.9, 0.36);
      Q(p, -1.08, 0.02, -1.04, -0.42);
      Q(p, -1.0, -0.8, -0.72, -1.02);
      Q(p, -0.9, -0.5, -0.78, -0.2);
      Q(p, -0.76, 0.05, -0.9, 0.36);
      p.closePath();
    }),
    shine: P((p) => {
      M(p, -0.66, -0.72);
      Q(p, -0.34, -1.14, 0.3, -1.12);
      Q(p, -0.04, -1.0, -0.16, -0.86);
      Q(p, -0.36, -0.9, -0.66, -0.72);
      M(p, 0.42, -0.98);
      Q(p, 0.76, -0.92, 0.9, -0.64);
      Q(p, 0.66, -0.76, 0.42, -0.98);
    }),
    strands: P((p) => {
      M(p, -0.44, -0.4); Q(p, -0.56, -0.66, -0.34, -0.9);
      M(p, -0.07, -0.48); Q(p, -0.08, -0.7, 0.12, -0.84);
      M(p, 0.39, -0.56); Q(p, 0.42, -0.74, 0.58, -0.8);
      M(p, -0.82, -0.32); Q(p, -0.94, -0.56, -0.74, -0.82);
    }),
  };
  return PATHS;
}

/** Flicks at the outer corner; `out` is which side that is. */
function lashes(ctx, rx, ry, out) {
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  for (const [a, len] of [[0.12, 0.6], [0.5, 0.55], [0.9, 0.42]]) {
    const x = out * Math.cos(a) * rx, y = -Math.sin(a) * ry * 0.92;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + out * rx * len * 0.6, y - ry * 0.06, x + out * rx * len * 0.8, y - ry * len * 0.42);
  }
  ctx.stroke();
}

function drawEye(ctx, x, y, rx, ry, face, lx) {
  const shut = Math.max(face.blink, face.squint);
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUT;
  if (face.squint > 0.5) {
    // Ouch: > <
    const dir = x > 0.4 * R ? -1 : 1;
    ctx.lineWidth = 0.017;
    ctx.beginPath();
    ctx.moveTo(x - rx * dir, y - ry * 0.55);
    ctx.lineTo(x + rx * 0.7 * dir, y);
    ctx.lineTo(x - rx * dir, y + ry * 0.55);
    ctx.stroke();
    return;
  }
  if (shut > 0.72) {
    ctx.lineWidth = 0.016;
    ctx.beginPath();
    ctx.moveTo(x - rx, y + ry * 0.12);
    ctx.quadraticCurveTo(x, y + ry * 0.62, x + rx, y + ry * 0.12);
    ctx.stroke();
    if (GEAR && GEAR.soft) {
      ctx.save();
      ctx.translate(x, y + ry * 0.5);
      lashes(ctx, rx, ry * 0.5, x > 0.4 * R ? 1 : -1);
      ctx.restore();
    }
    return;
  }
  const open = 1 - shut;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, Math.max(0.2, open));
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fill();
  const gx = clamp(face.look * 0.2 + 0.12, -0.2, 0.22) * rx;
  ctx.fillStyle = C.iris;
  ctx.beginPath();
  ctx.ellipse(gx, ry * 0.08, rx * 0.76, ry * 0.82, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2a160c';
  ctx.beginPath();
  ctx.ellipse(gx, ry * 0.02, rx * 0.54, ry * 0.54, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  // Highlights stay toward the world's upper left even when he faces left.
  ctx.arc(gx - rx * 0.28 * lx, -ry * 0.34, rx * 0.34, 0, TAU);
  ctx.moveTo(gx + rx * 0.45 * lx, ry * 0.36);
  ctx.arc(gx + rx * 0.3 * lx, ry * 0.36, rx * 0.15, 0, TAU);
  ctx.fill();
  // Upper lid line.
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.04, ry * 1.02, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  if (GEAR && GEAR.soft) lashes(ctx, rx, ry, x > 0.4 * R ? 1 : -1);
  ctx.restore();
}

function drawMouth(ctx, face) {
  const x = 0.5 * R, y = 0.64 * R;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7b3524';
  if (face.mouth > 0.3) {
    const h = R * (0.1 + 0.22 * Math.min(1, face.mouth));
    const w = R * (face.squint > 0.5 ? 0.14 : 0.21);
    ctx.fillStyle = '#7b2f24';
    ctx.beginPath();
    ctx.moveTo(x - w, y - h * 0.35);
    ctx.quadraticCurveTo(x, y - h * 0.15, x + w, y - h * 0.45);
    ctx.bezierCurveTo(x + w * 0.85, y + h * 1.1, x - w * 0.8, y + h * 1.2, x - w, y - h * 0.35);
    ctx.fill();
    ctx.lineWidth = 0.009;
    ctx.stroke();
    ctx.fillStyle = '#ef8d80';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.05, y + h * 0.5, w * 0.48, h * 0.24, 0, 0, TAU);
    ctx.fill();
    return;
  }
  if (GEAR && GEAR.soft) {
    ctx.strokeStyle = '#b23a55';
    ctx.lineWidth = 0.017;
  } else ctx.lineWidth = 0.013;
  ctx.beginPath();
  ctx.moveTo(x - R * 0.2, y - R * 0.02);
  ctx.quadraticCurveTo(x + R * 0.01, y + R * (0.17 + face.mouth * 0.2), x + R * 0.21, y - R * 0.06);
  ctx.stroke();
}

/** Hair behind the face, without the live tuft. */
function paintHairBack(ctx, P, lx) {
  if (GEAR && GEAR.style) return paintStyleBack(ctx, C, GEAR, lx);
  paint(ctx, P.hairBack, C.hair);
  ctx.fillStyle = C.hairLo;
  ctx.fill(lx > 0 ? P.backShadeR : P.backShadeL);
}

/** The parts of the face that never move. */
function paintFaceBase(ctx, P, lx) {
  const soft = !!(GEAR && GEAR.soft);
  const face = soft ? P.faceSoft : P.face;
  paint(ctx, face, C.skin);
  ctx.fillStyle = C.skinLo;
  if (soft) {
    ctx.save();
    ctx.clip(face);
    ctx.fill(lx > 0 ? P.faceShadeR : P.faceShadeL);
    ctx.restore();
  } else ctx.fill(lx > 0 ? P.faceShadeR : P.faceShadeL);
  if (GEAR && GEAR.style) paintHairShadow(ctx, GEAR, face);

  // Ear, tucked just behind the sideburn.
  const ear = new Path2D();
  ell(ear, -0.55 * R, 0.33 * R, 0.19 * R, 0.24 * R, -0.15);
  paint(ctx, ear, C.skin, LINE * 0.55);
  ctx.strokeStyle = C.skinLo;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.arc(-0.54 * R, 0.34 * R, 0.09 * R, -1.9, 1.3);
  ctx.stroke();

  ctx.fillStyle = C.blush;
  ctx.beginPath();
  ctx.ellipse(0.02 * R, 0.55 * R, (soft ? 0.23 : 0.19) * R, (soft ? 0.14 : 0.11) * R, 0, 0, TAU);
  ctx.moveTo(0.99 * R, 0.5 * R);
  ctx.ellipse(0.88 * R, 0.5 * R, 0.11 * R, 0.1 * R, 0, 0, TAU);
  ctx.fill();

  // Button nose.
  ctx.strokeStyle = C.nose;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.013;
  ctx.beginPath();
  ctx.moveTo(0.52 * R, 0.33 * R);
  ctx.quadraticCurveTo(0.65 * R, 0.44 * R, 0.5 * R, 0.45 * R);
  ctx.stroke();
}

function paintBangs(ctx, P, lx) {
  if (GEAR && GEAR.style) return paintStyleFront(ctx, C, GEAR, lx);
  paint(ctx, P.bangs, C.hair, 0);
  ctx.fillStyle = C.hairLo;
  ctx.fill(lx > 0 ? P.bangShadeR : P.bangShadeL);
  ctx.strokeStyle = OUT;
  ctx.lineCap = 'round';
  ctx.lineWidth = LINE * 0.85;
  ctx.stroke(P.fringe);
  ctx.fillStyle = C.hairHi;
  ctx.fill(P.shine);
  ctx.strokeStyle = C.hairLo;
  ctx.lineWidth = 0.013;
  ctx.stroke(P.strands);
}

// The still parts of the head are the dearest to draw, so they are kept as
// sprites at the size they appear on the device. Bounded, oldest out first.
const SPRITES = new Map();
const MAX_SPRITES = 48;
const BOX = { x: -2.0 * R, y: -2.4 * R, w: 3.7 * R, h: 3.9 * R };
// Ears stand above it and headphones and tails reach round it.
const ON_HEAD = { x: -2.3 * R, y: -2.6 * R, w: 4.6 * R, h: 3.8 * R };
// Long hair, tails and plaits reach further down and back.
const HANG = { x: -2.3 * R, y: -1.6 * R, w: 2.9 * R, h: 4.3 * R };
// Pigtails hang behind the back and past the face.
const TAILS = { x: -2.5 * R, y: -1.6 * R, w: 4.8 * R, h: 4.3 * R };
// Plaits hang on both sides, so theirs reaches forward too.
const PLAITS = { x: -1.8 * R, y: -0.6 * R, w: 3.5 * R, h: 3.3 * R };

// The newer hats; the sun hat's brim is wider than the head's own box.
const NEW_HATS = ['sun', 'beret', 'wreath'];
const HAT = { x: -2.3 * R, y: -2.3 * R, w: 4.6 * R, h: 2.6 * R };

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Device pixels per hero height to cache at, or 0 to draw straight. */
function spriteScale(ctx) {
  if (typeof ctx.getTransform !== 'function') return 0;
  const m = ctx.getTransform();
  if (!m) return 0;
  const s = Math.hypot(m.a, m.b);
  // Some headroom so a tilted head is resampled down, never up. Bucketed so a
  // landing squash does not rebuild every frame.
  const ppu = Math.ceil((s * 1.2) / 16) * 16;
  return ppu > 0 && ppu <= 720 ? ppu : 0;
}

function layer(ctx, name, painter, P, lx, ppu, dx, dy, box = BOX) {
  if (ppu) {
    const key = name + lx + ':' + ppu + (GEAR ? GEAR.spriteKey : '');
    let img = SPRITES.get(key);
    if (img) {
      SPRITES.delete(key);          // re-insert: the map's order is the age
    } else {
      img = makeCanvas(Math.ceil(box.w * ppu), Math.ceil(box.h * ppu));
      const g = img && img.getContext('2d');
      if (g) {
        g.scale(ppu, ppu);
        g.translate(-box.x, -box.y);
        g.lineJoin = 'round';
        g.lineCap = 'round';
        painter(g, P, lx);
        if (SPRITES.size >= MAX_SPRITES) SPRITES.delete(SPRITES.keys().next().value);
      } else img = null;
    }
    if (img) {
      SPRITES.set(key, img);
      ctx.drawImage(img, box.x + dx, box.y + dy, img.width / ppu, img.height / ppu);
      return;
    }
  }
  ctx.save();
  ctx.translate(dx, dy);
  painter(ctx, P, lx);
  ctx.restore();
}

export function headCacheSize() { return SPRITES.size; }

/** How far the free ends of hair and hems have swung, in a frame turned by `a`. */
function swing(J, a, k) {
  const hair = J.hair;
  let x = hair ? hair.x * k : 0;
  const y = hair ? hair.y * k : 0;
  if (J.clip === 'walk' || J.clip === 'run') x += Math.sin(J.phase * TAU * 2) * 0.009;
  const c = Math.cos(-a), s = Math.sin(-a);
  return { x: x * c - y * s, y: x * s + y * c };
}

const STILL = { x: 0, y: 0 };
const paintBehind = (g, P, lx) => drawHairBehind(g, C, GEAR, STILL, lx);
const paintFront = (g, P, lx) => drawHairFront(g, C, GEAR, STILL, lx);
const paintNewHat = (g) => drawNewHat(g, GEAR.hat, GEAR.hatColour, tone(GEAR.hatColour, -0.24), tone(GEAR.hatColour, 0.35));
const paintSpecs = (g) => drawFaceExtra(g, GEAR.extras.face.v, GEAR.extras.face.color);
const paintExtra = (g) => drawHeadExtra(g, GEAR.extras.head.v, GEAR.extras.head.color, GEAR);

/**
 * A cached picture of hair that hangs, leaned over so its free end swings. The
 * lean leaves the roots where they are.
 */
function swinging(ctx, name, painter, lx, ppu, sway) {
  ctx.save();
  ctx.transform(1, 0, sway.x / (2 * R), 1 + sway.y / (2 * R), 0, 0);
  const box = plaited(GEAR) ? PLAITS : GEAR.style === PIGTAILS ? TAILS : HANG;
  layer(ctx, name, painter, null, lx, ppu, 0, 0, box);
  ctx.restore();
}

/** Long hair, a tail or a plait, down behind the back. */
function drawHanging(ctx, J, lx, cache) {
  const { head } = J;
  const ppu = cache ? spriteScale(ctx) : 0;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.a);
  swinging(ctx, 'hang', paintBehind, lx, ppu, swing(J, head.a, 1.7));
  ctx.restore();
}

function drawHead(ctx, J, lx, cache, later = false) {
  const P = headPaths();
  const { head, face, hair } = J;
  const ppu = cache ? spriteScale(ctx) : 0;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.a);
  // Hair lag arrives in body space; turn it into head space.
  const c = Math.cos(-head.a), s = Math.sin(-head.a);
  const hx = hair ? hair.x * c - hair.y * s : 0;
  const hy = hair ? hair.x * s + hair.y * c : 0;

  // A stubborn tuft that will not lie down, rooted under the rest of his hair.
  const bx = hx * 0.9, by = hy * 0.9;
  const tuft = new Path2D();
  tuft.moveTo(-0.3 * R + bx, -1.2 * R + by);
  tuft.quadraticCurveTo(-0.14 * R + hx * 1.5, -1.7 * R + hy * 1.9, 0.38 * R + hx * 1.9, -1.6 * R + hy * 1.9);
  tuft.quadraticCurveTo(0.14 * R + hx * 1.3, -1.5 * R + hy * 1.4, 0.26 * R + bx, -1.2 * R + by);
  tuft.closePath();
  // A hat or helmet holds the tuft down; a crown sits round it.
  const covered = GEAR && (GEAR.helmet || (GEAR.hat && GEAR.hat !== 'crown' && GEAR.hat !== 'wreath'));
  const style = GEAR ? GEAR.style | 0 : 0;
  if (!covered && !style) paint(ctx, tuft, C.hair);
  layer(ctx, 'back', paintHairBack, P, lx, ppu, bx, by);
  layer(ctx, 'face', paintFaceBase, P, lx, ppu, 0, 0);

  // Fringe shadow on the forehead, then the features that move.
  if (!style) {
    ctx.save();
    ctx.translate(hx * 0.3, 0);
    ctx.fillStyle = 'rgba(190,100,62,0.3)';
    ctx.fill(P.browShadow);
    ctx.restore();
  }

  drawEye(ctx, 0.2 * R, 0.18 * R, 0.175 * R, 0.265 * R, face, lx);
  drawEye(ctx, 0.74 * R, 0.17 * R, 0.135 * R, 0.25 * R, face, lx);

  // Brows: up when surprised, slanted when hurt.
  const lift = Math.min(1, face.mouth) * 0.06 - face.squint * 0.02;
  ctx.strokeStyle = C.hairLo;
  ctx.lineCap = 'round';
  ctx.lineWidth = GEAR && GEAR.soft ? 0.011 : 0.016;
  ctx.beginPath();
  ctx.moveTo(0.02 * R, (-0.14 - lift) * R);
  ctx.quadraticCurveTo(0.2 * R, (-0.25 - lift) * R, 0.37 * R, (-0.17 - lift + face.squint * 0.1) * R);
  ctx.moveTo(0.63 * R, (-0.18 - lift + face.squint * 0.1) * R);
  ctx.quadraticCurveTo(0.74 * R, (-0.25 - lift) * R, 0.87 * R, (-0.16 - lift) * R);
  ctx.stroke();

  drawMouth(ctx, face);
  if (GEAR && GEAR.extras && GEAR.extras.face) layer(ctx, 'specs', paintSpecs, null, lx, ppu, 0, 0);
  layer(ctx, 'bangs', paintBangs, P, lx, ppu, hx * 0.5, hy * 0.5);
  if (!later) drawHeadTop(ctx, J, lx, ppu);
  ctx.restore();
}

/** What goes over the finished head: hair that hangs in front, then what he wears on it. */
function drawHeadTop(ctx, J, lx, ppu) {
  const { head } = J;
  const style = GEAR ? GEAR.style | 0 : 0;
  if (style) swinging(ctx, 'front', paintFront, lx, ppu, swing(J, head.a, 1.3));
  if (GEAR && GEAR.helmet) drawHelmet(ctx, GEAR.helmet);
  if (GEAR && GEAR.lamp) drawLamp(ctx);
  else if (GEAR && NEW_HATS.includes(GEAR.hat)) {
    // Many small parts, so kept as a picture; the color is part of its name.
    layer(ctx, 'hat' + GEAR.hat + GEAR.hatColour, paintNewHat, null, lx, ppu, 0, 0, HAT);
  } else if (GEAR && GEAR.hat) drawHat(ctx, GEAR.hat, GEAR.hatColour);
  if (GEAR && GEAR.extras && GEAR.extras.head) layer(ctx, 'extra', paintExtra, null, lx, ppu, 0, 0, ON_HEAD);
}

// ------------------------------------------------------------- armour, hats

function bootPlate(ctx, far) {
  const m = GEAR.boots;
  const cuff = new Path2D();
  cuff.moveTo(-0.056, -0.05);
  cuff.quadraticCurveTo(0, -0.066, 0.05, -0.046);
  cuff.lineTo(0.044, -0.018);
  cuff.quadraticCurveTo(0, -0.036, -0.05, -0.02);
  cuff.closePath();
  paint(ctx, cuff, far ? m.shade : m.base, LINE * 0.7);
  const toe = new Path2D();
  toe.moveTo(0.048, -0.012);
  toe.quadraticCurveTo(0.1, -0.008, 0.102, 0.024);
  toe.lineTo(0.05, 0.024);
  toe.closePath();
  paint(ctx, toe, far ? m.shade : m.light, LINE * 0.6);
}

/** A knee guard and a band across the thigh. */
function legPlate(ctx, at, far) {
  const m = GEAR.legs;
  const k = at(0.48);
  const p = new Path2D();
  ell(p, k.x + 0.012, k.y, 0.042, 0.05);
  paint(ctx, p, far ? m.shade : m.base, LINE * 0.7);
  const t = at(0.2), u = at(0.26);
  const d = Math.hypot(u.x - t.x, u.y - t.y) || 1;
  const nx = -(u.y - t.y) / d * 0.055, ny = (u.x - t.x) / d * 0.055;
  ctx.lineCap = 'round';
  ctx.strokeStyle = m.deep;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(t.x + nx, t.y + ny);
  ctx.lineTo(t.x - nx, t.y - ny);
  ctx.stroke();
  if (far) return;
  if (m.gem) jewel(ctx, m, k.x + 0.012, k.y, 0.026);
  else {
    ctx.fillStyle = m.light;
    ctx.beginPath();
    ctx.arc(k.x + 0.012, k.y - 0.012, 0.014, 0, TAU);
    ctx.fill();
  }
}

/** Drawn inside the torso's own frame, over the shirt. */
function chestPlate(ctx, lx) {
  const m = GEAR.chest;
  const p = new Path2D();
  p.moveTo(-0.098, -0.052);
  p.bezierCurveTo(-0.114, -0.12, -0.118, -0.19, -0.082, -0.23);
  p.quadraticCurveTo(-0.055, -0.245, -0.035, -0.25);
  p.quadraticCurveTo(0.022, -0.205, 0.068, -0.246);
  p.lineTo(0.092, -0.224);
  p.bezierCurveTo(0.122, -0.172, 0.1, -0.1, 0.104, -0.052);
  p.quadraticCurveTo(0.005, -0.014, -0.098, -0.052);
  p.closePath();
  paint(ctx, p, m.base);
  ctx.lineCap = 'round';
  ctx.strokeStyle = m.shade;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(-0.085, -0.075);
  ctx.quadraticCurveTo(0.005, -0.042, 0.092, -0.075);
  ctx.moveTo(0.012, -0.2);
  ctx.lineTo(0.008, -0.075);
  ctx.stroke();
  ctx.strokeStyle = m.light;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(-0.075 * lx + 0.004, -0.13);
  ctx.quadraticCurveTo(-0.078 * lx + 0.004, -0.2, -0.042 * lx + 0.004, -0.222);
  ctx.stroke();
  if (m.gem) jewel(ctx, m, 0.05, -0.15, 0.036);
}

function shoulderPlate(ctx, s, e, far) {
  const m = GEAR.chest;
  const a = Math.atan2(e.y - s.y, e.x - s.x);
  const p = new Path2D();
  ell(p, s.x + Math.cos(a) * 0.028, s.y + Math.sin(a) * 0.028, 0.064, 0.052, a);
  paint(ctx, p, far ? m.shade : m.base, LINE * 0.8);
  if (far) return;
  ctx.fillStyle = m.light;
  ctx.beginPath();
  ctx.arc(s.x + Math.cos(a) * 0.02 - 0.012, s.y + Math.sin(a) * 0.02 - 0.016, 0.013, 0, TAU);
  ctx.fill();
}

/** Over the hair and down the back of the head; the face stays clear. */
function drawHelmet(ctx, m) {
  paint(ctx, headShape((M, Q, B) => {
    M(-1.36, 0.28);
    B(-1.68, -1.1, -0.9, -1.64, 0, -1.62);
    B(0.9, -1.64, 1.38, -1.12, 1.26, -0.42);
    Q(0.4, -0.62, -0.5, -0.4);
    Q(-0.66, -0.1, -0.68, 0.3);
    Q(-1.0, 0.44, -1.36, 0.28);
  }), m.base);
  // The brim band and its rivets, as on the helmet's picture.
  headLine(ctx, m.shade, 0.038, (M, Q) => {
    M(1.17, -0.55); Q(0.4, -0.8, -0.56, -0.55); Q(-0.82, -0.2, -0.86, 0.26);
  });
  headLine(ctx, m.deep, 0.024, (M, Q) => { M(-0.12, -1.55); Q(0.3, -1.2, 0.3, -0.72); });
  headLine(ctx, m.light, 0.032, (M, Q) => { M(-1.05, -0.62); Q(-0.9, -1.24, -0.36, -1.36); });
  ctx.fillStyle = m.light;
  for (const [x, y] of [[0.86, -0.66], [-0.2, -0.66], [-0.76, -0.28]]) {
    ctx.beginPath();
    ctx.arc(x * R, y * R, 0.009, 0, TAU);
    ctx.fill();
  }
  if (m.gem) jewel(ctx, m, 0.55 * R, -0.98 * R, 0.036);
}

/** A cut stone, only on armor made of a gem. */
function jewel(ctx, m, x, y, r) {
  const stone = new Path2D();
  stone.moveTo(x, y - r);
  stone.lineTo(x + r * 0.85, y);
  stone.lineTo(x, y + r);
  stone.lineTo(x - r * 0.85, y);
  stone.closePath();
  paint(ctx, stone, m.shade, LINE * 0.6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.8);
  ctx.lineTo(x, y);
  ctx.lineTo(x - r * 0.65, y);
  ctx.fill();
}

function drawHat(ctx, hat, colour) {
  if (hat === 'crown') {
    paint(ctx, headShape((M, Q) => {
      M(-0.72, -1.02); Q(0.1, -1.24, 0.92, -0.98);
      for (const [x, y] of [[1.06, -1.74], [0.56, -1.36], [0.16, -1.92], [-0.24, -1.4], [-0.82, -1.78]]) Q(x, y, x, y);
    }), '#ffcb2e');
    ctx.fillStyle = '#d9453a';
    ctx.beginPath();
    ctx.arc(0.18 * R, -1.3 * R, 0.11 * R, 0, TAU);
    ctx.fill();
    return;
  }
  if (hat === 'chef') {
    // Puffy top, then the band.
    const puff = new Path2D();
    for (const [x, y, r] of [[-0.62, -1.72, 0.52], [0.6, -1.74, 0.5], [0, -2.06, 0.66]]) {
      puff.moveTo((x + r) * R, y * R);
      puff.arc(x * R, y * R, r * R, 0, TAU);
    }
    paint(ctx, puff, '#f6f3ea', LINE * 0.8);
    paint(ctx, headShape((M, Q) => {
      M(-1.04, -0.86); Q(-0.98, -1.5, -0.86, -1.62); Q(0, -1.78, 0.9, -1.6); Q(1.04, -1.3, 1.1, -0.9); Q(0, -1.28, -1.04, -0.86);
    }), '#ffffff', LINE * 0.8);
    return;
  }
  if (hat === 'douli') {
    // The wide woven cone that keeps off sun and rain.
    const cone = headShape((M, Q) => {
      M(-1.95, -0.52); Q(-0.9, -1.05, -0.06, -2.06); Q(0.9, -1.1, 1.92, -0.62); Q(0, -0.8, -1.95, -0.52);
    });
    paint(ctx, cone, '#e6c272', LINE * 0.9);
    headLine(ctx, '#b98e44', 0.014, (M, Q) => {
      for (const x of [-1.25, -0.6, 0.55, 1.2]) { M(-0.06, -2.0); Q(x * 0.55, -1.35, x * 1.15, -0.86); }
      M(-1.05, -1.04); Q(0, -1.42, 1.0, -1.08);
    });
    headLine(ctx, '#fbe3a4', 0.022, (M, Q) => { M(-1.45, -0.8); Q(-0.75, -1.2, -0.28, -1.72); });
    return;
  }
  const straw = hat === 'straw';
  const top = hat === 'beanie' ? -1.84 : -1.66;
  const edge = hat === 'beanie' ? -0.4 : -0.55;
  const fill = straw ? '#e8c266' : colour;
  paint(ctx, headShape((M, Q, B) => {
    M(-1.3, edge + 0.3);
    B(-1.6, -1.15, -0.85, top, 0, top);
    B(0.9, top, 1.36, -1.12, 1.24, edge);
    Q(0.1, edge - 0.28, -1.3, edge + 0.3);
  }), fill);
  if (hat === 'beanie') {
    headLine(ctx, tone(colour, -0.3), 0.04, (M, Q) => { M(-1.24, -0.2); Q(0, -0.92, 1.2, -0.56); });
    const bob = new Path2D();
    ell(bob, -0.05 * R, -1.86 * R, 0.24 * R, 0.24 * R);
    paint(ctx, bob, tone(colour, 0.35), LINE * 0.7);
  } else if (straw) {
    const brim = new Path2D();
    ell(brim, -0.02 * R, -0.72 * R, 1.84 * R, 0.27 * R, -0.06);
    paint(ctx, brim, fill);
    headLine(ctx, colour, 0.042, (M, Q) => { M(-1.18, -0.86); Q(0, -1.14, 1.16, -0.98); });
  } else {
    paint(ctx, headShape((M, Q) => {
      M(0.7, -0.72); Q(1.5, -0.86, 1.88, -0.42); Q(1.4, -0.38, 0.9, -0.5);
    }), tone(colour, -0.2), LINE * 0.8);
    ctx.fillStyle = tone(colour, 0.35);
    ctx.beginPath();
    ctx.arc(0, (top + 0.04) * R, 0.1 * R, 0, TAU);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------- boat

function drawOar(ctx, hand, lockX, lockY, dark) {
  const dx = lockX - hand.x, dy = lockY - hand.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  const tipX = hand.x + ux * 0.5, tipY = hand.y + uy * 0.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand.x - ux * 0.04, hand.y - uy * 0.04);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.036 + LINE;
  ctx.stroke();
  ctx.strokeStyle = dark ? '#8a5c30' : '#c8934f';
  ctx.lineWidth = 0.03;
  ctx.stroke();
  const p = new Path2D();
  ell(p, tipX + ux * 0.05, tipY + uy * 0.05, 0.1, 0.038, Math.atan2(uy, ux));
  paint(ctx, p, dark ? '#8a5c30' : '#c8934f');
}

function drawHull(ctx, lx) {
  const p = new Path2D();
  p.moveTo(-0.52, -0.25);
  p.quadraticCurveTo(-0.05, -0.19, 0.58, -0.28);
  p.quadraticCurveTo(0.53, -0.06, 0.32, 0.035);
  p.quadraticCurveTo(0, 0.07, -0.34, 0.035);
  p.quadraticCurveTo(-0.5, -0.04, -0.52, -0.25);
  p.closePath();
  paint(ctx, p, '#b0773d');
  const low = new Path2D();
  low.moveTo(0.54, -0.14);
  low.quadraticCurveTo(0.48, -0.03, 0.32, 0.035);
  low.quadraticCurveTo(0, 0.07, -0.34, 0.035);
  low.quadraticCurveTo(-0.42, 0.0, -0.46, -0.06);
  low.quadraticCurveTo(0, 0.03, 0.54, -0.14);
  ctx.fillStyle = '#875530';
  ctx.fill(low);
  ctx.strokeStyle = '#7a4a26';
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(-0.5, -0.14);
  ctx.quadraticCurveTo(0, -0.07, 0.55, -0.16);
  ctx.moveTo(-0.45, -0.05);
  ctx.quadraticCurveTo(0, 0.02, 0.48, -0.07);
  ctx.stroke();
  const rim = new Path2D();
  rim.moveTo(-0.53, -0.262);
  rim.quadraticCurveTo(-0.05, -0.202, 0.59, -0.292);
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.045 + LINE;
  ctx.stroke(rim);
  ctx.strokeStyle = '#e0ad68';
  ctx.lineWidth = 0.04;
  ctx.stroke(rim);
}

// --------------------------------------------------------------------- entry

/** A small wing behind each heel. */
function bootWing(ctx, far) {
  const wing = new Path2D();
  wing.moveTo(-0.045, -0.035);
  wing.quadraticCurveTo(-0.11, -0.11, -0.165, -0.1);
  wing.quadraticCurveTo(-0.13, -0.075, -0.145, -0.058);
  wing.quadraticCurveTo(-0.115, -0.05, -0.12, -0.028);
  wing.quadraticCurveTo(-0.085, -0.02, -0.045, -0.008);
  wing.closePath();
  paint(ctx, wing, far ? '#cfe4f7' : '#ffffff', LINE * 0.6);
}

/** The Glow Helmet's lamp, on the brow. */
function drawLamp(ctx) {
  paint(ctx, headShape((M, Q) => {
    M(0.78, -1.22); Q(1.2, -1.5, 1.5, -1.18); Q(1.72, -0.78, 1.34, -0.66); Q(0.86, -0.66, 0.78, -1.22);
  }), '#ffd83a');
  headLine(ctx, '#fffbe0', 0.026, (M, Q) => { M(1.14, -1.14); Q(1.38, -1.12, 1.4, -0.9); });
}

/** How far a donkey's back raises him, in his own heights. */
const SEAT = 0.31;

/** Paint solved joints at unit height, feet at the origin, facing +x. */
export function paintHero(ctx, J, { lx = 1, item = null, h = 1, boat = false, cache = true, gear = null, mount = null } = {}) {
  GEAR = gear;
  C = gear ? (gear.palette || (gear.palette = { ...BASE, ...gear.colours })) : BASE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (boat) drawOar(ctx, J.far.hand, 0.14, -0.27, true);
  // A plait over the near arm is drawn after it, with whatever is worn on top.
  const ex = gear && gear.extras;
  const plait = !!gear && plaited(gear) && (boat || armLayer(J) === 'front') && plaitOverArm(J);
  const top = plait ? () => {
    ctx.save();
    ctx.translate(J.head.x, J.head.y);
    ctx.rotate(J.head.a);
    drawHeadTop(ctx, J, lx, cache ? spriteScale(ctx) : 0);
    ctx.restore();
  } : null;
  const back = ex && ex.back;
  // A cape lies behind even the far arm; wings are under the hair, a pack over it.
  if (back && back.v === CAPE) drawOnBack(ctx, J, back);
  drawSleeve(ctx, J.far, true, lx);
  drawPalm(ctx, J.far, true);
  if (back && back.v === WINGS) drawOnBack(ctx, J, back);
  if (gear && gear.style) drawHanging(ctx, J, lx, cache);
  if (back && back.v === PACK) drawOnBack(ctx, J, back);
  drawLeg(ctx, J.farLeg, true, lx, null);
  // The donkey goes over his far leg and under the near one.
  if (mount) {
    mount();
    GEAR = gear;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  drawLeg(ctx, J.nearLeg, false, lx, J.hip);
  if (gear && gear.skirt) drawSkirt(ctx, C, J, gear.skirt, swing(J, 0, 0.55), lx);
  drawTorso(ctx, J, lx);
  if (boat) {
    drawHead(ctx, J, lx, cache, plait);
    drawHull(ctx, lx);
    drawNearArm(ctx, J, lx, null, h, top);
    drawOar(ctx, J.near.hand, 0.04, -0.23, false);
    drawFist(ctx, J.near, Math.atan2(-0.23 - J.near.hand.y, 0.04 - J.near.hand.x));
  } else if (armLayer(J) === 'back') {
    drawNearArm(ctx, J, lx, item, h);
    drawHead(ctx, J, lx, cache);
  } else {
    drawHead(ctx, J, lx, cache, plait);
    drawNearArm(ctx, J, lx, item, h, top);
  }
}

/**
 * Draw the hero with his feet at (x, y), `h` canvas units tall.
 * @param {object} opts
 * @param {number} opts.dt seconds since his last draw
 * @param {number|null} [opts.aim] facing-local mining angle: 0 forward, - up
 * @param {object|null} [opts.item] {draw(ctx,size), gripX, gripY (0..1), size, restAngle, kind}
 *   draw() paints the icon with its top-left at the origin; size is in canvas
 *   units (about h * 0.36); kind is 'tool', 'weapon', 'block' or 'item'.
 * @param {boolean} [opts.climbing] optional, if the caller knows better
 */
export function drawHero(ctx, player, { x, y, h, dt = 1 / 60, aim = null, item = null, climbing = false, gear = null, mount = null } = {}) {
  const J = animate(player, dt, { aim, holding: !!item, itemKind: item && item.kind, climbing });
  const face = player.facing < 0 ? -1 : 1;
  const under = ctx.getTransform();
  ctx.save();
  if (player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0) ctx.globalAlpha *= 0.5;
  ctx.translate(x, y);
  ctx.scale(h, h);

  if (player.onGround && !player.inBoat && !player.ride && !player.swimming && !player.flying && !player.sit) {
    ctx.fillStyle = 'rgba(30,18,10,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.2, 0.033, 0, 0, TAU);
    ctx.fill();
  }

  ctx.scale(face, 1);
  if (J.squash !== 1) ctx.scale(1 / Math.sqrt(J.squash), J.squash);
  // In the saddle he sits higher and bobs with its steps.
  let over = null;
  if (mount) {
    const d = player.ride;
    const bob = d.moving ? Math.abs(Math.sin(d.anim)) * 0.022 : 0;
    const lift = SEAT + bob;
    ctx.translate(-0.06, -lift);
    const lifted = ctx.getTransform();
    over = () => {
      ctx.save();
      // The donkey is drawn in screen space, not in his.
      ctx.setTransform(under);
      mount();
      ctx.restore();
      ctx.setTransform(lifted);
    };
  }
  paintHero(ctx, J, { lx: face, item, h, boat: !!player.inBoat, gear, mount: over });
  ctx.restore();
  return J;
}

/**
 * Creatures and dropped items.
 *
 * Creatures are jointed vector characters. Each is drawn in its own units where
 * 100 = the hitbox height (m.h tiles), feet at the origin, facing +x, so they
 * stay the same size in the world at any zoom or screen density.
 */
import { drawShape } from '../render/shapeArt.js';
import { W, H } from '../core/constants.js';
import { BLOCK, isDecor, BLOCK_META, oakOf, isBed } from '../content/blocks.js';
import { getSoftTex, getCubeTex } from '../textures/textures.js';
import { wrapDeltaX } from '../world/index.js';
import { drawItemCached } from '../render/iconCache.js';
import { drawFurniturePiece, drawTorchSprite, drawLanternSprite } from '../render/furniture.js';
import { drawSheep, drawChicken, drawCow, drawDonkey } from './animalDraw.js';
import { drawRedPanda } from './redpandaDraw.js';

export const OUTLINE = '#3a2418';
const OL = 2.9; // outline width in creature units (~3.5% of height)
const TAU = Math.PI * 2;

// Per-entity timing offset so a group does not blink and breathe in unison.
// Kept outside the entity: rendering never writes game state.
const seeds = new WeakMap();
function seedOf(m) {
  let s = seeds.get(m);
  if (s == null) {
    s = Math.random() * 10;
    seeds.set(m, s);
  }
  return s;
}

// Set while drawing one creature.
let flash = 0;
let lightDir = 1; // -1 when mirrored, so light stays upper-left on screen

function C(hex) {
  if (!flash) return hex;
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(v + (255 - v) * flash);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

export function oval(c, x, y, rx, ry, rot) {
  const a = rot || 0;
  c.moveTo(x + rx * Math.cos(a), y + rx * Math.sin(a));
  c.ellipse(x, y, rx, ry, a, 0, TAU);
}

export function fillPath(ctx, build, color) {
  ctx.beginPath();
  build(ctx);
  ctx.fillStyle = C(color);
  ctx.fill();
}

export function line(ctx, build, color, width) {
  ctx.beginPath();
  build(ctx);
  ctx.strokeStyle = C(color);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Outlined body part with a shade crescent on the lower right. */
export function part(ctx, build, base, shade, inner) {
  ctx.save();
  fillPath(ctx, build, shade);
  ctx.clip();
  ctx.translate(-4 * lightDir, -5);
  fillPath(ctx, build, base);
  ctx.translate(4 * lightDir, 5);
  if (inner) inner(ctx);
  ctx.restore();
  line(ctx, build, OUTLINE, OL);
}

/** Outlined jointed limb through the given points. */
export function limb(ctx, pts, width, color) {
  const path = (c) => {
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  };
  line(ctx, path, OUTLINE, width + OL * 1.7);
  line(ctx, path, color, width);
}

/** Two-bone joint position; bend picks which side the knee/elbow sits. */
function joint(ax, ay, bx, by, l1, l2, bend) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.max(0.001, Math.min(l1 + l2 - 0.001, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx);
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const k = a - bend * Math.acos(cos);
  return [ax + Math.cos(k) * l1, ay + Math.sin(k) * l1];
}

/** Foot position for a walk cycle: planted for `duty`, then lifted forward. */
export function footAt(p, stride, lift, duty) {
  p = ((p % 1) + 1) % 1;
  if (p < duty) return [stride * (0.5 - p / duty), 0];
  const u = (p - duty) / (1 - duty);
  return [stride * (-0.5 + (1 - Math.cos(u * Math.PI)) / 2), -lift * Math.sin(u * Math.PI)];
}

export function eye(ctx, x, y, r, blink, iris) {
  if (blink) {
    line(ctx, (c) => { c.moveTo(x - r, y); c.quadraticCurveTo(x, y + r * 0.7, x + r, y); }, OUTLINE, 2.6);
    return;
  }
  fillPath(ctx, (c) => oval(c, x, y, r, r * 1.12), iris || '#2b1d18');
  if (iris) fillPath(ctx, (c) => oval(c, x + r * 0.2, y, r * 0.45, r * 0.7), '#2b1d18');
  fillPath(ctx, (c) => oval(c, x - r * 0.3, y - r * 0.4, r * 0.34, r * 0.34), '#ffffff');
}

/** Timing shared by every creature. */
export function vitals(m) {
  const seed = seedOf(m);
  const t = performance.now() / 1000 + seed;
  return {
    t,
    walking: Math.abs(m.vx || 0) > 0.05,
    phase: (m.anim || 0) / TAU,
    breath: Math.sin(t * 2.6),
    blink: (t % 3.7) < 0.13,
  };
}

/** Enter creature units. Returns nothing; caller's save/restore undoes it. */
export function creatureSpace(ctx, m, ts, tall) {
  const u = ((m.h || 0.6) * ts) / (tall || 100);
  ctx.scale(u, u);
}

export function drawMobShadow(ctx, w) {
  ctx.fillStyle = 'rgba(30,18,30,0.26)';
  ctx.beginPath();
  ctx.ellipse(0, -w * 0.02, w * 0.55, Math.max(1, w * 0.13), 0, 0, TAU);
  ctx.fill();
}

export function drawWalkLegs(ctx, anim, color, legH, legW, spread) {
  const stride = Math.sin(anim) * spread;
  ctx.fillStyle = color;
  ctx.fillRect(-legW * 1.1, -legH + stride, legW, legH - Math.min(stride, 0));
  ctx.fillRect(legW * 0.2, -legH - stride, legW, legH + Math.max(stride, 0));
}

// ─── Rabbit ─────────────────────────────────────────────────────────────────

/** Height of the hop (0..1) at a point in the cycle; 0 while crouched. */
function hopArc(p) {
  p = ((p % 1) + 1) % 1;
  return p < 0.28 ? 0 : Math.sin(((p - 0.28) / 0.72) * Math.PI);
}

export function drawRabbit(ctx, m, ts) {
  const v = vitals(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 88);
  const p = ((v.phase % 1) + 1) % 1;
  const extra = ((m.drawHop || 0) * ts) / (((m.h || 0.55) * ts) / 88);
  const arc = v.walking ? hopArc(p) : 0;
  const lift = arc * 30 + extra;
  const air = Math.min(1, lift / 30);
  drawMobShadow(ctx, 96 * (1 - air * 0.3));

  // crouch before take-off, stretch in flight
  const crouch = v.walking && p < 0.28 ? Math.sin((p / 0.28) * Math.PI) : 0;
  const tilt = v.walking && p >= 0.28 ? -Math.cos(((p - 0.28) / 0.72) * Math.PI) * 0.22 : 0;
  // ears trail the motion: they follow where the body was a moment ago
  const lag = v.walking ? hopArc(p - 0.14) - arc : 0;
  const earSwing = -0.38 + lag * 0.55 + (v.walking ? -arc * 0.3 : Math.sin(v.t * 1.3) * 0.07);

  ctx.translate(0, -lift);
  const sq = 1 - crouch * 0.14 + (v.walking ? 0 : v.breath * 0.02);
  ctx.translate(0, -26);
  ctx.rotate(tilt);
  ctx.scale(2 - sq, sq);
  ctx.translate(0, 26);

  const fur = '#f6efe6';
  const shade = '#d6c4bb';
  const far = '#dccdc2';

  // far hind foot and front paw
  limb(ctx, [[-24, -10 + air * 6], [-4 - air * 22, -4 + air * 10]], 9, far);
  limb(ctx, [[18, -22], [24 + air * 14, -5 - air * 4]], 8, far);
  // tail
  part(ctx, (c) => oval(c, -44, -33, 11, 10), '#ffffff', shade);

  const ear = (x, y, a, base, inner) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    part(ctx, (c) => oval(c, 0, -22, 8.5, 25), base, shade);
    if (inner) fillPath(ctx, (c) => oval(c, 0, -21, 4, 17), '#f5a9bb');
    ctx.restore();
  };
  ear(18, -64, earSwing - 0.22, far, false);

  // body
  part(ctx, (c) => oval(c, -9, -31, 34, 27, -0.12), fur, shade, (c) => {
    fillPath(c, (k) => oval(k, 4, -17, 18, 13), '#ffffff');
  });
  // haunch
  part(ctx, (c) => oval(c, -24, -24, 20, 19), fur, shade);
  // near hind foot
  limb(ctx, [[-25, -11], [-20 - air * 14, -5 + air * 9], [-2 - air * 26, -4 + air * 13]], 10, fur);
  // head
  ear(28, -66, earSwing + 0.12, fur, true);
  part(ctx, (c) => oval(c, 25, -52, 25, 22), fur, shade);
  fillPath(ctx, (c) => oval(c, 39, -44, 11, 8), '#ffffff');
  fillPath(ctx, (c) => oval(c, 27, -43, 6, 4.5), '#f9c4cd');
  eye(ctx, 33, -57, 6, v.blink);
  const twitch = Math.sin(v.t * 9) * (v.walking ? 0 : 1.1);
  part(ctx, (c) => oval(c, 48.5, -50 + twitch, 4, 3.2), '#f08aa0', '#d26a84');
  line(ctx, (c) => {
    c.moveTo(47, -45); c.quadraticCurveTo(44, -41, 40, -43);
    c.moveTo(42, -46); c.lineTo(57, -48);
    c.moveTo(42, -43); c.lineTo(56, -39);
  }, '#8a6a5e', 1.3);
  // near front paw
  limb(ctx, [[12, -24], [17 + air * 18, -5 - air * 2]], 9, fur);
  ctx.restore();
}

// ─── Wolf ───────────────────────────────────────────────────────────────────

export function drawWolf(ctx, m, ts) {
  const v = vitals(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 104);
  drawMobShadow(ctx, 128);

  const p = v.phase;
  const bob = v.walking ? Math.sin(p * TAU * 2) * 2.6 : v.breath * 1.2;
  const fur = '#98a1b3';
  const shade = '#6c7488';
  const farFur = '#747c90';
  const cream = '#e9e4dc';

  // Trot: diagonal pairs move together.
  const leg = (hipX, offset, color, front) => {
    const f = v.walking ? footAt(p + offset, 30, 13, 0.55) : [0, 0];
    const hip = [hipX, -44 + bob];
    const foot = [hipX + f[0] + (front ? 3 : 0), -6 + f[1]];
    // hind legs bend backwards at the hock, front legs forward at the knee
    const knee = joint(hip[0], hip[1], foot[0], foot[1], 22, 22, front ? -1 : 1);
    limb(ctx, [hip, knee, foot], 11, color);
    part(ctx, (c) => oval(c, foot[0] + 4, foot[1] + 1.5, 9.5, 6), color === farFur ? '#b9b7ba' : cream, '#bdb3ae');
  };

  leg(-28, 0.5, farFur, false);
  leg(24, 0, farFur, true);

  // tail
  const wag = Math.sin(v.walking ? p * TAU : v.t * 3) * 7;
  ctx.save();
  ctx.translate(-40, -52 + bob);
  ctx.rotate(wag * 0.022);
  const tail = (c) => {
    c.moveTo(4, -8);
    c.bezierCurveTo(-18, -20, -36, -32, -40, -46);
    c.bezierCurveTo(-52, -28, -40, -2, -18, 6);
    c.bezierCurveTo(-8, 9, 0, 8, 4, 6);
    c.closePath();
  };
  part(ctx, tail, fur, shade, (c) => fillPath(c, (k) => oval(k, -41, -41, 11, 14, -0.5), cream));
  ctx.restore();

  // body
  const body = (c) => {
    c.moveTo(-46, -54 + bob);
    c.bezierCurveTo(-46, -76 + bob, -10, -74 + bob, 4, -72 + bob);
    c.bezierCurveTo(22, -82 + bob, 46, -70 + bob, 44, -52 + bob);
    c.bezierCurveTo(43, -32 + bob, 22, -26 + bob, 2, -32 + bob);
    c.bezierCurveTo(-20, -38 + bob, -46, -30 + bob, -46, -54 + bob);
    c.closePath();
  };
  part(ctx, body, fur, shade, (c) => {
    fillPath(c, (k) => oval(k, 30, -37 + bob, 22, 18, -0.4), cream);
    fillPath(c, (k) => oval(k, -8, -72 + bob, 34, 9, 0.02), '#7d869b');
  });

  leg(-33, 0, fur, false);
  leg(29, 0.5, fur, true);

  // head, bobbing a beat behind the body
  const hb = v.walking ? Math.sin(p * TAU * 2 - 1.1) * 2.8 : v.breath * 1.6;
  ctx.translate(2, hb + bob * 0.4);
  part(ctx, (c) => { c.moveTo(30, -84); c.lineTo(33, -108); c.quadraticCurveTo(47, -100, 50, -86); c.closePath(); }, '#7d869b', '#5b6276');
  part(ctx, (c) => {
    c.moveTo(22, -70);
    c.bezierCurveTo(24, -96, 56, -98, 64, -80);
    c.lineTo(88, -70);
    c.quadraticCurveTo(94, -64, 86, -58);
    c.bezierCurveTo(72, -50, 56, -46, 42, -50);
    c.lineTo(28, -46);
    c.lineTo(30, -55);
    c.lineTo(19, -56);
    c.closePath();
  }, fur, shade, (c) => {
    fillPath(c, (k) => { k.moveTo(38, -62); k.quadraticCurveTo(62, -72, 94, -68); k.lineTo(88, -44); k.lineTo(30, -44); k.closePath(); }, cream);
  });
  part(ctx, (c) => { c.moveTo(40, -86); c.lineTo(52, -111); c.quadraticCurveTo(64, -99, 60, -83); c.closePath(); }, fur, shade,
    (c) => fillPath(c, (k) => { k.moveTo(47, -87); k.lineTo(52.5, -101); k.lineTo(56.5, -86); k.closePath(); }, '#e7a9ae'));
  eye(ctx, 55, -76, 5.6, v.blink, '#ffc83a');
  line(ctx, (c) => { c.moveTo(47, -86); c.quadraticCurveTo(56, -87, 63, -81); }, OUTLINE, 2.6);
  part(ctx, (c) => oval(c, 89, -68, 6.5, 5.5), '#3f3a48', '#2a2530');
  line(ctx, (c) => { c.moveTo(88, -61); c.quadraticCurveTo(76, -53, 62, -57); }, OUTLINE, 2.4);
  // one friendly little tooth
  fillPath(ctx, (c) => { c.moveTo(73, -56.5); c.lineTo(78, -57.5); c.lineTo(76, -51); c.closePath(); }, '#ffffff');
  ctx.restore();
}

// ─── Zombie ─────────────────────────────────────────────────────────────────

export function drawZombie(ctx, m, ts) {
  const v = vitals(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 46);

  const p = v.phase * 0.95;
  const bob = v.walking ? Math.abs(Math.sin(p * TAU)) * -2.4 + 1.2 : v.breath * 0.6;
  const lurch = v.walking ? 0.09 + Math.sin(p * TAU) * 0.055 : 0.04 + v.breath * 0.012;
  const skin = '#9ccf7a';
  const skinShade = '#6fa45c';
  const farSkin = '#76a862';
  const hipY = -34 + bob;

  const leg = (hipX, offset, trouser, shoe) => {
    const f = v.walking ? footAt(p + offset, 21, 6, 0.62) : [hipX * 0.6, 0];
    const foot = [hipX + f[0], -5 + f[1]];
    const knee = joint(hipX, hipY, foot[0], foot[1], 15.5, 15.5, -1);
    limb(ctx, [[hipX, hipY], knee, foot], 9.5, trouser);
    part(ctx, (c) => oval(c, foot[0] + 3.5, foot[1] + 1, 8.5, 5), shoe, '#3f2c22');
  };

  const arm = (shX, shY, offset, color, sleeve) => {
    const wob = Math.sin((v.walking ? p * TAU : v.t * 1.7) + offset);
    const hand = [shX + 37 + wob * 1.5, shY - 1 + wob * 4];
    const elbow = joint(shX, shY, hand[0], hand[1], 20, 20, -1);
    limb(ctx, [elbow, hand], 6, color);
    limb(ctx, [[shX, shY], elbow], 7.5, sleeve);
    // droopy hand with two visible fingers
    limb(ctx, [hand, [hand[0] + 5, hand[1] + 4]], 4, color);
    limb(ctx, [hand, [hand[0] + 2, hand[1] + 7]], 4, color);
    part(ctx, (c) => oval(c, hand[0], hand[1], 4.8, 4.8), color, skinShade);
  };

  leg(-4, 0.5, '#57486b', '#5a4030');

  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lurch);
  ctx.translate(0, -hipY);
  arm(4, -61 + bob, 2.2, farSkin, '#3d7f7d');
  ctx.restore();

  leg(3, 0, '#6d5b84', '#6d4c36');

  // torso, head and near arm lean together
  ctx.translate(0, hipY);
  ctx.rotate(lurch);
  ctx.translate(0, -hipY);

  const torso = (c) => {
    c.moveTo(-12, hipY + 3);
    c.quadraticCurveTo(-16, -60 + bob, -6, -63 + bob);
    c.lineTo(7, -63 + bob);
    c.quadraticCurveTo(15, -58 + bob, 12, hipY + 2);
    // ragged hem
    c.lineTo(7, hipY - 2);
    c.lineTo(3, hipY + 6);
    c.lineTo(-2, hipY);
    c.lineTo(-7, hipY + 6);
    c.closePath();
  };
  part(ctx, torso, '#5aa9a2', '#3d7f7d', (c) => {
    fillPath(c, (k) => k.rect(-10, -49 + bob, 8, 8), '#e8b95c');
    line(c, (k) => { k.moveTo(3, -61 + bob); k.lineTo(0, -55 + bob); k.lineTo(-3, -61 + bob); }, '#2f6664', 2);
  });

  // big head tilted to one side
  ctx.save();
  ctx.translate(3, -62 + bob);
  ctx.rotate(Math.sin((v.walking ? p * TAU : v.t) + 1) * 0.06 - 0.03);
  part(ctx, (c) => oval(c, -17, -16, 4.5, 6), skin, skinShade);
  part(ctx, (c) => {
    c.moveTo(-18, -18);
    c.bezierCurveTo(-20, -44, 22, -46, 22, -20);
    c.bezierCurveTo(23, -4, 12, 3, 1, 3);
    c.bezierCurveTo(-11, 3, -17, -5, -18, -18);
    c.closePath();
  }, skin, skinShade);
  // tuft of hair
  part(ctx, (c) => {
    c.moveTo(-18, -22);
    c.bezierCurveTo(-20, -42, 8, -48, 17, -34);
    c.lineTo(9, -34);
    c.lineTo(8, -29);
    c.lineTo(1, -35);
    c.lineTo(-4, -28);
    c.lineTo(-9, -32);
    c.lineTo(-13, -22);
    c.closePath();
  }, '#5b4a35', '#3f3224');
  // big mismatched eyes
  part(ctx, (c) => oval(c, 0, -19, 6.6, 7), '#fffbe0', '#e6dfb8');
  part(ctx, (c) => oval(c, 14.5, -18, 5, 5.4), '#fffbe0', '#e6dfb8');
  if (v.blink) {
    fillPath(ctx, (c) => oval(c, 0, -19, 6.4, 6.8), skinShade);
    fillPath(ctx, (c) => oval(c, 14.5, -18, 4.8, 5.2), skinShade);
    line(ctx, (c) => { c.moveTo(-5, -19); c.lineTo(5, -19); c.moveTo(11, -18); c.lineTo(18, -18); }, OUTLINE, 2);
  } else {
    fillPath(ctx, (c) => oval(c, 2, -18.5, 2.8, 2.8), '#2b1d18');
    fillPath(ctx, (c) => oval(c, 15.5, -17.5, 2.2, 2.2), '#2b1d18');
  }
  // goofy open smile with one tooth
  part(ctx, (c) => { c.moveTo(1, -8); c.quadraticCurveTo(9, -5, 17, -9); c.quadraticCurveTo(11, 2, 1, -8); c.closePath(); }, '#5a2e38', '#421f28');
  fillPath(ctx, (c) => c.rect(6, -7, 3.4, 3.6), '#ffffff');
  // stitch
  line(ctx, (c) => { c.moveTo(-12, -11); c.lineTo(-5, -8); c.moveTo(-11, -7); c.lineTo(-9, -13); c.moveTo(-8, -6); c.lineTo(-6, -12); }, '#4a7040', 1.6);
  ctx.restore();

  arm(-2, -52 + bob, 0, skin, '#5aa9a2');
  ctx.restore();
}

// ─── Skeleton ───────────────────────────────────────────────────────────────

export function drawSkeleton(ctx, m, ts) {
  const v = vitals(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 44);

  const p = v.phase;
  const bob = v.walking ? Math.cos(p * TAU * 2) * 1.6 : v.breath * 0.7;
  const bone = '#f4efdf';
  const shade = '#c9bfa8';
  const far = '#c4bba6';
  const hipY = -34 + bob;

  const leg = (hipX, offset, color) => {
    const f = v.walking ? footAt(p + offset, 24, 9, 0.6) : [hipX * 0.7, 0];
    const foot = [hipX + f[0], -4 + f[1]];
    const knee = joint(hipX, hipY, foot[0], foot[1], 15.5, 15.5, -1);
    limb(ctx, [[hipX, hipY], knee, foot], 4.6, color);
    part(ctx, (c) => oval(c, knee[0], knee[1], 3.8, 3.8), color, shade);
    part(ctx, (c) => oval(c, foot[0] + 4, foot[1] + 0.5, 7, 3.6), color, shade);
  };

  const shY = -57 + bob;
  // the bow draws back while the attack is cooling down
  const draw = Math.max(0, Math.min(1, ((m.atkCd || 0) - 0.5) / 0.5));

  leg(-3, 0.5, far);
  // far arm holds the string
  const sHand = [17 - draw * 14 + (v.walking ? Math.sin(p * TAU) * 1.5 : 0), -46 + bob - draw * 6];
  const sElbow = joint(-2, shY, sHand[0], sHand[1], 15, 15, 1);
  limb(ctx, [[-2, shY], sElbow, sHand], 4.4, far);
  leg(3, 0, bone);

  // spine, pelvis, ribs
  limb(ctx, [[0, hipY], [1, shY]], 4.6, bone);
  part(ctx, (c) => oval(c, 0, hipY + 1, 9.5, 5.5), bone, shade);
  for (let i = 0; i < 3; i++) {
    const y = -56 + bob + i * 6.4;
    const w = 11.5 - i * 1.6;
    limb(ctx, [[-w, y + 2.5], [-w * 0.5, y], [w * 0.6, y], [w + 1, y + 3]], 3.2, bone);
  }

  // skull
  ctx.save();
  ctx.translate(2, shY - 2);
  ctx.rotate(v.walking ? Math.sin(p * TAU) * 0.05 : v.breath * 0.035);
  part(ctx, (c) => {
    c.moveTo(-18, -22);
    c.bezierCurveTo(-20, -48, 22, -49, 21, -23);
    c.bezierCurveTo(21, -14, 16, -12, 14, -10);
    c.lineTo(13, -3);
    c.quadraticCurveTo(2, 3, -8, -3);
    c.lineTo(-9, -10);
    c.quadraticCurveTo(-18, -12, -18, -22);
    c.closePath();
  }, bone, shade);
  // big soft eye sockets with friendly glints
  fillPath(ctx, (c) => oval(c, -1, -21, 6.4, 7.4), '#3b2c3c');
  fillPath(ctx, (c) => oval(c, 13.5, -21, 5.4, 6.8), '#3b2c3c');
  if (!v.blink) {
    fillPath(ctx, (c) => oval(c, 0.8, -21, 2.7, 3.1), '#8ff0ff');
    fillPath(ctx, (c) => oval(c, 15, -21, 2.3, 2.9), '#8ff0ff');
    fillPath(ctx, (c) => oval(c, -0.2, -22.4, 1, 1), '#ffffff');
    fillPath(ctx, (c) => oval(c, 14.1, -22.4, 0.9, 0.9), '#ffffff');
  }
  fillPath(ctx, (c) => { c.moveTo(8, -15); c.lineTo(5.5, -11); c.lineTo(10.5, -11); c.closePath(); }, '#3b2c3c');
  line(ctx, (c) => {
    c.moveTo(-3, -6); c.quadraticCurveTo(4, -3.5, 12, -6);
    for (let x = 0; x <= 9; x += 4.5) { c.moveTo(x, -7.6); c.lineTo(x, -2.4); }
  }, '#6e5f66', 1.6);
  ctx.restore();

  // bow arm and bow
  const hand = [30, -46 + bob - draw * 5 + (v.walking ? Math.sin(p * TAU) * 1.2 : 0)];
  const top = [hand[0] - 7, hand[1] - 22];
  const bot = [hand[0] - 7, hand[1] + 22];
  const bow = (c) => { c.moveTo(top[0], top[1]); c.bezierCurveTo(hand[0] + 9, hand[1] - 18, hand[0] + 9, hand[1] + 18, bot[0], bot[1]); };
  line(ctx, bow, OUTLINE, 5 + OL * 1.6);
  line(ctx, bow, '#b5763a', 5);
  const nock = [draw > 0 ? sHand[0] : top[0], hand[1]];
  line(ctx, (c) => { c.moveTo(top[0], top[1]); c.lineTo(nock[0], nock[1]); c.lineTo(bot[0], bot[1]); }, '#f7f0e0', 1.5);
  if (draw > 0) {
    line(ctx, (c) => { c.moveTo(nock[0], nock[1]); c.lineTo(hand[0] + 16, hand[1]); }, '#8a5830', 2.6);
    part(ctx, (c) => { c.moveTo(hand[0] + 15, hand[1] - 4); c.lineTo(hand[0] + 23, hand[1]); c.lineTo(hand[0] + 15, hand[1] + 4); c.closePath(); }, '#c3cbd6', '#7d8796');
  }
  const elbow = joint(3, shY + 2, hand[0], hand[1], 17, 17, -1);
  limb(ctx, [[3, shY + 2], elbow, hand], 4.6, bone);
  part(ctx, (c) => oval(c, hand[0] + 1, hand[1], 5, 5.4), bone, shade);
  ctx.restore();
}

export function roundRectLocal(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const PAINTERS = {
  rabbit: drawRabbit, wolf: drawWolf, zombie: drawZombie, skeleton: drawSkeleton,
  sheep: drawSheep, chicken: drawChicken, cow: drawCow, donkey: drawDonkey, redpanda: drawRedPanda,
};
// How far the art reaches above the feet, as a multiple of m.h (for the HP bar).
const HEADROOM = { rabbit: 1.5, wolf: 1.1, zombie: 1.1, skeleton: 1.08 };

/** One creature with its feet at (sx, sy). */
export function drawCreature(ctx, m, sx, sy, ts) {
  const dir = (m.facing || m.vx || 1) < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(sx, sy);

  // HP bar if hurt (drawn before the facing flip so it always drains leftwards)
  if (m.hp < m.maxHp && m.hostile) {
    const pct = Math.max(0, m.hp / m.maxHp);
    const bw = ts * 0.8;
    const bh = Math.max(3, ts * 0.11);
    const by = -(m.h || 1) * ts * (HEADROOM[m.kind] || 1.2) - bh * 1.8;
    ctx.fillStyle = 'rgba(30,18,14,0.75)';
    roundRectLocal(ctx, -bw / 2 - 1.5, by - 1.5, bw + 3, bh + 3, bh / 2 + 1.5);
    ctx.fill();
    if (pct > 0) {
      ctx.fillStyle = '#ff5a4f';
      roundRectLocal(ctx, -bw / 2, by, Math.max(bh, bw * pct), bh, bh / 2);
      ctx.fill();
    }
  }

  if (dir < 0) ctx.scale(-1, 1);
  lightDir = dir;
  // optional: only if the simulation ever records a hurt timer
  flash = m.hurtT > 0 ? (Math.sin(performance.now() / 35) > 0 ? 0.75 : 0.25) : 0;
  try {
    (PAINTERS[m.kind] || drawRabbit)(ctx, m, ts);
  } finally {
    flash = 0;
    lightDir = 1;
    ctx.restore();
  }
}

// ─── Dropped items ──────────────────────────────────────────────────────────

const FURNITURE_DROP = new Set([
  BLOCK.DOOR, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, BLOCK.CHEST, BLOCK.FURNACE, BLOCK.WORKBENCH,
  BLOCK.BENCH2, BLOCK.BENCH3, BLOCK.RED_GLASS, BLOCK.YELLOW_GLASS, BLOCK.GREEN_GLASS, BLOCK.BLUE_GLASS,
  BLOCK.PLATFORM, BLOCK.CAMPFIRE, BLOCK.SIGN, BLOCK.LADDER, BLOCK.FENCE, BLOCK.FENCE_GATE,
  BLOCK.TRAPDOOR, BLOCK.IRON_TRAPDOOR,
]);

/** The icon for a dropped thing, centred at (cx, cy). */
function dropIcon(ctx, id, cx, cy, s) {
  const x = cx - s / 2;
  const y = cy - s / 2;
  if (typeof id !== 'number') {
    if (drawItemCached(ctx, id, x - s * 0.08, y - s * 0.08, s * 1.16)) return;
  } else if (id === BLOCK.TORCH) {
    drawTorchSprite(ctx, x, y, s, 'floor', 0);
    return;
  } else if (id === BLOCK.LANTERN) {
    drawLanternSprite(ctx, x, y, s, 'floor', 0);
    return;
  } else if (BLOCK_META[id] && BLOCK_META[id].shape) {
    drawShape(ctx, id, x, y, s, s);
    return;
  } else if (FURNITURE_DROP.has(oakOf(id)) || isDecor(id)) {
    drawFurniturePiece(ctx, x, y, s, id, { light: 1, bed: isBed(id) ? 'icon' : null });
    return;
  }
  // block chip: a rounded little tile
  const tex = typeof id === 'number' ? (getSoftTex(id) || getCubeTex(id)) : null;
  const k = s * 0.84;
  ctx.save();
  roundRectLocal(ctx, cx - k / 2, cy - k / 2, k, k, k * 0.22);
  if (tex) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(tex, cx - k / 2, cy - k / 2, k, k);
    ctx.restore();
  } else {
    ctx.fillStyle = (BLOCK_META[id] && BLOCK_META[id].color) || '#d9d2c4';
    ctx.fill();
  }
  roundRectLocal(ctx, cx - k / 2, cy - k / 2, k, k, k * 0.22);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.stroke();
  ctx.restore();
}

/** A dropped item resting at (sx, sy), bobbing above its shadow. */
export function drawDrop(ctx, d, sx, sy, ts) {
  const s = ts * 0.46;
  const wave = Math.sin((d.bob || 0) * 0.6);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, d.life / 2));
  ctx.fillStyle = 'rgba(30,18,30,0.24)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + ts * 0.03, s * (0.4 - wave * 0.04), s * 0.1, 0, 0, TAU);
  ctx.fill();
  const cy = sy - s * 0.56 - (wave + 1) * ts * 0.04;
  if (d.count > 1) dropIcon(ctx, d.id, sx + s * 0.2, cy - s * 0.14, s * 0.86);
  dropIcon(ctx, d.id, sx, cy, s);
  ctx.restore();
}

export function drawEntities(ctx, ents, cam, ts) {
  const margin = ts * 2.5;
  // Shortest way round, so things stay visible across the world wrap seam.
  const screenX = (x) => wrapDeltaX(cam.x, x) * ts + W / 2;

  for (const d of ents.drops) {
    const sx = screenX(d.x);
    const sy = (d.y - cam.y) * ts + H / 2;
    if (sx < -margin || sx > W + margin || sy < -margin || sy > H + margin) continue;
    drawDrop(ctx, d, sx, sy, ts);
  }

  function drawOne(m) {
    const sx = screenX(m.x);
    const sy = (m.y + (m.lift || 0) - cam.y) * ts + H / 2;
    // cull offscreen
    if (sx < -margin || sx > W + margin || sy < -margin || sy > H + margin) return;
    drawCreature(ctx, m, sx, sy, ts);
  }

  if (ents.hostiles) {
    for (const h of ents.hostiles) drawOne(h);
  }
  for (const a of ents.animals || []) if (!a.ridden) drawOne(a);   // his is drawn with him
  for (const c of ents.critters) drawOne(c);
}

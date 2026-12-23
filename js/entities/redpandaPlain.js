/** The red panda drawn in code: what shows until the painted sheet has loaded. */
import { part, limb, line, fillPath, oval, eye, creatureSpace, drawMobShadow, OUTLINE } from './draw.js';
import { chunk, pose, leg, collar, hearts } from './animalDraw.js';

const COAT = '#d05a26';
const SHADE = '#a63f18';
const DARK = '#43261f';
const DARKER = '#2e1915';
const WHITE = '#fdf4e6';
const CREAM = '#eba866';
const TEAR = '#8c2c12';

export function drawPlainPanda(ctx, m, ts) {
  const p = pose(m);
  const s = m.state;
  const nap = s === 'nap' && !p.walking;
  const munch = (s === 'munch' || s === 'eat') && !p.walking;
  const sit = (s === 'sit' || munch) && !p.walking;
  const rear = s === 'rear' && !p.walking;
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, nap ? 104 : sit ? 90 : 100);
  ctx.translate(0, -p.hop);
  if (nap) napping(ctx, m, p);
  else if (sit) sitting(ctx, m, p, munch);
  else if (rear) rearing(ctx, m, p);
  else standing(ctx, m, p);
  hearts(ctx, m, rear ? 170 : 112);
  ctx.restore();
}

// ─── Poses ──────────────────────────────────────────────────────────────────

function standing(ctx, m, p) {
  leg(ctx, p, -20, -30, 0.5, 13, DARKER);
  leg(ctx, p, 24, -30, 0, 13, DARKER);
  ctx.save();
  ctx.translate(0, -p.bob);
  // the tail sways behind him
  ctx.save();
  ctx.translate(-32, -44);
  ctx.rotate(Math.sin(p.walking ? p.phase * Math.PI * 2 : p.t * 1.6) * 0.09);
  chunk(ctx, m, 'pandaTail', -78, -52, 92, 72, standTail);
  ctx.restore();
  ctx.restore();
  leg(ctx, p, -30, -30, 0, 14, DARK);
  leg(ctx, p, 14, -30, 0.5, 14, DARK);
  ctx.save();
  ctx.translate(0, -p.bob);
  chunk(ctx, m, 'panda', -50, -74, 92, 62, standBody);
  if (m.tame) collar(ctx, m, 24, -42, 17, 9, -0.35);
  // Now and then he looks back over his shoulder.
  const look = p.walking ? 0 : Math.sin(p.t * 0.55);
  ctx.translate(28, -61);
  if (look < -0.82) ctx.scale(-1, 1);
  ctx.rotate(p.walking ? Math.sin(p.phase * Math.PI * 4) * 0.03 : Math.sin(p.t * 1.1) * 0.09);
  head(ctx, m, p.blink, false);
  ctx.restore();
}

function sitting(ctx, m, p, munch) {
  const chew = munch ? Math.sin(p.t * 11) : 0;
  chunk(ctx, m, 'pandaSit', -38, -76, 76, 78, sitBody);
  ctx.save();
  ctx.translate(0, -p.breath * 0.8);
  if (m.tame) collar(ctx, m, 4, -52, 18, 9, 0);
  ctx.save();
  ctx.translate(3, -74 + chew * 1.2);
  ctx.rotate(munch ? 0.08 + chew * 0.03 : Math.sin(p.t * 0.8) * 0.12);
  head(ctx, m, p.blink || (munch && Math.sin(p.t * 0.9) > 0.55), false);
  ctx.restore();
  if (munch) {
    chunk(ctx, m, 'pandaSprig', -24, -92, 94, 80, sprig);
    // two paws round the cane
    for (const [ax, hx, hy] of [[-17, -2, -40], [19, 20, -48]]) {
      limb(ctx, [[ax, -44], [(ax + hx) / 2 + (ax < 0 ? -3 : 7), -32], [hx, hy]], 11, DARK);
      part(ctx, (c) => oval(c, hx, hy, 7, 6.5), DARK, DARKER);
    }
    for (let i = 0; i < 2; i++) {
      const f = (p.t * 0.8 + i * 0.5) % 1;
      fillPath(ctx, (c) => oval(c, 16 + f * 14 + i * 5, -52 + f * 34, 3.4, 1.7, f * 5), '#8fc94a');
    }
  } else {
    for (const [ax, hx] of [[-14, -8], [16, 14]]) {
      limb(ctx, [[ax, -40], [hx, -13]], 12, DARK);
      part(ctx, (c) => oval(c, hx + 2, -10, 8, 6), DARK, DARKER);
    }
  }
  ctx.restore();
  // The tail comes round in front of his feet.
  ctx.save();
  ctx.translate(Math.sin(p.t * 1.3) * 1.2, 0);
  chunk(ctx, m, 'pandaSitTail', -64, -46, 116, 58, sitTail);
  ctx.restore();
}

/** Up on its hind legs, both arms straight up. */
function rearing(ctx, m, p) {
  ctx.rotate(Math.sin(p.t * 2.3) * 0.03);
  chunk(ctx, m, 'pandaRearTail', -84, -52, 92, 60, rearTail);
  for (const x of [-13, 15]) {
    limb(ctx, [[x, -44], [x, -10]], 17, DARK);
    part(ctx, (c) => oval(c, x + 3, -7, 12, 8), DARK, DARKER);
  }
  for (const d of [-1, 1]) {
    limb(ctx, [[d * 14, -82], [d * 34, -102], [d * 36, -138]], 13, DARK);
    part(ctx, (c) => oval(c, d * 36, -141, 9, 9), DARK, DARKER);
    fillPath(ctx, (c) => oval(c, d * 36, -139, 4.5, 4), '#8a5a4c');
  }
  part(ctx, (c) => oval(c, 0, -64, 25, 38), COAT, SHADE, (c) => fillPath(c, (k) => oval(k, 4, -58, 18, 38), DARK));
  if (m.tame) collar(ctx, m, 3, -95, 18, 8, 0);
  ctx.save();
  ctx.translate(2, -117);
  head(ctx, m, p.blink, false);
  ctx.restore();
}

function napping(ctx, m, p) {
  const breath = p.breath * 1.3;
  ctx.save();
  ctx.translate(0, -breath * 0.5);
  chunk(ctx, m, 'pandaNap', -52, -68, 100, 70, napBody);
  ctx.restore();
  ctx.save();
  ctx.translate(19, -28 - breath * 0.4);
  ctx.rotate(0.2);
  ctx.scale(0.93, 0.93);
  head(ctx, m, true, true);
  ctx.restore();
  chunk(ctx, m, 'pandaNapTail', -62, -36, 112, 46, napTail);
  zzz(ctx, p.t, 40, -58);
}

/** Little sleeping z's rising from (x0, y0). */
export function zzz(ctx, t, x0, y0) {
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.32 + i / 3) % 1;
    const x = x0 + f * 20 + Math.sin(f * 7) * 4;
    const y = y0 - f * 44;
    const r = 3.5 + f * 4;
    const z = (c) => { c.moveTo(x - r, y - r); c.lineTo(x + r, y - r); c.lineTo(x - r, y + r); c.lineTo(x + r, y + r); };
    ctx.globalAlpha = Math.min(1, (1 - f) * 1.8);
    line(ctx, z, OUTLINE, 5);
    line(ctx, z, '#ffffff', 2.4);
    ctx.globalAlpha = 1;
  }
}

// ─── Parts ──────────────────────────────────────────────────────────────────

/** A bushy ringed tail along a curve of three points, fat in the middle. */
function tail(ctx, a, b, c, fat) {
  const N = 26;
  const at = (i) => {
    const t = i / N;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
      fat * (0.62 + 0.38 * Math.sin(Math.PI * (0.18 + t * 0.74)))];
  };
  for (let i = 0; i <= N; i++) {
    const [x, y, r] = at(i);
    fillPath(ctx, (k) => oval(k, x, y, r + 2.6, r + 2.6), OUTLINE);
  }
  // Ring by ring from the root, so each edge curves round like fur.
  for (let i = 0; i <= N; i++) {
    const [x, y, r] = at(i);
    const band = Math.floor((i + 1) / 4);
    const color = i > N - 4 ? DARKER : band % 2 ? CREAM : COAT;
    fillPath(ctx, (k) => oval(k, x, y, r, r), color);
  }
  // a soft light along the top of the fur
  ctx.globalAlpha = 0.28;
  line(ctx, (k) => { k.moveTo(a[0], a[1] - fat * 0.45); k.quadraticCurveTo(b[0], b[1] - fat * 0.5, c[0], c[1] - fat * 0.35); }, '#ffe2bc', fat * 0.34);
  ctx.globalAlpha = 1;
}

function standTail(ctx) {
  tail(ctx, [0, 2], [-44, 14], [-58, -30], 15);
}

function rearTail(ctx) {
  tail(ctx, [-12, -30], [-52, 4], [-70, -30], 12);
}

function standBody(ctx) {
  const shape = (c) => {
    c.moveTo(-40, -44);
    c.bezierCurveTo(-42, -66, -18, -70, 4, -66);
    c.bezierCurveTo(26, -66, 36, -52, 34, -40);
    c.bezierCurveTo(32, -22, 8, -17, -12, -19);
    c.bezierCurveTo(-32, -19, -39, -30, -40, -44);
    c.closePath();
  };
  part(ctx, shape, COAT, SHADE, (c) => {
    fillPath(c, (k) => oval(k, -1, -18, 40, 14, -0.05), DARK);
    line(c, (k) => { k.moveTo(-27, -57); k.quadraticCurveTo(-12, -64, 5, -60); }, '#e8803f', 4);
  });
}

function sitBody(ctx) {
  // haunches, chest, then the dark tummy
  part(ctx, (c) => oval(c, -19, -20, 17, 19), COAT, SHADE);
  part(ctx, (c) => {
    c.moveTo(-24, -14);
    c.bezierCurveTo(-30, -48, -18, -66, 4, -66);
    c.bezierCurveTo(26, -66, 32, -44, 28, -14);
    c.quadraticCurveTo(2, -2, -24, -14);
    c.closePath();
  }, COAT, SHADE, (c) => fillPath(c, (k) => oval(k, 6, -20, 19, 34), DARK));
  for (const x of [-14, 22]) {
    part(ctx, (c) => oval(c, x, -7, 12, 8.5), DARK, DARKER);
    fillPath(ctx, (c) => oval(c, x + 3, -6, 4.5, 3.4), '#8a5a4c');
  }
}

function sitTail(ctx) {
  tail(ctx, [-26, -18], [-8, -3], [38, -13], 11.5);
}

function napBody(ctx) {
  part(ctx, (c) => {
    c.moveTo(-44, -16);
    c.bezierCurveTo(-50, -54, -20, -66, 4, -58);
    c.bezierCurveTo(34, -54, 44, -34, 38, -12);
    c.bezierCurveTo(20, 2, -36, 2, -44, -16);
    c.closePath();
  }, COAT, SHADE, (c) => {
    fillPath(c, (k) => oval(k, -6, -2, 36, 13), DARK);
    line(c, (k) => { k.moveTo(-32, -44); k.quadraticCurveTo(-18, -56, 0, -52); }, '#e8803f', 4.5);
    line(c, (k) => { k.moveTo(-28, -14); k.quadraticCurveTo(-30, -36, -10, -40); }, SHADE, 3);
  });
}

function napTail(ctx) {
  tail(ctx, [-40, -22], [-16, 0], [36, -14], 12);
}

/** A cane of bamboo held across the mouth. */
function sprig(ctx) {
  limb(ctx, [[-16, -30], [36, -58]], 7, '#8cbc48');
  line(ctx, (c) => { c.moveTo(-10, -35); c.lineTo(28, -55); }, '#c4e27a', 2.2);
  for (const [x, y] of [[-3, -37], [22, -50]]) line(ctx, (c) => { c.moveTo(x - 3, y - 5); c.lineTo(x + 3, y + 5); }, '#3f6a2a', 2.6);
  for (const [x, y, a, col] of [[45, -66, -0.55, '#7cb844'], [46, -55, 0.25, '#5c9a38'], [37, -70, -1.5, '#9ccc58']]) {
    part(ctx, (c) => oval(c, x, y, 13, 5, a), col, '#4a8030');
  }
}

/** A big round face turned a little toward where he is going. */
function head(ctx, m, shut, asleep) {
  chunk(ctx, m, 'pandaHead' + +shut + +asleep, -38, -40, 80, 70, (g) => face(g, shut, asleep));
}

function face(ctx, shut, asleep) {
  // ears: white all round, russet deep inside
  for (const [side, x] of [[-1, -18], [1, 19]]) {
    const ear = (c) => {
      c.moveTo(x - side * 11, -18);
      c.quadraticCurveTo(x + side * 6, -38, x + side * 14, -32);
      c.quadraticCurveTo(x + side * 17, -18, x + side * 10, -6);
      c.closePath();
    };
    part(ctx, ear, WHITE, '#e6d6c2');
    fillPath(ctx, (c) => {
      c.moveTo(x - side * 3, -18);
      c.quadraticCurveTo(x + side * 6, -30, x + side * 10, -27);
      c.quadraticCurveTo(x + side * 11, -20, x + side * 7, -13);
      c.closePath();
    }, '#8f3318');
  }
  // a wide head with tufty cheeks
  const skull = (c) => {
    c.moveTo(1, -24);
    c.bezierCurveTo(20, -24, 30, -12, 30, 2);
    c.lineTo(35, 9);
    c.lineTo(27, 11);
    c.lineTo(29, 17);
    c.quadraticCurveTo(16, 26, 3, 26);
    c.quadraticCurveTo(-13, 26, -24, 19);
    c.lineTo(-30, 18);
    c.lineTo(-27, 12);
    c.lineTo(-34, 9);
    c.lineTo(-29, 2);
    c.bezierCurveTo(-29, -12, -18, -24, 1, -24);
    c.closePath();
  };
  part(ctx, skull, COAT, SHADE, (c) => {
    // white cheeks
    fillPath(c, (k) => { oval(k, -23, 13, 13, 11, 0.45); oval(k, 28, 12, 11, 10, -0.45); }, WHITE);
    // white muzzle
    fillPath(c, (k) => oval(k, 5, 14, 14.5, 12), WHITE);
    // tear marks from the eyes down
    line(c, (k) => { k.moveTo(-10, 2); k.quadraticCurveTo(-13, 12, -18, 20); }, TEAR, 6);
    line(c, (k) => { k.moveTo(16, 2); k.quadraticCurveTo(19, 11, 23, 19); }, TEAR, 6);
  });
  // white brows
  fillPath(ctx, (c) => { oval(c, -11, -12, 6.5, 4.4, -0.35); oval(c, 16, -12, 6, 4.4, 0.35); }, WHITE);
  if (shut) {
    for (const x of [-9, 15]) {
      line(ctx, (c) => { c.moveTo(x - 5, -1); c.quadraticCurveTo(x, asleep ? 4 : -5, x + 5, -1); }, DARKER, 2.8);
    }
  } else {
    eye(ctx, -9, -1, 5, false);
    eye(ctx, 15, -1, 4.8, false);
  }
  // nose and a little smile
  fillPath(ctx, (c) => {
    c.moveTo(1, 7);
    c.quadraticCurveTo(6, 4.5, 11, 7);
    c.quadraticCurveTo(10, 12, 6, 12.5);
    c.quadraticCurveTo(2, 12, 1, 7);
  }, DARKER);
  fillPath(ctx, (c) => oval(c, 4, 7.6, 1.6, 1), '#a8847a');
  line(ctx, (c) => {
    c.moveTo(6, 12.5); c.lineTo(6, 15.5);
    c.moveTo(0, 16.5); c.quadraticCurveTo(3, 19, 6, 15.5); c.quadraticCurveTo(9, 19, 12, 16.5);
  }, DARKER, 2);
  if (!asleep) fillPath(ctx, (c) => { oval(c, -21, 8, 4.5, 3); oval(c, 26, 7, 3.8, 2.8); }, 'rgba(240,110,100,0.42)');
}

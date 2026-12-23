/**
 * Sheep, chicken and cow, in creature units (100 = hitbox height, feet at the
 * origin, facing +x) like the other creatures in draw.js.
 */
import {
  part, limb, line, fillPath, oval, eye, footAt, vitals, creatureSpace, drawMobShadow, OUTLINE,
} from './draw.js';

const COLLAR = '#d8343c';

// Bodies and heads keep their shape and only move, so each is painted once and
// then placed like a sticker. Legs and tails bend, so they stay live.
const CHUNKS = new Map();
export const MAX_CHUNKS = 64;
export function chunkCacheSize() { return CHUNKS.size; }

function makeSurface(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Draw `paint(g)`, which stays inside the box, from the store when there is a canvas. */
export function chunk(ctx, m, name, x, y, w, h, paint) {
  const at = m.hurtT > 0 || typeof ctx.getTransform !== 'function' ? null : ctx.getTransform();
  // A little over the screen's own sharpness, so a turned head stays crisp.
  const ppu = at ? Math.ceil(Math.hypot(at.a, at.b) * 1.3 * 4) / 4 : 0;
  if (ppu > 0 && ppu <= 8) {
    // Facing left is mirrored, and the shading is painted the other way round.
    const key = name + (at.a * at.d - at.b * at.c < 0 ? '<' : '>') + ppu;
    let img = CHUNKS.get(key);
    if (img) {
      CHUNKS.delete(key);             // re-insert: the map's order is the age
    } else {
      img = makeSurface(Math.ceil(w * ppu), Math.ceil(h * ppu));
      const g = img && img.getContext('2d');
      if (g) {
        g.scale(ppu, ppu);
        g.translate(-x, -y);
        g.lineCap = ctx.lineCap;
        g.lineJoin = ctx.lineJoin;
        paint(g);
        if (CHUNKS.size >= MAX_CHUNKS) CHUNKS.delete(CHUNKS.keys().next().value);
      } else img = null;
    }
    if (img) {
      CHUNKS.set(key, img);
      ctx.drawImage(img, x, y, img.width / ppu, img.height / ppu);
      return;
    }
  }
  paint(ctx);
}

/** How far the head is down (0..1) while eating, with a little chewing. */
export function pose(m) {
  const v = vitals(m);
  const eating = m.state === 'eat';
  const walking = !!m.moving;
  return {
    ...v,
    walking,
    down: eating ? 0.85 + Math.sin(v.t * 11) * 0.15 : 0,
    bob: walking ? Math.abs(Math.sin(v.phase * Math.PI * 2)) * 3 : v.breath * 1.2,
    hop: m.hopT > 0 ? Math.sin((m.hopT / 0.3) * Math.PI) * 18 : 0,
  };
}

/** A leg from hip to foot; `off` is its place in the walk cycle. */
export function leg(ctx, p, hx, hy, off, width, color, hoof) {
  const [sx, sy] = p.walking ? footAt(p.phase + off, 20, 10, 0.6) : [0, 0];
  const foot = [hx + sx, -5 + sy];
  limb(ctx, [[hx, hy], foot], width, color);
  if (hoof) limb(ctx, [[foot[0], foot[1] - 1], [foot[0] + 2, foot[1] + 1]], width, hoof);
}

export function collar(ctx, m, x, y, rx, ry, rot) {
  ctx.save();
  ctx.translate(x, y);
  chunk(ctx, m, 'collar' + rx + ',' + ry + ',' + rot, -24, -24, 48, 56, (g) => paintCollar(g, 0, 0, rx, ry, rot));
  ctx.restore();
}

function paintCollar(ctx, x, y, rx, ry, rot) {
  line(ctx, (c) => c.ellipse(x, y, rx, ry, rot, 0.15, Math.PI - 0.15), OUTLINE, 9);
  line(ctx, (c) => c.ellipse(x, y, rx, ry, rot, 0.15, Math.PI - 0.15), COLLAR, 5.5);
  part(ctx, (c) => oval(c, x, y + ry + 3, 4.5, 4.5), '#ffd24a', '#d99a1e');
}

export function hearts(ctx, m, top) {
  if (!(m.loveT > 0)) return;
  const t = 1.4 - m.loveT;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 26 + Math.sin(t * 5 + i * 2) * 5;
    const y = -top - t * 34 - (i === 1 ? 14 : 0);
    ctx.globalAlpha = Math.min(1, m.loveT * 2);
    part(ctx, (c) => {
      c.moveTo(x, y + 9);
      c.bezierCurveTo(x - 15, y - 1, x - 9, y - 14, x, y - 5);
      c.bezierCurveTo(x + 9, y - 14, x + 15, y - 1, x, y + 9);
    }, '#ff5d7a', '#d63a5c');
  }
  ctx.globalAlpha = 1;
}

export function drawSheep(ctx, m, ts) {
  const p = pose(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 90);
  ctx.translate(0, -p.hop);
  const face = '#5a4a46';
  leg(ctx, p, -22, -32, 0.5, 9, '#463936');
  leg(ctx, p, 24, -32, 0, 9, '#463936');
  leg(ctx, p, -32, -32, 0, 10, face);
  leg(ctx, p, 14, -32, 0.5, 10, face);
  ctx.save();
  ctx.translate(0, -p.bob);
  chunk(ctx, m, 'sheep' + !!m.shorn, -66, -98, 116, 90, (g) => sheepBody(g, m.shorn));
  // head
  ctx.save();
  ctx.translate(36, -62 + p.down * 36);
  ctx.rotate(p.down * 0.5);
  chunk(ctx, m, 'ewe' + !!m.shorn + p.blink, -30, -34, 66, 64, (g) => sheepHead(g, m.shorn, p.blink));
  ctx.restore();
  if (m.tame) collar(ctx, m, 33, -58 + p.down * 22, 11, 14, -0.5);
  ctx.restore();
  hearts(ctx, m, 100);
  ctx.restore();
}

function sheepBody(ctx, shorn) {
  if (shorn) {
    part(ctx, (c) => oval(c, -8, -46, 38, 23), '#f3d9cb', '#dcb9a8');
    line(ctx, (c) => { c.moveTo(-28, -52); c.lineTo(-20, -55); c.moveTo(-6, -38); c.lineTo(3, -40); c.moveTo(6, -55); c.lineTo(13, -53); }, '#c9a291', 2.5);
  } else {
    // one outline around a cloud of puffs
    const puffs = [[-40, -48, 17], [-24, -66, 19], [2, -70, 20], [23, -58, 18], [18, -38, 17], [-6, -34, 19], [-30, -36, 17], [-9, -52, 30]];
    for (const [x, y, r] of puffs) line(ctx, (c) => oval(c, x, y, r, r), OUTLINE, 6);
    for (const [x, y, r] of puffs) fillPath(ctx, (c) => oval(c, x, y, r, r), '#e4d9ce');
    for (const [x, y, r] of puffs) fillPath(ctx, (c) => oval(c, x - 3, y - 4, r - 4, r - 4), '#fdf8f0');
  }
}

function sheepHead(ctx, shorn, blink) {
  const face = '#5a4a46';
  part(ctx, (c) => oval(c, -8, -6, 7, 14, 1.1), face, '#3f322f');
  part(ctx, (c) => oval(c, 10, 2, 19, 17, 0.25), face, '#453734');
  if (!shorn) part(ctx, (c) => oval(c, 4, -14, 13, 10), '#fdf8f0', '#e4d9ce');
  eye(ctx, 15, -2, 6, blink, '#ffffff');
  fillPath(ctx, (c) => oval(c, 24, 9, 5, 3.5), '#f4a9b4');
}

export function drawChicken(ctx, m, ts) {
  const p = pose(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 66);
  ctx.translate(0, -p.hop);
  const feet = (hx, off) => {
    const [sx, sy] = p.walking ? footAt(p.phase * 1.6 + off, 22, 10, 0.55) : [0, 0];
    limb(ctx, [[hx, -28], [hx + sx, -4 + sy]], 5.5, '#f5a623');
    limb(ctx, [[hx + sx - 4, -3 + sy], [hx + sx + 11, -3 + sy]], 4.5, '#f5a623');
  };
  feet(-10, 0.5);
  feet(8, 0);
  ctx.save();
  ctx.translate(0, -p.bob);
  chunk(ctx, m, 'hen', -62, -102, 100, 92, chickenBody);
  const flap = p.walking ? Math.sin(p.t * 14) * 0.18 : 0;
  part(ctx, (c) => oval(c, -9, -44, 19, 13, 0.3 + flap), '#f1ede8', '#d2c9c0');
  // head pecks down to eat
  ctx.save();
  ctx.translate(24, -66 + p.down * 44);
  ctx.rotate(p.down * 0.9);
  chunk(ctx, m, 'beak' + p.blink, -26, -40, 68, 68, (g) => chickenHead(g, p.blink));
  ctx.restore();
  if (m.tame) collar(ctx, m, 18, -54 + p.down * 26, 12, 10, -0.5);
  ctx.restore();
  hearts(ctx, m, 100);
  ctx.restore();
}

function chickenBody(ctx) {
  part(ctx, (c) => {
    c.moveTo(-24, -52); c.quadraticCurveTo(-52, -88, -44, -90);
    c.quadraticCurveTo(-30, -84, -22, -74); c.quadraticCurveTo(-26, -90, -16, -86);
    c.quadraticCurveTo(-6, -74, -8, -58); c.closePath();
  }, '#ffffff', '#d9d3cc');
  part(ctx, (c) => oval(c, -5, -44, 33, 26, -0.1), '#ffffff', '#ddd6ce');
}

function chickenHead(ctx, blink) {
  part(ctx, (c) => { oval(c, -4, -21, 6, 8); oval(c, 6, -22, 6, 9); }, '#ee3f48', '#c4202c');
  part(ctx, (c) => oval(c, 2, -4, 18, 19), '#ffffff', '#ddd6ce');
  part(ctx, (c) => { c.moveTo(16, -10); c.lineTo(34, -2); c.lineTo(17, 4); c.closePath(); }, '#ffb62e', '#e08a10');
  part(ctx, (c) => oval(c, 15, 10, 5, 8), '#ee3f48', '#c4202c');
  eye(ctx, 7, -7, 5.5, blink);
}

export function drawCow(ctx, m, ts) {
  const p = pose(m);
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 96);
  ctx.translate(0, -p.hop);
  const coat = '#fbf6ee';
  const shade = '#dcd0c4';
  const patch = '#4a3631';
  leg(ctx, p, -26, -36, 0.5, 11, shade, patch);
  leg(ctx, p, 24, -36, 0, 11, shade, patch);
  leg(ctx, p, -38, -36, 0, 12, coat, patch);
  leg(ctx, p, 14, -36, 0.5, 12, coat, patch);
  ctx.save();
  ctx.translate(0, -p.bob);
  const swish = Math.sin(p.t * 2.2) * 5;
  limb(ctx, [[-47, -62], [-56, -48], [-56 + swish, -30]], 4, coat);
  ctx.save();
  ctx.translate(-56 + swish, -27);
  chunk(ctx, m, 'cowTail', -10, -13, 20, 26, (g) => part(g, (c) => oval(c, 0, 0, 5, 8), patch, '#33231f'));
  ctx.restore();
  chunk(ctx, m, 'cow', -58, -92, 102, 74, cowBody);
  // head
  ctx.save();
  ctx.translate(34, -72 + p.down * 44);
  ctx.rotate(p.down * 0.45);
  chunk(ctx, m, 'muzzle' + p.blink, -36, -42, 78, 76, (g) => cowHead(g, p.blink));
  ctx.restore();
  if (m.tame) collar(ctx, m, 29, -62 + p.down * 30, 12, 17, -0.55);
  ctx.restore();
  hearts(ctx, m, 104);
  ctx.restore();
}

function cowBody(ctx) {
  const coat = '#fbf6ee';
  const shade = '#dcd0c4';
  const patch = '#4a3631';
  part(ctx, (c) => oval(c, -14, -34, 12, 9), '#f7adb8', '#dd8c9a');
  part(ctx, (c) => {
    c.moveTo(-48, -60);
    c.bezierCurveTo(-50, -84, -30, -80, 0, -78);
    c.bezierCurveTo(32, -80, 34, -62, 30, -46);
    c.bezierCurveTo(26, -30, -2, -32, -24, -34);
    c.bezierCurveTo(-46, -34, -48, -44, -48, -60);
    c.closePath();
  }, coat, shade, (c) => {
    fillPath(c, (k) => oval(k, -30, -66, 15, 13, 0.4), patch);
    fillPath(c, (k) => oval(k, 6, -44, 14, 12, -0.3), patch);
    fillPath(c, (k) => oval(k, 12, -76, 10, 7), patch);
  });
}

function cowHead(ctx, blink) {
  const coat = '#fbf6ee';
  const shade = '#dcd0c4';
  const patch = '#4a3631';
  for (const x of [-4, 16]) limb(ctx, [[x, -17], [x - 2, -26], [x + 3, -30]], 4.5, '#f0ddb0');
  part(ctx, (c) => oval(c, -14, -10, 12, 7, -0.4), patch, '#33231f');
  part(ctx, (c) => oval(c, 7, -1, 21, 21), coat, shade, (c) => fillPath(c, (k) => oval(k, -3, -14, 12, 10), patch));
  part(ctx, (c) => oval(c, 18, 12, 17, 12, 0.15), '#f7adb8', '#dd8c9a');
  fillPath(ctx, (c) => { oval(c, 15, 10, 2.4, 3.4); oval(c, 26, 11, 2.4, 3.4); }, '#8a4450');
  eye(ctx, 12, -8, 6, blink);
}

export function drawDonkey(ctx, m, ts) {
  const p = pose(m);
  const run = m.moving && m.state === 'run';
  ctx.save();
  creatureSpace(ctx, m, ts, 100);
  drawMobShadow(ctx, 100);
  ctx.translate(0, -p.hop);
  const coat = '#a69a92';
  const shade = '#877b74';
  const pale = '#e9e0d6';
  const dark = '#453a36';
  const step = (hx, off, width, color) => {
    const [sx, sy] = p.walking ? footAt(p.phase + off, run ? 34 : 20, run ? 18 : 10, run ? 0.4 : 0.6) : [0, 0];
    const foot = [hx + sx, -5 + sy];
    limb(ctx, [[hx, -40], foot], width, color);
    limb(ctx, [[foot[0], foot[1] - 1], [foot[0] + 2, foot[1] + 1]], width, dark);
  };
  // A run pairs the front legs and the back legs; a walk goes one at a time.
  step(-26, 0.5, 10, shade);
  step(24, run ? 0.1 : 0, 10, shade);
  step(-36, run ? 0.6 : 0, 11, coat);
  step(16, run ? 0 : 0.5, 11, coat);
  ctx.save();
  ctx.translate(0, -p.bob);
  const swish = Math.sin(p.t * 2.2) * 5 - (run ? 12 : 0);
  limb(ctx, [[-44, -60], [-55, -50], [-55 + swish, -34]], 4.5, coat);
  ctx.save();
  ctx.translate(-55 + swish, -30);
  chunk(ctx, m, 'donkeyTail', -10, -14, 20, 28, (g) => part(g, (c) => oval(c, 0, 0, 6, 10), dark, '#322927'));
  ctx.restore();
  chunk(ctx, m, 'donkey', -56, -84, 96, 60, (g) => part(g, (c) => oval(c, -9, -55, 40, 22), coat, shade,
    (c) => fillPath(c, (k) => oval(k, -6, -38, 28, 11), pale)));
  // neck and head
  ctx.save();
  ctx.translate(24, -66);
  ctx.rotate(p.down * 0.95 + (run ? 0.12 : 0));
  const flick = Math.sin(p.t * 1.7) > 0.9 ? 0.15 : 0;
  chunk(ctx, m, 'neck' + flick + !!m.tame + p.blink, -28, -86, 92, 108,
    (g) => donkeyNeck(g, flick, m.tame, p.blink));
  ctx.restore();
  // a red blanket to sit on
  if (m.tame) {
    chunk(ctx, m, 'blanket', -36, -88, 52, 42, (g) => part(g, (c) => { c.moveTo(-28, -76); c.quadraticCurveTo(-10, -80, 8, -75); c.lineTo(6, -54); c.lineTo(-26, -54); c.closePath(); }, '#d8545c', '#b23a44'));
  }
  ctx.restore();
  hearts(ctx, m, 120);
  ctx.restore();
}

function donkeyNeck(ctx, flick, tame, blink) {
  const coat = '#a69a92';
  const shade = '#877b74';
  const pale = '#e9e0d6';
  const dark = '#453a36';
  limb(ctx, [[-2, 4], [18, -24]], 19, coat);
  limb(ctx, [[-10, -4], [8, -32]], 6, dark);   // mane
  for (const [x, rot, color] of [[12, -0.45, shade], [23, 0.2 + flick, coat]]) {
    part(ctx, (c) => oval(c, x, -55, 6.5, 18, rot), color, shade, (c) => fillPath(c, (k) => oval(k, x, -55, 2.8, 12, rot), '#e8b7ae'));
  }
  part(ctx, (c) => oval(c, 25, -28, 20, 16, 0.35), coat, shade);
  part(ctx, (c) => oval(c, 38, -20, 13, 11, 0.3), pale, '#cfc3b6');
  fillPath(ctx, (c) => oval(c, 43, -22, 2.4, 3), dark);
  eye(ctx, 26, -33, 5.5, blink, '#ffffff');
  if (tame) paintCollar(ctx, 14, -16, 11, 14, -0.9);
}

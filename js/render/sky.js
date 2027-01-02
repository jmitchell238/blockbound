/**
 * The sky: gradient, sun, moon, stars, clouds, parallax scenery and weather.
 *
 * Scenery is filled as paths every frame (crisp at any resolution, and colours
 * can follow the clock smoothly); only the sprites with soft detail are cached.
 */
import { SX, SY } from './scale.js';
import { W, H, TILE, WORLD_H } from '../core/constants.js';
import { WORLD_W, ROW_DROP, SURFACE_Y } from '../core/worldSize.js';
import { BLOCK, BLOCK_META } from '../content/blocks.js';
import { getTile, wrapX } from '../world/index.js';
import { seededRng, makeCanvas, mod } from './tiles.js';

function rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function css(c, a) {
  return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')';
}

// ─── Sun, moon, stars ───────────────────────────────────────────────────────

/** Screen height the celestial arc peaks at, and the line it rises from. */
const SKY_HORIZON_Y = 0.68;
const SKY_ARC_H = 0.55;

/**
 * Where a body sits on screen, given how high it is (-1 below … 1 overhead)
 * and how far through its own arc it is (0 rising … 1 setting).
 *
 * Altitude drives the vertical directly, so a body is high exactly when it is
 * bright. The old version derived y from the raw clock angle, which ran the sun
 * backwards: highest at midnight, lowest at noon.
 */
export function celestialPos(alt, sweep) {
  return {
    x: W / 2 - Math.cos(sweep * Math.PI) * (W * 0.38),
    y: H * SKY_HORIZON_Y - alt * (H * SKY_ARC_H),
  };
}

/**
 * Fade a body out as it meets the horizon, so nothing pops in or out mid-sky.
 * Below the horizon it is simply not drawn.
 */
export function celestialAlpha(alt) {
  if (alt <= 0) return 0;
  return Math.min(1, alt / 0.18);
}

const sprites = new Map();
function sprite(key, size, paint) {
  let c = sprites.get(key);
  if (!c) {
    c = makeCanvas(size, size);
    paint(c.getContext('2d'), size);
    sprites.set(key, c);
  }
  return c;
}

function glow(c, s, inner, stops) {
  const g = c.createRadialGradient(s / 2, s / 2, inner, s / 2, s / 2, s / 2);
  for (const [at, col] of stops) g.addColorStop(at, col);
  c.fillStyle = g;
  c.fillRect(0, 0, s, s);
}

function disc(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function sunSprite(warm) {
  return sprite('sun' + warm, 320, (c, s) => {
    glow(c, s, 10, warm
      ? [[0, 'rgba(255,196,120,0.85)'], [0.3, 'rgba(255,140,70,0.35)'], [1, 'rgba(255,120,60,0)']]
      : [[0, 'rgba(255,246,190,0.85)'], [0.3, 'rgba(255,230,140,0.28)'], [1, 'rgba(255,220,120,0)']]);
    disc(c, s / 2, s / 2, 46, warm ? '#ffb457' : '#ffe36b');
    disc(c, s / 2 - 5, s / 2 - 6, 36, warm ? '#ffcb76' : '#fff0a0');
    disc(c, s / 2 - 12, s / 2 - 14, 18, warm ? '#ffe2a8' : '#fffbd6');
  });
}

function moonSprite() {
  return sprite('moon', 256, (c, s) => {
    glow(c, s, 30, [[0, 'rgba(200,214,255,0.45)'], [0.4, 'rgba(170,190,250,0.14)'], [1, 'rgba(150,170,240,0)']]);
    const m = s / 2;
    disc(c, m, m, 44, '#cdd5ee');
    disc(c, m - 4, m - 4, 39, '#eef1fc');
    for (const [dx, dy, r] of [[14, -12, 10], [-18, 8, 8], [6, 18, 12], [-10, -20, 6], [24, 10, 5], [-2, -2, 4]]) {
      disc(c, m + dx, m + dy, r, '#b9c2e0');
      disc(c, m + dx + 1.5, m + dy + 1.5, r * 0.72, '#d3daf1');
    }
  });
}

export function drawCelestial(ctx, sky, timeOfDay) {
  // The same phase that produces sky.day, so light and position never disagree:
  // +1 overhead at noon, -1 at midnight.
  const sunAlt = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2);
  const sunSweep = ((timeOfDay - 0.25) % 1 + 1) % 1 * 2; // 0 at dawn … 1 at dusk
  const sunA = celestialAlpha(sunAlt);

  // Stars follow darkness, not the moon — they should linger through a bright
  // full-moon night and fade at dawn regardless of where the moon happens to be.
  if (sky.day < 0.6) drawStars(ctx, (0.6 - sky.day) / 0.6 * (1 - (sky.rain || 0)));

  ctx.save();
  if (sunA > 0) {
    const { x, y } = celestialPos(sunAlt, sunSweep);
    ctx.globalAlpha = sunA;
    ctx.drawImage(sunSprite(sky.warm > 0.25 ? 1 : 0), x - 60, y - 60, 120, 120);
  }
  // The moon is opposite the sun, so exactly one of them is ever up.
  const moonAlt = -sunAlt;
  const moonSweep = ((timeOfDay + 0.25) % 1 + 1) % 1 * 2;
  const moonA = celestialAlpha(moonAlt);
  if (moonA > 0) {
    const { x, y } = celestialPos(moonAlt, moonSweep);
    ctx.globalAlpha = moonA;
    ctx.drawImage(moonSprite(), x - 40, y - 40, 80, 80);
  }
  ctx.restore();
}

let _stars = null;
function drawStars(ctx, strength) {
  if (strength <= 0.02) return;
  if (!_stars) {
    const rng = seededRng(99);
    _stars = [];
    for (let i = 0; i < 90; i++) {
      _stars.push({ x: rng(), y: rng() * rng() * 0.3 + rng() * 0.32, r: 0.5 + rng() * rng() * 1.3, ph: rng() * 7, sp: 0.8 + rng() * 2.2 });
    }
  }
  const t = performance.now() * 0.001;
  ctx.save();
  ctx.fillStyle = '#fdfcff';
  for (const s of _stars) {
    const tw = 0.6 + 0.4 * Math.sin(t * s.sp + s.ph);
    ctx.globalAlpha = Math.min(1, strength * tw);
    const x = s.x * W;
    const y = s.y * H;
    ctx.beginPath();
    if (s.r > 1.35) {
      const r = s.r * 2.4 * (0.8 + 0.2 * tw);
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
    } else {
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
}

// ─── Clouds ─────────────────────────────────────────────────────────────────

function cloudSprite(variant, gray) {
  const key = 'cloud' + variant + gray;
  let c = sprites.get(key);
  if (c) return c;
  c = makeCanvas(480, 210);
  const x = c.getContext('2d');
  const rng = seededRng(211 + variant * 37);
  const puffs = [];
  const n = 6 + variant;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const r = 26 + Math.sin(k * Math.PI) * (48 + rng() * 22);
    puffs.push([70 + k * 340 + (rng() - 0.5) * 20, 166 - r * 0.72, r]);
  }
  x.fillStyle = gray ? '#8d96a6' : '#ffffff';
  x.beginPath();
  for (const [px, py, r] of puffs) {
    x.moveTo(px + r, py);
    x.arc(px, py, r, 0, Math.PI * 2);
  }
  x.moveTo(440, 148);
  x.ellipse(240, 148, 200, 36, 0, 0, Math.PI * 2);
  x.fill();
  // Shaded belly, applied only where cloud already is.
  x.globalCompositeOperation = 'source-atop';
  const g = x.createLinearGradient(0, 70, 0, 186);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, gray ? 'rgba(60,68,86,0.8)' : 'rgba(176,204,240,0.85)');
  x.fillStyle = g;
  x.fillRect(0, 0, 480, 210);
  x.fillStyle = gray ? 'rgba(190,198,212,0.35)' : 'rgba(255,255,255,0.9)';
  for (const [px, py, r] of puffs) disc(x, px - r * 0.16, py - r * 0.18, r * 0.66, x.fillStyle);
  sprites.set(key, c);
  return c;
}

export function drawClouds(ctx, camX, sky, timeOfDay, weather) {
  if (sky.day < 0.12) return;
  const rain = Math.max(0, weather || sky.rain || 0);
  const t = performance.now() * 0.001;
  ctx.save();
  const base = (0.4 + sky.day * 0.55) * Math.min(1, (sky.day - 0.12) * 5);
  const n = rain > 0.2 ? 9 : 6;
  const span = W + 320;
  for (let i = 0; i < n; i++) {
    const par = 0.04 + (i % 3) * 0.03;
    const x = mod(i * 217 + 40 - camX * TILE * par + t * (2.5 + (i % 3) * 1.6), span) - 200;
    const y = 8 + ((i * 47) % 130);
    const sc = 0.22 + (i % 3) * 0.08 + rain * 0.14;
    ctx.globalAlpha = Math.min(1, base * (i % 3 === 0 ? 0.75 : 1) * (1 + rain * 0.6));
    ctx.drawImage(cloudSprite(i % 3, rain > 0.25 ? 1 : 0), x, y, 480 * sc, 210 * sc);
  }
  ctx.restore();
}

// ─── Parallax scenery ───────────────────────────────────────────────────────

/** How much of the view around camX belongs to each biome (sums to 1). */
export function biomeWeights(world, camX) {
  const out = BIOME_LAYERS.map(() => 0);
  const b = world && world.biome;
  if (!b || !b.length) {
    out[0] = 1;
    return out;
  }
  const n = b.length;
  let total = 0;
  const x0 = Math.floor(camX);
  const frac = camX - x0;
  // Triangular window that slides continuously, so scenery cross-fades.
  for (let d = -24; d <= 24; d++) {
    const w = Math.max(0, 1 - Math.abs(d - frac) / 24);
    out[b[mod(x0 + d, n)] || 0] += w;
    total += w;
  }
  // Sharpened so a sliver of neighbouring biome does not ghost the skyline.
  let sum = 0;
  for (let i = 0; i < out.length; i++) {
    const k = out[i] / (total || 1);
    out[i] = k * k * k;
    sum += out[i];
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum || 1;
  return out;
}

/**
 * Wave that closes exactly at the world seam, so the hills never jump when the
 * player walks all the way round.
 */
function hillNoise(u, period, seed) {
  const f = (k) => Math.round((period * k) / (Math.PI * 2)) * (Math.PI * 2) / period;
  return Math.sin(u * f(0.011) + seed) * 0.55
    + Math.sin(u * f(0.027) + seed * 2.3) * 0.3
    + Math.sin(u * f(0.061) + seed * 4.1) * 0.15;
}

const BIOME_LAYERS = [
  // forest
  [{ c: '#6f93b8', k: 'peak' }, { c: '#5f9a6e', k: 'hill' }, { c: '#3f7a4a', k: 'trees' }],
  // desert
  [{ c: '#c4715a', k: 'mesa' }, { c: '#e0b274', k: 'dune' }, { c: '#cf9a55', k: 'cactus' }],
  // snow
  [{ c: '#8ea6cc', k: 'alp' }, { c: '#cfe0f2', k: 'hill' }, { c: '#5d8591', k: 'pines' }],
  // plains
  [{ c: '#86a6c4', k: 'peak' }, { c: '#93bf6a', k: 'hill' }, { c: '#6aa34c', k: 'bush' }],
  // meadow
  [{ c: '#94add6', k: 'alp' }, { c: '#a6d27a', k: 'hill' }, { c: '#7cbc54', k: 'bush' }],
  // autumn
  [{ c: '#8a8fb4', k: 'peak' }, { c: '#c99a4e', k: 'hill' }, { c: '#b4622e', k: 'trees' }],
  // bamboo forest: steep mountains one behind another, with mist between
  [{ c: '#7f9cb4', k: 'karst' }, { c: '#5f968a', k: 'karst' }, { c: '#47885a', k: 'bamboo' }],
];

/** Horizon height (fraction of H), relief and parallax per depth. */
const DEPTH = [
  { y: 0.43, amp: 66, par: 0.06, haze: 0.46 },
  { y: 0.52, amp: 30, par: 0.14, haze: 0.26 },
  { y: 0.60, amp: 18, par: 0.26, haze: 0.1 },
];

function ridge(kind, u, period, amp) {
  if (kind === 'peak' || kind === 'alp') {
    const cell = period / Math.max(1, Math.round(period / (kind === 'alp' ? 190 : 250)));
    const i = Math.floor(u / cell);
    const tri = 1 - Math.abs((u / cell - i) * 2 - 1);
    const h = 0.55 + 0.45 * Math.abs(Math.sin(i * 12.9 + 1.7));
    const soft = kind === 'alp' ? tri : tri * tri * (3 - 2 * tri);
    return -soft * h * amp * (kind === 'alp' ? 1.5 : 1.05) - hillNoise(u * 3, period * 3, 2) * amp * 0.1;
  }
  if (kind === 'karst') {
    const cell = period / Math.max(1, Math.round(period / 130));
    const i = Math.floor(u / cell);
    const tri = 1 - Math.abs((u / cell - i) * 2 - 1);
    const h = 0.35 + 0.65 * Math.abs(Math.sin(i * 7.3 + amp));
    // Round shoulders and a narrow crown.
    return -Math.pow(Math.sin(tri * Math.PI / 2), 2.2) * h * amp * 2.1 - hillNoise(u * 4, period * 4, 6) * amp * 0.12;
  }
  if (kind === 'mesa') {
    // Steep steps with flat, slightly weathered tops.
    const n = hillNoise(u, period, 4);
    const step = (a) => Math.max(0, Math.min(1, (n - a) / 0.09));
    return -(step(-0.1) * 0.75 + step(0.22) * 0.45) * amp - hillNoise(u * 5, period * 5, 3) * amp * 0.05;
  }
  if (kind === 'dune') return -(1 - Math.abs(hillNoise(u, period, 7))) * amp * 1.1;
  return hillNoise(u, period, kind === 'hill' ? 1.3 : 5.1) * amp;
}

function paintScenery(ctx, layer, depth, off, period, baseY, width, bottom, color, dark) {
  const d = DEPTH[depth];
  const kind = layer.k;
  const step = 7;
  const top = (x) => baseY + ridge(kind, mod(off + x, period), period, d.amp);

  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.moveTo(-10, bottom);
  for (let x = -10; x <= width + 10; x += step) ctx.lineTo(x, top(x));
  ctx.lineTo(width + 10, bottom);
  ctx.closePath();
  ctx.fill();

  if (kind === 'alp') {
    // Snow caps follow each summit.
    const cell = period / Math.max(1, Math.round(period / 190));
    ctx.fillStyle = css(mix(color, rgb('#f4f9ff'), 0.85 - dark * 0.55));
    for (let i = Math.floor((off - cell) / cell); i * cell < off + width + cell; i++) {
      const px = (i + 0.5) * cell - off;
      const py = top(px);
      ctx.beginPath();
      ctx.moveTo(px, py - 1);
      for (const [dx, extra] of [[26, 0], [14, -6], [3, 4], [-9, -5], [-26, 0]]) {
        ctx.lineTo(px + dx, top(px + dx) + (extra ? 24 + extra : 0.5));
      }
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (kind === 'karst') mist(ctx, baseY, d.amp, width, 1 - dark * 0.7);

  // Objects standing on the ridge, on a fixed world grid so they never swim.
  const gap = { trees: 34, pines: 30, cactus: 190, bush: 74, bamboo: 46 }[kind];
  if (!gap) return;
  const count = Math.max(1, Math.round(period / gap));
  const cell = period / count;
  ctx.beginPath();
  for (let i = Math.floor((off - 60) / cell); i * cell < off + width + 60; i++) {
    const k = mod(i, count);
    const r1 = Math.abs(Math.sin(k * 91.7 + 2.1));
    const r2 = Math.abs(Math.sin(k * 47.3 + 5.9));
    const x = (i + 0.2 + r2 * 0.6) * cell - off;
    const y = top(x) + 4;
    if (kind === 'trees' && r2 > 0.35) {
      const r = 10 + r1 * 10;
      for (const [dx, dy, s] of [[0, -r * 1.5, 1], [-r * 0.7, -r * 0.75, 0.8], [r * 0.7, -r * 0.8, 0.8], [0, -r * 0.6, 0.9]]) {
        ctx.moveTo(x + dx + r * s, y + dy);
        ctx.arc(x + dx, y + dy, r * s, 0, Math.PI * 2);
      }
    } else if (kind === 'trees' || kind === 'pines') {
      const h = 26 + r1 * 24;
      const w = h * 0.28;
      for (let t = 0; t < 3; t++) {
        const yy = y - h * 0.28 * t;
        const ww = w * (1 - t * 0.22);
        ctx.moveTo(x - ww, yy);
        ctx.quadraticCurveTo(x, yy + 4, x + ww, yy);
        ctx.lineTo(x, yy - h * 0.5);
        ctx.closePath();
      }
    } else if (kind === 'cactus' && r1 > 0.3) {
      const h = 24 + r1 * 18;
      const bar = (bx, by, bw, bh) => {
        const rr = bw / 2;
        ctx.moveTo(bx, by + bh);
        ctx.lineTo(bx, by + rr);
        ctx.arc(bx + rr, by + rr, rr, Math.PI, 0);
        ctx.lineTo(bx + bw, by + bh);
        ctx.closePath();
      };
      bar(x - 4, y - h, 8, h);
      bar(x - 13, y - h * 0.8, 6, h * 0.36);
      bar(x - 12, y - h * 0.5, 9, 6);
      if (r2 > 0.4) {
        bar(x + 7, y - h * 0.68, 6, h * 0.34);
        bar(x + 3, y - h * 0.4, 9, 6);
      }
    } else if (kind === 'bamboo' && r1 > 0.2) {
      // A clump of thin canes, each with a few long leaves at the top.
      for (let n = 0; n < 4; n++) {
        const bx = x + n * 7 - 12 + r2 * 4;
        const h = 30 + Math.abs(Math.sin(k * 13.1 + n * 2.7)) * 38;
        ctx.rect(bx, y - h, 2.5, h);
        for (const [dx, dy] of [[-11, 7], [12, 5], [-9, -3], [8, -5]]) {
          ctx.moveTo(bx + 1, y - h);
          ctx.quadraticCurveTo(bx + dx * 0.6, y - h + dy - 4, bx + dx, y - h + dy);
          ctx.quadraticCurveTo(bx + dx * 0.4, y - h + dy + 1, bx + 1, y - h + 3);
        }
      }
    } else if (kind === 'bush' && r1 > 0.25) {
      const tree = r2 > 0.82;
      const r = tree ? 15 : 6 + r1 * 6;
      const lift = tree ? 22 : 0;
      if (tree) ctx.rect(x - 2, y - lift, 4, lift);
      for (const [dx, s] of [[-r * 0.8, 0.7], [0, 1], [r * 0.85, 0.75]]) {
        ctx.moveTo(x + dx + r * s, y - lift - r * 0.3);
        ctx.arc(x + dx, y - lift - r * 0.3, r * s, 0, Math.PI * 2);
      }
    }
  }
  ctx.fillStyle = css(kind === 'cactus' ? mix(color, rgb('#4f8a55'), 0.7 - dark * 0.4) : color);
  ctx.fill();
}

/** A pale band lying in the hollows; clear again before the strip ends. */
function mist(ctx, baseY, amp, width, light) {
  const g = ctx.createLinearGradient(0, baseY - amp * 0.7, 0, baseY + 26);
  g.addColorStop(0, 'rgba(232,242,246,0)');
  g.addColorStop(0.65, `rgba(232,242,246,${0.42 * light})`);
  g.addColorStop(1, 'rgba(232,242,246,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-10, baseY - amp * 0.7, width + 20, amp * 0.7 + 26);
}

/** Petals drifting down past a Bamboo Forest: a few, worked out from the clock. */
function drawPetals(ctx, camX, strength, dark) {
  const t = performance.now() * 0.001;
  ctx.save();
  ctx.globalAlpha = strength * (0.85 - dark * 0.5);
  ctx.fillStyle = '#ffc6da';
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const x = mod(i * 163 + Math.sin(t * 0.9 + i) * 26 - t * (9 + (i % 4) * 4) - camX * TILE * 0.3, W + 40) - 20;
    const y = mod(i * 97 + t * (17 + (i % 5) * 5), H * 0.8);
    const turn = t * 1.4 + i;
    ctx.moveTo(x + Math.cos(turn) * 3.4, y + Math.sin(turn) * 3.4);
    ctx.ellipse(x, y, 3.4, 1.9, turn, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/** Spare width painted each side of a strip before it needs repainting. */
const STRIP_PAD = 96;
const strips = new Map();
/** A biome left behind this long gives its canvases back. */
const STRIP_IDLE_MS = 8000;

/**
 * How far each kind of skyline reaches above and below its horizon, in relief
 * heights plus the trees standing on it. Strips are no taller than that: empty
 * rows cost as much canvas memory as painted ones.
 */
const REACH = {
  peak: [1.2, 0.2, 0], alp: [1.65, 0.2, 0], mesa: [1.3, 0.2, 0], dune: [1.15, 0.2, 0],
  hill: [1.05, 1.05, 0], trees: [1.05, 1.05, 56], pines: [1.05, 1.05, 56],
  cactus: [1.05, 1.05, 46], bush: [1.05, 1.05, 46],
  karst: [2.3, 0.3, 0], bamboo: [1.05, 1.05, 74],
};

/**
 * Device rows [from, to) of a strip `full` rows deep that hold anything but
 * sky above or the flat colour below: the ridge, what stands on it, and the
 * snow caps and bushes that reach down from it. Empty rows cost as much canvas
 * memory as painted ones.
 */
export function stripBand(kind, off, period, amp, width, standing, above, full) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let x = -70; x <= width + 70; x++) {
    const r = ridge(kind, mod(off + x, period), period, amp);
    if (r < lo) lo = r;
    if (r > hi) hi = r;
  }
  const from = Math.max(0, Math.floor((above + lo - standing - 6) * SY));
  const to = Math.min(full, Math.ceil((above + hi + 34) * SY));
  return [from, Math.max(from + 1, to)];
}

/**
 * Scenery is painted to a strip and slid along. Filling these huge outlines
 * live every frame cost a quarter of the frame rate on a laptop GPU.
 */
function drawScenery(ctx, bi, depth, camX, baseY, color, dark) {
  const layer = BIOME_LAYERS[bi][depth];
  const d = DEPTH[depth];
  const period = WORLD_W * TILE * d.par;
  const off = mod(camX * TILE * d.par, period);
  const [up, down, standing] = REACH[layer.k];
  const above = Math.ceil(d.amp * up) + standing + 4;
  const below = Math.ceil(d.amp * down) + 8;
  // Colour drifts all day; repainting on each tiny step would undo the saving.
  const tint = color.map(v => Math.round(v / 3) * 3);
  const key = [W, SX, SY, period, tint.join(), Math.round(dark * 16)].join('|');
  const slot = bi * 3 + depth;
  let st = strips.get(slot);
  if (!st) {
    const cv = document.createElement('canvas');
    st = { cv, c: cv.getContext('2d'), key: '', off: 0, used: 0, from: 0 };
    strips.set(slot, st);
  }
  st.used = performance.now();
  if (st.key !== key || Math.abs(off - st.off) > STRIP_PAD) {
    const w = W + STRIP_PAD * 2;
    st.cv.width = Math.ceil(w * SX);
    const start = mod(off - STRIP_PAD, period);
    const [from, to] = stripBand(layer.k, start, period, d.amp, w, standing, above, Math.round((above + below) * SY));
    st.from = from;
    st.cv.height = to - from;
    st.c.setTransform(SX, 0, 0, SY, 0, -from);
    paintScenery(st.c, layer, depth, start, period, above, w, above + below + 10, tint, dark);
    st.key = key;
    st.off = off;
  }
  // Whole device pixels, so the strip and the ground below it meet exactly.
  const y = (Math.round((baseY - above) * SY) + st.from) / SY;
  const h = st.cv.height / SY;
  ctx.drawImage(st.cv, st.off - off - STRIP_PAD, y, st.cv.width / SX, h);
  if (y + h < H) {
    ctx.fillStyle = css(tint);
    ctx.fillRect(0, y + h, W, H - y - h);
  }
}

/**
 * Parallax mountains, hills and tree line.
 * @param {{world?:object, sky?:object, lift?:number}} [opts]
 */
/** Rows above ordinary ground, over any hill, before the scenery starts to fall away. */
const SINK_FROM = 32;
/** And the rows of climbing after that over which it falls all the way. */
const SINK_OVER = 130;

/**
 * How far up a tall world's mountain the view is, 0 to 1. Up there the hills
 * behind sink down and fade, or they would seem as close as ever. 0 in a 128
 * world.
 */
export function scenerySink(camY) {
  if (!ROW_DROP) return 0;
  return Math.max(0, Math.min(1, (SURFACE_Y - SINK_FROM - camY) / SINK_OVER));
}

export function drawParallax(ctx, camX, day, opts) {
  opts = opts || {};
  const sky = opts.sky;
  const weights = biomeWeights(opts.world, camX);
  const haze = rgb(sky ? sky.bot : '#a8d0f5');
  const night = rgb('#0e1630');
  const dark = Math.max(0, Math.min(1, 1 - day));
  const lift = opts.lift || 0;
  const sink = opts.sink || 0;
  ctx.save();
  for (let depth = 0; depth < 3; depth++) {
    const d = DEPTH[depth];
    // The nearest layer falls farthest.
    const baseY = H * d.y + lift * (0.3 + depth * 0.35) + sink * H * (0.4 + depth * 0.22);
    // Strongest biome first at full strength, others faded in over it.
    const order = [...weights.keys()].filter(i => weights[i] > 0.015).sort((a, b) => weights[b] - weights[a]);
    let acc = 0;
    for (const bi of order) {
      acc += weights[bi];
      const layer = BIOME_LAYERS[bi][depth];
      let col = mix(rgb(layer.c), night, dark * (0.66 + depth * 0.08));
      col = mix(col, haze, d.haze + (1 - d.haze) * sink * 0.55);
      if (sky && sky.warm > 0) col = mix(col, rgb('#e8806a'), sky.warm * 0.22);
      ctx.globalAlpha = weights[bi] / acc;
      drawScenery(ctx, bi, depth, camX, baseY, col, dark);
    }
  }
  ctx.restore();
  if (weights[6] > 0.05) drawPetals(ctx, camX, weights[6], dark);
  const old = performance.now() - STRIP_IDLE_MS;
  for (const [slot, st] of strips) {
    if (st.used >= old) continue;
    st.cv.width = 0; // releases the memory now, not at the next collection
    strips.delete(slot);
  }
}

// ─── Rain and snow ──────────────────────────────────────────────────────────

/**
 * @param {{precip?:'rain'|'snow'|'none', world?:object, ts?:number}} [opts]
 */
/**
 * Row where rain stops in each column on screen: the first solid thing down
 * from the sky, or the first water, so it never falls through a roof or under
 * the surface.
 */
export function rainStops(world, cam, ts, x0, cols) {
  const out = new Int16Array(cols);
  const bottom = Math.min(WORLD_H, Math.ceil(cam.y + H / (2 * ts)) + 1);
  for (let i = 0; i < cols; i++) {
    let y = 0;
    // Straight down through the open sky, which is most of the way.
    for (let p = wrapX(x0 + i); y < bottom && world.tiles[p] === BLOCK.AIR; p += WORLD_W) y++;
    while (y < bottom) {
      const id = getTile(world, x0 + i, y);
      const m = BLOCK_META[id];
      if (id === BLOCK.WATER || (m && m.solid && !m.thin)) break;
      // What stands half in water has the surface beside it.
      if (id !== BLOCK.AIR && (getTile(world, x0 + i - 1, y) === BLOCK.WATER || getTile(world, x0 + i + 1, y) === BLOCK.WATER)) break;
      y++;
    }
    out[i] = y;
  }
  return out;
}

export function drawRain(ctx, intensity, cam, timeOfDay, opts) {
  opts = opts || {};
  const kind = opts.precip || 'rain';
  if (kind === 'none') return;
  const ts = opts.ts || TILE;
  const t = performance.now() * 0.001;
  const shift = cam.x * ts;
  const world = opts.world;
  const colX = Math.floor(cam.x - W / (2 * ts)) - 1;
  const stops = world && world.tiles ? rainStops(world, cam, ts, colX, Math.ceil(W / ts) + 3) : null;
  const covered = (x, y) => {
    if (!stops) return false;
    const i = Math.floor((x - W / 2) / ts + cam.x) - colX;
    return i >= 0 && i < stops.length && (y - H / 2) / ts + cam.y >= stops[i];
  };
  const vshift = cam.y * ts;
  ctx.save();
  ctx.lineCap = 'round';
  if (kind === 'snow') {
    const n = Math.floor(50 + intensity * 100);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < n; i++) {
      const depth = 0.5 + (i % 5) * 0.14;
      const x = mod(i * 97.3 - shift * depth + Math.sin(t * (0.6 + (i % 7) * 0.1) + i) * 18, W + 20) - 10;
      const y = mod(i * 53.7 + t * (26 + (i % 6) * 7) * depth - vshift * depth, H + 20) - 10;
      if (covered(x, y)) continue;
      ctx.beginPath();
      ctx.arc(x, y, 1 + depth * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const n = Math.floor(40 + intensity * 80);
  const len = 13 + intensity * 8;
  // Two passes: a faint far sheet and brighter near streaks.
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? `rgba(206,230,255,${0.3 + intensity * 0.3})` : `rgba(170,200,245,${0.18 + intensity * 0.2})`;
    ctx.lineWidth = pass ? 1.4 : 0.8;
    ctx.beginPath();
    for (let i = pass; i < n; i += 2) {
      const x = mod(i * 97 + t * 90 - shift, W + 20) - 10;
      const y = mod(i * 53 + t * (pass ? 520 : 380) - vshift, H + 30) - 20;
      const drop = len * (pass ? 1 : 0.7);
      if (covered(x, y + drop)) continue;
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.18, y + drop);
    }
    ctx.stroke();
  }
  if (stops) {
    // Little crowns where drops land.
    ctx.strokeStyle = `rgba(215,236,255,${0.35 + intensity * 0.3})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const cycle = t * 2.2 + i * 0.37;
      const k = Math.floor(cycle);
      const f = cycle - k;
      const r = Math.abs(Math.sin(k * 12.9 + i * 78.2));
      const r2 = Math.abs(Math.sin(k * 39.3 + i * 11.7));
      const col = Math.floor(r * (stops.length - 1));
      const tx = colX + col;
      const sy = stops[col];
      if (sy >= WORLD_H) continue;
      const x = (tx + r2 - cam.x) * ts + W / 2;
      const y = (sy - cam.y) * ts + H / 2;
      if (y < -10 || y > H + 10) continue;
      ctx.globalAlpha = 1 - f;
      ctx.beginPath();
      ctx.moveTo(x - 2 - f * 5, y - 1 - f * 3);
      ctx.quadraticCurveTo(x - 1, y - 1, x - 1, y);
      ctx.moveTo(x + 2 + f * 5, y - 1 - f * 3);
      ctx.quadraticCurveTo(x + 1, y - 1, x + 1, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Night vignette, painted once and stretched. */
export function drawVignette(ctx, strength) {
  const c = sprite('vignette', 256, (x, s) => {
    glow(x, s, s * 0.14, [[0, 'rgba(2,2,12,0)'], [0.45, 'rgba(2,2,12,0)'], [1, 'rgba(2,2,12,1)']]);
  });
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, strength));
  const r = Math.max(H * 0.95, W * 0.62);
  ctx.drawImage(c, W / 2 - r, H / 2 - r, r * 2, r * 2);
  ctx.restore();
}


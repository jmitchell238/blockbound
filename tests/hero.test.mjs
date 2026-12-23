/**
 * Behavioural tests for the hero's skeleton and animator.
 */
import {
  BONES, CLIPS, LOOPING, armCoversEyes, samplePose, blendPose, selectClip, solve, strideLength,
} from '../js/render/hero/pose.js';
import { animate, resetHero, heroHeightTiles } from '../js/render/hero/animator.js';
import { makePlayer, updatePlayer } from '../js/player/index.js';
import { BLOCK } from '../js/content/blocks.js';
import { WORLD_H } from '../js/core/constants.js';
import { WORLD_W } from '../js/core/worldSize.js';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

console.log('Hero tests\n');

const WALK = 155 / 28;
const CLIMB = (155 * 0.7) / 28;
const base = (over = {}) => ({
  x: 100, y: 40, vx: 0, vy: 0, h: 1.55, facing: 1, onGround: true, invuln: 0,
  attackT: 0, inBoat: false, swimming: 0, flying: false, crouching: false, mining: null,
  climbing: false,
  ...over,
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const joints = (J) => [J.hip, J.chest, J.neck, J.head,
  J.near.shoulder, J.near.elbow, J.near.hand, J.far.shoulder, J.far.elbow, J.far.hand,
  J.nearLeg.knee, J.nearLeg.ankle, J.farLeg.knee, J.farLeg.ankle];
const finite = (J) => joints(J).every((q) => Number.isFinite(q.x) && Number.isFinite(q.y));
const maxStep = (a, b) => Math.max(...joints(a).map((q, i) => dist(q, joints(b)[i])));
const sample = (clip, phase, params) => solve(samplePose(clip, phase, params));

// --- loops, NaN, limb length ---
const AIMS = [-Math.PI / 2, -1, -0.4, 0, 0.4, 1, Math.PI / 2];
let nan = [], stretched = [], open = [];
for (const clip of CLIPS) {
  for (const aim of clip === 'mine' ? AIMS : [0]) {
    const params = { aim, vx: 5, vy: 0 };
    for (let i = 0; i <= 60; i++) {
      const J = sample(clip, i / 60, params);
      if (!finite(J)) nan.push(`${clip}@${i}`);
      for (const arm of [J.near, J.far]) {
        if (Math.abs(dist(arm.shoulder, arm.elbow) - BONES.upperArm) > 1e-6
          || Math.abs(dist(arm.elbow, arm.hand) - BONES.foreArm) > 1e-6) stretched.push(`${clip} arm ${i}`);
      }
      for (const leg of [J.nearLeg, J.farLeg]) {
        if (Math.abs(dist(leg.hip, leg.knee) - BONES.thigh) > 1e-6
          || Math.abs(dist(leg.knee, leg.ankle) - BONES.shin) > 1e-3) stretched.push(`${clip} leg ${i}`);
      }
    }
    if (LOOPING.includes(clip)) {
      const gap = maxStep(sample(clip, 0, params), sample(clip, 0.99999, params));
      if (gap > 0.002) open.push(`${clip} aim ${aim}: ${gap.toFixed(4)}`);
    }
  }
}
ok(!nan.length, `no NaN in any clip, phase or aim ${nan.slice(0, 4)}`);
ok(!stretched.length, `arms and legs keep their length ${stretched.slice(0, 4)}`);
ok(!open.length, `looping clips close on themselves ${open.slice(0, 4)}`);

// Knees bend forward, elbows never bend backwards.
let knees = true;
for (const clip of CLIPS) {
  for (let i = 0; i < 24; i++) {
    const J = sample(clip, i / 24, { aim: 0 });
    for (const l of [J.nearLeg, J.farLeg]) {
      const cross = (l.ankle.x - l.hip.x) * (l.knee.y - l.hip.y)
        - (l.ankle.y - l.hip.y) * (l.knee.x - l.hip.x);
      if (cross > 1e-9) knees = false;
    }
  }
  for (let i = 0; i < 24; i++) {
    const P = samplePose(clip, i / 24, { aim: 0 });
    if (P.naB < -0.01 || P.faB < -0.01) knees = false;
  }
}
ok(knees, 'knees point forward and elbows never hyperextend');

// --- planted feet ---
for (const [clip, speed] of [['walk', 0.8], ['walk', 3.2], ['run', 4.7], ['crouchWalk', 1.4]]) {
  const D = strideLength(clip, speed);
  let worst = 0, planted = 0, anchor = null;
  for (let i = 0; i <= 200; i++) {
    const u = i / 400;                  // half a cycle from the near foot's contact
    const P = samplePose(clip, u, { speed });
    if (P.nfY !== 0) { anchor = null; continue; }
    const world = u * D + solve(P).nearLeg.ankle.x;
    if (anchor == null) anchor = world;
    worst = Math.max(worst, Math.abs(world - anchor));
    planted++;
  }
  ok(planted > 40 && worst < 0.004,
    `${clip} at ${speed}: planted foot holds still (drift ${worst.toFixed(4)}, ${planted} samples)`);
}

// The animator has to keep that promise from real player motion.
{
  const p = base({ vx: WALK });
  resetHero(p);
  const H = heroHeightTiles(p);
  let prev = null, worst = 0, seen = 0;
  for (let i = 0; i < 180; i++) {
    p.x += p.vx / 60;
    const J = animate(p, 1 / 60);
    const foot = { x: p.x / H + J.nearLeg.ankle.x, down: J.pose.nfY === 0 };
    if (i > 20 && prev && foot.down && prev.down) {
      worst = Math.max(worst, Math.abs(foot.x - prev.x));
      seen++;
    }
    prev = foot;
  }
  ok(seen > 25 && worst < 0.002, `walking in game, planted foot slip per frame ${worst.toFixed(4)} over ${seen}`);
}

// --- continuity through clip changes ---
{
  const p = base();
  resetHero(p);
  const script = [
    [{}, 40], [{ vx: WALK }, 50], [{ vx: WALK * 1.48 }, 50], [{ vx: -WALK, facing: -1 }, 30], [{}, 30],
    [{ onGround: false, vy: -19 }, 14], [{ onGround: false, vy: 0 }, 8], [{ onGround: false, vy: 20 }, 20],
    [{}, 30], [{ crouching: true }, 30], [{ crouching: true, vx: 2.5 }, 30], [{}, 20],
    [{ onGround: false, vy: -CLIMB, climbing: true }, 30], [{ onGround: false, swimming: 1, vx: 4 }, 40],
    [{ onGround: false, swimming: 1 }, 30], [{ flying: true, onGround: false, vx: 8 }, 40],
    [{ inBoat: true, vx: 4 }, 40], [{}, 30], [{ invuln: 0.55 }, 30], [{}, 30],
  ];
  let prev = null, worst = 0, where = '', bad = false;
  script.forEach(([over, frames], si) => {
    Object.assign(p, base({ x: p.x }), over);
    for (let i = 0; i < frames; i++) {
      p.x += p.vx / 60;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - 1 / 60);
      const J = animate(p, 1 / 60);
      if (!finite(J)) bad = true;
      if (prev && maxStep(prev, J) > worst) { worst = maxStep(prev, J); where = `step ${si} frame ${i} ${J.clip}`; }
      prev = J;
    }
  });
  ok(!bad, 'animator never produces NaN across the whole script');
  ok(worst < 0.14, `no joint jumps between 60 fps frames (worst ${worst.toFixed(3)} at ${where})`);
}

// Actions layered over walking: swing, dig, and stop.
{
  const p = base({ vx: WALK });
  resetHero(p);
  let prev = null, worst = 0, legs = true;
  const twin = base({ vx: WALK });
  for (let i = 0; i < 240; i++) {
    p.x += p.vx / 60; twin.x += twin.vx / 60;
    p.attackT = i >= 150 && i < 164 ? 0.22 - (i - 150) / 60 : 0;
    const aim = i >= 30 && i < 120 ? -1.5 + (i - 30) * 0.033 : null;
    const J = animate(p, 1 / 60, { aim, holding: i > 10 });
    const T = animate(twin, 1 / 60);
    if (i === 80 && (Math.abs(J.pose.nfX - T.pose.nfX) > 1e-9 || J.action !== 'mine')) legs = false;
    if (prev && i > 1) worst = Math.max(worst, maxStep(prev, J));
    prev = J;
  }
  ok(legs, 'he can walk and swing at once: legs keep walking while mining');
  // A chop is meant to be quick, so the hand is allowed to travel further.
  ok(worst < 0.21, `mining and attacking over a walk stay continuous (worst ${worst.toFixed(3)})`);
}

const { armLayer, itemCoversEyes, toolHead } = await import('../js/render/hero/draw.js');
const TOOLS = ['tool', 'weapon'].map((kind) => ({ kind, gripX: 0.264, gripY: 0.736, restAngle: 0.55, size: 48 * 0.36 }));
const FINE = Array.from({ length: 41 }, (_, i) => -Math.PI / 2 + (i * Math.PI) / 40);

// --- the pick goes into the block ---
{
  let good = true, detail = '';
  for (const aim of FINE) {
    const J = sample('mine', 0.7, { aim });
    J.actionW = 1;
    const q = toolHead(J, TOOLS[0], 48);
    const a = Math.atan2(q.y - J.near.shoulder.y, q.x - J.near.shoulder.x);
    const err = Math.abs(Math.atan2(Math.sin(a - aim), Math.cos(a - aim)));
    if (err > 0.6) { good = false; detail += ` aim ${aim.toFixed(2)} off ${err.toFixed(2)}`; }
  }
  ok(good, `the head of the pick lands along the aim${detail.slice(0, 90)}`);
}

// --- nothing blinks out, and nothing covers his face ---
{
  const bad = [];
  const look = (J, label) => {
    J.actionW = 1;
    if (armLayer(J) !== 'front') bad.push(`${label} arm behind`);
    for (const item of TOOLS) if (itemCoversEyes(J, item, 48)) bad.push(`${label} ${item.kind} on eyes`);
    // Front layer and clear of the eyes, and the arm clear too.
    if (armCoversEyes(J)) bad.push(`${label} arm on eyes`);
  };
  for (const aim of FINE) for (let i = 0; i < 60; i++) look(sample('mine', i / 60, { aim }), `mine ${aim.toFixed(2)}@${i}`);
  for (let i = 0; i <= 60; i++) look(sample('attack', i / 60), `attack @${i}`);
  ok(!bad.length, `every swing stays in front and off his eyes (${bad.length}: ${bad.slice(0, 3)})`);

  const J = sample('mine', 0.7, { aim: -Math.PI / 2 });
  J.actionW = 1;
  ok(toolHead(J, TOOLS[0], 48).y < -1.0, `straight up, the pick lands above his hair (${toolHead(J, TOOLS[0], 48).y.toFixed(2)})`);
}

// The same promise through the animator, blends and all.
{
  let changes = 0, covered = 0, frames = 0;
  for (const aim of [-1.57, -1.15, -0.8, 0, 0.8, 1.57, 'attack']) {
    const p = base();
    resetHero(p);
    let layer = null;
    for (let i = 0; i < 90; i++) {
      p.attackT = aim === 'attack' ? Math.max(0, 0.22 - (i % 20) / 60) : 0;
      const J = animate(p, 1 / 60, { aim: aim === 'attack' ? null : aim, holding: true, itemKind: 'tool' });
      if (!J.actionW) continue;
      const now = armLayer(J);
      if (layer && now !== layer) changes++;
      layer = now;
      frames++;
      if (itemCoversEyes(J, TOOLS[0], 48)) covered++;
    }
  }
  ok(frames > 300 && changes === 0, `no layer changes during any swing in game (${changes} in ${frames} frames)`);
  ok(covered === 0, `the pick never crosses his eyes in game (${covered} frames)`);
}

// --- selection ---
const cases = [
  ['idle', {}], ['walk', { vx: WALK }], ['run', { vx: WALK * 1.48 }],
  ['skid', { vx: WALK, facing: -1 }], ['jump', { onGround: false, vy: -19 }],
  ['apex', { onGround: false, vy: 1 }], ['fall', { onGround: false, vy: 18 }],
  ['crouch', { crouching: true }], ['crouchWalk', { crouching: true, vx: 2.5 }],
  ['climb', { onGround: false, vy: -CLIMB, climbing: true }],
  ['swim', { onGround: false, swimming: 1, vx: 4 }], ['tread', { swimming: 2 }],
  ['fly', { flying: true, onGround: false }], ['row', { inBoat: true, vx: 4 }],
  ['hurt', { invuln: 0.5 }], ['walk', { vx: WALK, invuln: 0.5 }],
];
for (const [want, over] of cases) {
  const got = selectClip(base(over));
  ok(got === want, `selects ${want} for ${JSON.stringify(over)} (got ${got})`);
}
{
  const p = base({ onGround: false, vy: 22 });
  resetHero(p);
  animate(p, 1 / 60);
  const before = animate(p, 1 / 60).pose.rootY;
  Object.assign(p, { onGround: true, vy: 0 });
  let low = 0;
  for (let i = 0; i < 8; i++) low = Math.max(low, animate(p, 1 / 60).pose.rootY);
  ok(low > before + 0.04, `landing from a fall squashes him (${before.toFixed(3)} -> ${low.toFixed(3)})`);
}
{
  const p = base({ vx: WALK });
  resetHero(p);
  animate(p, 1 / 60);
  const a = animate(p, 1 / 60).phase;
  p.x += WALK * 5;
  const b = animate(p, 5).phase;
  ok(b - a < 0.3, 'a long pause does not fast-forward the walk');
}

// Climbing has no flag on the player, so check it against the real physics.
{
  const world = { tiles: new Uint8Array(WORLD_W * WORLD_H), meta: {} };
  for (let y = 20; y < 60; y++) world.tiles[y * WORLD_W + 100] = BLOCK.LADDER;
  const p = makePlayer(100, 45);
  const seen = new Set();
  for (const key of ['up', 'down']) {
    for (let i = 0; i < 20; i++) {
      updatePlayer(p, world, { [key]: true, stickX: 0, stickY: 0 }, 0.0167 + (i % 3) * 0.004, 1);
      if (i > 2) seen.add(selectClip(p));
    }
  }
  ok(seen.size === 1 && seen.has('climb'), `real ladder movement reads as climbing (${[...seen]})`);
}

// --- read only ---
{
  const freeze = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
  let threw = null;
  try {
    for (const [, over] of cases) {
      const p = freeze(base({ ...over, mining: { tx: 1, ty: 2, progress: 0.1, need: 1 }, attackT: 0.1 }));
      for (let i = 0; i < 5; i++) animate(p, 1 / 60, { aim: 0.3, holding: true });
    }
  } catch (e) { threw = e.message; }
  ok(!threw, `player is never mutated ${threw || ''}`);
}

// --- the drawer runs in every state without a browser canvas ---
{
  const noop = () => {};
  globalThis.Path2D = class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || noop }); } };
  const calls = { item: 0, depth: 0 };
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'save') return () => { calls.depth++; };
      if (k === 'restore') return () => { calls.depth--; };
      return noop;
    },
  });
  const { drawHero } = await import('../js/render/hero/draw.js');
  let threw = null;
  try {
    for (const [, over] of cases) {
      const p = base(over);
      resetHero(p);
      for (let i = 0; i < 4; i++) {
        drawHero(ctx, p, { x: 10, y: 10, h: 48, dt: 1 / 60, aim: i > 1 ? 0.2 : null,
          item: { draw: () => { calls.item++; }, gripX: 0.2, gripY: 0.8, size: 18, restAngle: 0.5, kind: 'tool' } });
      }
    }
  } catch (e) { threw = e.stack; }
  ok(!threw, `drawHero runs for every state ${threw || ''}`);
  ok(calls.depth === 0, 'canvas save and restore stay balanced');
  ok(calls.item > 0, 'the held item is drawn');
}

// --- the head sprite cache is used, and stays bounded as sizes change ---
{
  const noop = () => {};
  const fake = (scale) => new Proxy({ globalAlpha: 1, images: 0 }, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'getTransform') return () => ({ a: scale.v, b: 0 });
      if (k === 'drawImage') return () => { t.images++; };
      return noop;
    },
  });
  let built = 0;
  const scale = { v: 96 };
  globalThis.OffscreenCanvas = class {
    constructor(w, h) { this.width = w; this.height = h; built++; }
    getContext() { return fake(scale); }
  };
  const { paintHero, headCacheSize } = await import('../js/render/hero/draw.js');
  const ctx = fake(scale);
  paintHero(ctx, sample('idle', 0));
  paintHero(ctx, sample('walk', 0.3));
  ok(built === 3 && ctx.images === 6, `head layers are built once and reused (${built} built, ${ctx.images} blits)`);
  for (let v = 40; v <= 600; v += 16) { scale.v = v; paintHero(ctx, sample('idle', 0)); }
  ok(headCacheSize() <= 48, `sprite cache stays bounded (${headCacheSize()})`);
}

// --- a held thing goes through a whole hand, joined to the sleeve ---
{
  const log = [];
  let style = '';
  const ctx = new Proxy({}, {
    get: (t, k) => (k === 'getTransform' ? () => ({ a: 96, b: 0 }) : k in t ? t[k]
      : k === 'fill' ? () => { log.push(style); } : () => ({ addColorStop() {} })),
    set: (t, k, v) => { if (k === 'fillStyle') style = v; t[k] = v; return true; },
  });
  const { paintHero } = await import('../js/render/hero/draw.js');
  const skin = '#f8c9a1';
  let whole = true;
  for (const clip of ['idle', 'walk', 'run', 'mine', 'attack']) {
    for (const kind of ['tool', 'weapon', 'block', 'item']) {
      log.length = 0;
      const item = { draw: () => log.push('item'), gripX: 0.2, gripY: 0.8, size: 30, kind };
      paintHero(ctx, sample(clip, 0.4), { item, h: 100, cache: false });
      const after = log.slice(log.indexOf('item') + 1);
      // the sleeve, then the hand, and nothing over the hand
      if (!log.includes('item') || after.lastIndexOf(skin) !== after.length - 1 || after.length < 2) { whole = false; console.log('   ', clip, kind, after); }
    }
  }
  ok(whole, 'the sleeve and a whole hand are painted over whatever is held');
}

// --- an axe is held edge down: its picture has the edge above the handle, so it is turned over along the handle ---
{
  const { heldItem } = await import('../js/render/index.js');
  const turned = (id) => {
    let m = null;
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'transform' ? (...a) => { m ||= a; } : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
    const item = heldItem({ hotbar: [{ id, count: 1 }], selected: 0 }, 100);
    try { item.draw(ctx, 1); } catch { /* only the turn matters here */ }
    if (!m) return null;
    const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    return { grip: at(item.gripX, item.gripY), was: [item.gripX, item.gripY], edge: at(0.3, 0.2) };
  };
  const axes = ['wood_axe', 'stone_axe', 'iron_axe'].map(turned);
  ok(axes.every(a => a && Math.hypot(a.grip[0] - a.was[0], a.grip[1] - a.was[1]) < 0.01), 'an axe turns over without leaving the hand');
  ok(axes.every(a => a && a.edge[0] + a.edge[1] > 1), 'its edge is under the handle');
  ok(['stone_pick', 'iron_sword', 'iron_shovel'].every(id => !turned(id)), 'the other tools are held as drawn');
}

ok(samplePose('idle', 0) && blendPose(samplePose('idle', 0), samplePose('jump', 0), 0).rootY === samplePose('idle', 0).rootY,
  'blend at 0 is the first pose');

console.log(failed ? `\n${failed} failed` : '\nAll hero tests passed');
process.exit(failed ? 1 : 0);

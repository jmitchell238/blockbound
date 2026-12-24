/**
 * Turns a stream of player states into smooth poses.
 *
 * All memory lives here in a WeakMap; the player is only ever read.
 */
import {
  ATTACK_TIME, OVERHEAD_AIM, addCarry, addHurt, addLanding, blendPose, clamp, gait, samplePose,
  selectClip, solve, strideLength,
} from './pose.js';

const STATES = new WeakMap();
const MAX_DT = 0.05;       // a backgrounded tab must not fast-forward him
const LAND_TIME = 0.26;
const FADE = {
  jump: 0.11, apex: 0.14, fall: 0.18, skid: 0.08, climb: 0.12, swim: 0.2, tread: 0.2,
  fly: 0.22, row: 0.2, sit: 0.28,
};
/** Cycles per second for loops that are not driven by distance. */
const RATE = { idle: 1 / 5, crouch: 1 / 4, tread: 1.1, fly: 0.7, hurt: 1.6, sit: 1 / 7 };

/** Heights per tile: matches the h the renderer is told to pass. */
export const heroHeightTiles = (p) => (p.h || 1.55) * 1.12;

function fresh(p, clip) {
  return {
    clip, phase: 0, fade: 1, fadeTime: 0.12, from: null, last: null,
    clipT: 0, air: 0, landT: 9, landK: 0,
    action: null, high: false, actionW: 0, actionPose: null, swapFrom: null, swap: 1, minePhase: 0.3, aim: 0,
    carry: 0, hurt: 0, time: 0,
    px: p.x, prevGround: !!p.onGround, prevVy: p.vy || 0, climbHold: 0,
    hair: { x: 0, y: 0, vx: 0, vy: 0 }, headV: 0, headY: 0, lastHeadY: null,
    squashShown: 1,
  };
}

export function resetHero(p) { STATES.delete(p); }

function spring(s, k, d, pos, vel, target, dt) {
  s[vel] += ((target - s[pos]) * k - s[vel] * d) * dt;
  s[pos] += s[vel] * dt;
}

/**
 * Advance one frame and return joint positions.
 * @param {object} p player (read only)
 * @param {number} dt seconds since the last call
 * @param {{aim?:number|null, holding?:boolean, itemKind?:string, climbing?:boolean}} [opts]
 */
export function animate(p, dt, opts = {}) {
  let want = opts.climbing ? 'climb' : selectClip(p);
  let s = STATES.get(p);
  if (!s) { s = fresh(p, want); STATES.set(p, s); }
  const step = clamp(dt || 0, 0, MAX_DT);
  const H = heroHeightTiles(p);
  s.time += step;

  // Stopping on a ladder leaves vy at exactly 0 for a frame or two.
  if (want === 'climb') s.climbHold = 0.12;
  else if (s.climbHold > 0 && !p.onGround && !p.flying && !p.swimming && !p.inBoat
    && Math.abs(p.vy || 0) < 1.5) {
    s.climbHold -= step;
    want = 'climb';
  } else s.climbHold = 0;

  // Landing is an edge, so it has to be noticed here.
  if (p.onGround && !s.prevGround && s.prevVy > 6 && !p.flying && !p.swimming && !p.inBoat && !p.ride) {
    s.landT = 0;
    s.landK = clamp(0.35 + (s.prevVy - 6) / 26, 0, 1);
  }
  if (!p.onGround) s.landT = 9;
  s.prevGround = !!p.onGround;
  s.prevVy = p.vy || 0;

  // Distance actually covered, so a planted foot stays planted. A wrap or a
  // teleport shows up as a huge step and falls back to velocity.
  let dx = p.x - s.px;
  s.px = p.x;
  if (!(Math.abs(dx) < 1) || (dx === 0 && step > 0)) dx = (p.vx || 0) * step;
  const dist = Math.abs(dx) / H;
  const speed = Math.abs(p.vx || 0) / H;
  const climbing = want === 'climb';

  const stepping = (c) => c === 'walk' || c === 'run' || c === 'crouchWalk';
  if (want !== s.clip) {
    s.from = s.last;
    s.fade = s.last ? 0 : 1;
    s.fadeTime = FADE[want] || 0.12;
    // Arms held high in a fall need a beat longer to come down.
    if (s.clip === 'fall' || s.clip === 'jump' || s.clip === 'sit') s.fadeTime = 0.18;
    // Walk and run share a footfall rhythm; anything else starts its cycle,
    // with a walk beginning mid-stance so the first step comes out naturally.
    if (!(stepping(want) && stepping(s.clip))) {
      s.phase = stepping(want) ? gait(want, speed).beta * 0.5 : 0;
    }
    s.clip = want;
    s.clipT = 0;
  }
  s.clipT += step;

  if (stepping(s.clip)) s.phase += dist / strideLength(s.clip, speed);
  else if (climbing) s.phase -= (Math.sign(p.vy || 0) * Math.abs(p.vy || 0) * step) / H / strideLength('climb');
  else if (s.clip === 'swim') s.phase += step * (p.swimming === 2 ? 0.7 : 1.25);
  else if (s.clip === 'row') s.phase += step * (Math.abs(p.vx || 0) > 0.4 ? 0.9 : 0.18);
  else if (s.clip === 'ride') s.phase += step * (Math.abs(p.vx || 0) > 0.4 ? 1.6 : 0.3);
  else if (s.clip === 'jump' || s.clip === 'apex') s.phase = clamp(s.clipT / 0.25, 0, 1);
  else if (s.clip === 'fall') s.phase = clamp(((p.vy || 0) - 5) / 22, 0, 1);
  else if (s.clip === 'skid') s.phase = clamp(s.clipT / 0.2, 0, 1);
  else if (s.clip === 'hurt') s.phase = clamp(s.clipT / 0.5, 0, 1);
  else s.phase += step * (RATE[s.clip] || 1);

  const params = { speed, vx: p.vx || 0, vy: p.vy || 0, thick: p.swimming === 2 };
  let pose = samplePose(s.clip, s.phase, params);
  if (s.fade < 1 && s.from) {
    s.fade = Math.min(1, s.fade + step / s.fadeTime);
    const k = s.fade * s.fade * (3 - 2 * s.fade);
    pose = blendPose(s.from, pose, k);
  }
  s.last = pose;
  pose = { ...pose };

  // --- layers over the legs ---
  if (s.landT < LAND_TIME) {
    addLanding(pose, s.landT / LAND_TIME, s.landK * (speed > 1 ? 0.55 : 1));
    s.landT += step;
  }

  const holding = !!opts.holding && !p.inBoat && s.clip !== 'climb' && s.clip !== 'swim';
  s.carry = clamp(s.carry + (holding ? step : -step) / 0.14, 0, 1);
  if (s.carry > 0) {
    const far = pose.faA;
    addCarry(pose, s.carry, opts.itemKind);
    // Sat down, the far hand stays in his lap.
    if (s.clip === 'sit') pose.faA = far;
  }

  const attacking = (p.attackT || 0) > 0;
  const mining = opts.aim != null;
  const action = p.inBoat ? null : attacking ? 'attack' : mining ? 'mine' : null;
  if (action) {
    if (action !== s.action) {
      if (action === 'mine') {
        // Block after quick block, the swing carries on instead of starting over.
        if (s.actionW <= 0) s.minePhase = 0.3;
        s.aim = opts.aim; s.high = opts.aim < OVERHEAD_AIM;
      }
      // Changing actions mid-swing cross-fades from where the arm is now.
      if (s.actionW > 0 && s.actionPose) { s.swapFrom = s.actionPose; s.swap = 0; }
      s.action = action;
    }
    if (action === 'mine') {
      s.aim += (opts.aim - s.aim) * Math.min(1, step * 16);
      s.minePhase += step * 2.1;
      // The two kinds of chop are far apart, so changing over is cross-faded
      // (with a little slack so a borderline aim cannot flutter).
      const high = s.high ? s.aim < OVERHEAD_AIM + 0.08 : s.aim < OVERHEAD_AIM - 0.08;
      if (high !== s.high && s.actionPose) { s.swapFrom = s.actionPose; s.swap = 0; }
      s.high = high;
      s.actionPose = samplePose('mine', s.minePhase, { aim: s.aim, high });
    } else {
      s.actionPose = samplePose('attack', 1 - p.attackT / ATTACK_TIME);
    }
    if (s.swap < 1 && s.swapFrom) {
      s.swap = Math.min(1, s.swap + step / 0.08);
      s.actionPose = blendPose(s.swapFrom, s.actionPose, s.swap);
    }
    s.actionW = Math.min(1, s.actionW + step / (action === 'attack' ? 0.07 : 0.11));
  } else {
    s.action = null;
    s.actionW = Math.max(0, s.actionW - step / 0.14);
  }
  if (s.actionW > 0 && s.actionPose) {
    const w = s.actionW * s.actionW * (3 - 2 * s.actionW);
    applyUpper(pose, s.actionPose, w, speed < 0.2 && p.onGround && !p.crouching && !p.ride && !p.sit);
  }

  s.hurt = clamp(s.hurt + ((p.invuln || 0) > 0.15 ? step / 0.09 : -step / 0.18), 0, 1);
  if (s.hurt > 0) addHurt(pose, s.hurt * (s.clip === 'hurt' ? 1 : 0.75));

  // Blink on a timer for every clip except idle, which has its own.
  if (s.clip !== 'idle') {
    const t = s.time % 3.7;
    if (t < 0.13) pose.blink = Math.max(pose.blink, Math.sin((t / 0.13) * Math.PI));
  }

  const J = solve(pose);

  // --- hair and head drag behind, then catch up ---
  const tx = clamp(-(p.vx || 0) * (p.facing < 0 ? -1 : 1) * 0.0042, -0.04, 0.04);
  const ty = clamp(-(p.vy || 0) * 0.0022, -0.045, 0.035);
  const bob = s.lastHeadY == null || !step ? 0 : clamp(J.head.y - s.lastHeadY, -0.03, 0.03);
  s.lastHeadY = J.head.y;
  s.hair.vy -= bob * 9;
  const n = Math.max(1, Math.ceil(step / 0.008));
  for (let i = 0; i < n; i++) {
    spring(s.hair, 190, 13, 'x', 'vx', tx, step / n);
    spring(s.hair, 190, 13, 'y', 'vy', ty, step / n);
  }
  J.hair = { x: clamp(s.hair.x, -0.06, 0.06), y: clamp(s.hair.y, -0.06, 0.05) };
  J.clip = s.clip;
  J.action = s.actionW > 0 ? (s.action || 'recover') : null;
  J.actionW = s.actionW;
  J.phase = s.phase;
  J.pose = pose;
  return J;
}

/** Arms, torso and gaze come from the action; the legs stay with locomotion. */
function applyUpper(pose, act, w, standing) {
  const keys = ['naA', 'naB', 'faA', 'faB', 'twist', 'shrug', 'headX'];
  for (const k of keys) pose[k] += (act[k] - pose[k]) * w;
  pose.toolA = act.toolA;      // the drawer weighs these by actionW itself
  pose.high = act.high;
  pose.lean += (act.lean - pose.lean * 0.3) * w * 0.9;
  pose.headTilt += (act.headTilt - pose.headTilt) * w * 0.7;
  pose.look += (act.look - pose.look) * w;
  pose.mouth = Math.max(pose.mouth, act.mouth * w);
  // Standing still he braces his feet; walking, the stride wins.
  if (standing) {
    for (const k of ['nfX', 'ffX', 'rootY']) pose[k] += (act[k] - pose[k]) * w;
  }
}

/**
 * The hero's skeleton and animation clips. Pure maths, no DOM.
 *
 * Units are "hero heights": feet at the origin, +x forward (the drawer flips for
 * left), y grows downward, the top of his hair sits near y = -1.
 *
 * A pose is a flat bag of numbers so that any two can be blended linearly.
 * Angles of arms are measured from straight down, positive swinging forward;
 * elbow bend is positive toward the front, which is the only way elbows go.
 */
import { MOVE_SPEED, TILE } from '../../core/constants.js';

const TAU = Math.PI * 2;

export const BONES = {
  thigh: 0.155, shin: 0.155, upperArm: 0.125, foreArm: 0.115,
};
export const HIP_Y = -0.35;
export const ANKLE_Y = -0.045;
/** Rest x of each leg and shoulder. Near side sits back in a three-quarter view. */
const HIP_X = { near: -0.045, far: 0.045 };
const SHOULDER = { near: [-0.075, -0.18], far: [0.072, -0.185] };
const PIVOT_Y = -0.45;

const WALK_T = MOVE_SPEED / TILE;                 // tiles/s
const RUN_T = WALK_T * 1.2;                       // between walk and sprint
export const ATTACK_TIME = 0.22;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const wrap01 = (p) => p - Math.floor(p);
/** Smooth bump that is 1 at `at` and 0 beyond `half` either side, on a loop. */
const pulse = (p, at, half) => {
  let d = Math.abs(wrap01(p) - at);
  if (d > 0.5) d = 1 - d;
  return d >= half ? 0 : 0.5 + 0.5 * Math.cos((d / half) * Math.PI);
};

export const LOOPING = ['idle', 'walk', 'run', 'crouch', 'crouchWalk', 'climb',
  'swim', 'tread', 'fly', 'row', 'ride', 'sit', 'mine'];
export const CLIPS = ['idle', 'walk', 'run', 'skid', 'jump', 'apex', 'fall', 'land',
  'crouch', 'crouchWalk', 'climb', 'swim', 'tread', 'fly', 'row', 'ride', 'sit', 'mine', 'attack', 'hurt'];

/** Full-body clip for a player. Actions (mine, attack) layer on top of this. */
export function selectClip(p) {
  if (p.inBoat) return 'row';
  if (p.ride) return 'ride';
  if (p.sit) return 'sit';
  if (p.swimming) return Math.abs(p.vx || 0) > 0.8 ? 'swim' : 'tread';
  if (p.flying) return 'fly';
  if (p.climbing) return 'climb';
  const speed = Math.abs(p.vx || 0);
  if (!p.onGround) {
    const vy = p.vy || 0;
    return vy < -5 ? 'jump' : vy > 5 ? 'fall' : 'apex';
  }
  if (p.crouching) return speed > 0.25 ? 'crouchWalk' : 'crouch';
  if (speed > 1.5 && (p.vx || 0) * (p.facing || 1) < 0) return 'skid';
  if (speed > 0.3) return speed > RUN_T ? 'run' : 'walk';
  if (p.invuln > 0) return 'hurt';
  return 'idle';
}

/**
 * Gait shape. `beta` is the share of a cycle each foot is planted, `reach` how
 * far ahead and behind the hip it lands. `speed` is in heights per second.
 */
export function gait(clip, speed = 0) {
  if (clip === 'run') {
    const k = smooth((speed - 3.6) / 1.4);
    return { beta: lerp(0.2, 0.185, k), reach: lerp(0.14, 0.15, k) };
  }
  if (clip === 'crouchWalk') return { beta: 0.56, reach: 0.135 };
  // A slow walk has both feet down for a moment; at full speed he is jogging,
  // with air time covering the distance so his hips can stay high.
  const k = smooth((speed - 0.6) / 2.4);
  return { beta: lerp(0.6, 0.23, k), reach: lerp(0.09, 0.13, k) };
}

/**
 * Hip drop over one step, u in [0, 0.5). While the foot is down the hips sit at
 * `contact` at both ends and rise to `mid`; the hop happens only in the air,
 * so the planted leg is never asked to stretch further than it can.
 */
function bounce(u, beta, contact, mid, air) {
  if (u < beta) {
    const s = Math.sin((Math.PI * u) / beta);
    return contact + (mid - contact) * s * s;
  }
  return contact + (air - contact) * Math.sin((Math.PI * (u - beta)) / (0.5 - beta));
}

/**
 * Ground covered by one whole cycle, in heights. Advancing phase by distance
 * over this is what keeps a planted foot from sliding.
 */
export function strideLength(clip, speed = 0) {
  if (clip === 'climb') return 0.5;
  const g = gait(clip, speed);
  return (2 * g.reach) / g.beta;
}

export function basePose() {
  return {
    rootX: 0, rootY: 0, lean: 0, tilt: 0, oy: 0, headTilt: 0, twist: 0,
    nfX: -0.032, nfY: 0, nfA: 0, ffX: 0.038, ffY: 0, ffA: 0,
    naA: -0.12, naB: 0.45, faA: 0.16, faB: 0.4,
    blink: 0, look: 0, mouth: 0, squint: 0, squash: 1, shrug: 0, headX: 0, toolA: -0.3, high: 0,
    // 0 on his feet, 1 sat down: what hangs behind him lies on the seat.
    sat: 0,
  };
}

/** One foot of a stepping gait; u is this foot's own place in the cycle. */
function stepFoot(u, g, lift, kick, trail) {
  const D = (2 * g.reach) / g.beta;
  if (u < g.beta) return { x: g.reach - u * D, y: 0, a: 0, planted: true };
  const s = (u - g.beta) / (1 - g.beta);
  const s2 = s * s, s3 = s2 * s;
  // Hermite: leaves and lands still moving backward, so there is no snap.
  const m = -Math.min(D * (1 - g.beta) * 0.45, trail);
  const x = (2 * s3 - 3 * s2 + 1) * -g.reach + (s3 - 2 * s2 + s) * m
    + (-2 * s3 + 3 * s2) * g.reach + (s3 - s2) * m;
  const h = Math.sin(Math.PI * Math.pow(s, kick));
  const y = -lift * h * h * (2 - h);
  const a = 0.75 * Math.sin(TAU * Math.min(1, s * 1.25)) * (1 - s * 0.4);
  return { x, y, a, planted: false };
}

function locomotion(clip, phase, speed) {
  const P = basePose();
  const g = gait(clip, speed);
  const run = clip === 'run';
  const crouch = clip === 'crouchWalk';
  const p = wrap01(phase);
  const lift = run ? 0.2 : crouch ? 0.045 : 0.058;
  // How far the foot swings on past the lift-off: a heel kick when running.
  const trail = run ? 0.7 : 0.12;
  const near = stepFoot(p, g, lift, run ? 0.55 : 0.8, trail);
  const far = stepFoot(wrap01(p + 0.5), g, lift, run ? 0.55 : 0.8, trail);
  P.nfX = near.x; P.nfY = near.y; P.nfA = near.a;
  P.ffX = far.x; P.ffY = far.y; P.ffA = far.a;

  const u = p % 0.5;
  const step = Math.cos(TAU * 2 * (p - g.beta / 2));
  const c = Math.cos(TAU * (p - g.beta / 2));
  if (run) {
    P.rootY = bounce(u, g.beta, 0.038, 0.025, -0.045);
    P.lean = 0.42;
    P.headTilt = -0.2 + 0.02 * step;
    P.naA = -0.4 - 1.45 * c; P.naB = 1.45 + 0.2 * c;
    P.faA = -0.15 + 1.45 * c; P.faB = 1.45 - 0.2 * c;
    P.mouth = 0.6;
  } else if (crouch) {
    P.rootY = 0.125 - 0.008 * step;
    P.lean = 0.42;
    P.headTilt = -0.24;
    P.naA = 0.45 - 0.35 * c; P.naB = 1.0;
    P.faA = 0.65 + 0.3 * c; P.faB = 0.9;
  } else {
    // Low on contact when strolling; a soft spring once there is air time.
    const k = smooth((speed - 0.6) / 2.4);
    P.rootY = lerp(0.018 - 0.01 * step, bounce(u, g.beta, 0.029, 0.011, -0.014), k);
    P.lean = 0.09;
    P.headTilt = -0.04 + 0.015 * step;
    P.naA = 0.02 - 0.75 * c; P.naB = 0.7 - 0.25 * c;
    P.faA = 0.1 + 0.68 * c; P.faB = 0.7 + 0.25 * c;
    P.mouth = 0.12;
  }
  P.twist = -c;
  return P;
}

/** Steeper than this and the chop goes over the back of his head instead. */
export const OVERHEAD_AIM = -1.1;

/**
 * One chop, c in [0,1): raise, whip down, follow through, recover.
 * `aim` is facing-local: 0 forward, negative up, positive down.
 *
 * The arm and tool are always drawn in front, so the path itself has to stay
 * off his eyes. Most blocks are chopped out in front of his face. A block
 * overhead is swung at with the hand behind the crown.
 */
function mineArm(c, aim, high) {
  const target = Math.PI / 2 - aim;
  let up, hit, past, toolUp, toolHit;
  if (high) {
    up = [Math.max(target + 1.35, 3.45), 1.45];
    hit = [Math.max(target + 0.15, 3.3), 0.12];
    past = [hit[0] - 0.04, 0.3];
    toolUp = -3.7;
    toolHit = aim + 0.12;
  } else {
    // Looking down brings his face forward and low, so the wind-up drops with it.
    const down = clamp(aim, 0, 1.2);
    up = [1.8 - 0.2 * down, 0.5 - 0.12 * down];
    hit = [clamp(target, 0.5, 1.72), 0.12];
    past = [hit[0] - 0.12, 0.3];
    toolUp = clamp(aim - 1.6, -1.1, 0.1);
    toolHit = aim + 0.05;
  }
  let a, b, power, q;
  if (c < 0.46) {
    const k = smooth(c / 0.46);
    a = lerp(past[0], up[0], k); b = lerp(past[1], up[1], k); power = -k; q = 1 - k;
  } else if (c < 0.7) {
    const k = Math.pow((c - 0.46) / 0.24, 1.25);
    a = lerp(up[0], hit[0], k); b = lerp(up[1], hit[1], k); power = lerp(-1, 1, k); q = k;
  } else if (c < 0.83) {
    const k = smooth((c - 0.7) / 0.13);
    a = lerp(hit[0], past[0], k); b = lerp(hit[1], past[1], k); power = 1; q = 1;
  } else {
    a = past[0]; b = past[1]; power = 1; q = 1;
  }
  return { a, b, power, toolA: lerp(toolUp, toolHit, q) };
}

function minePose(phase, aim, high = aim < OVERHEAD_AIM) {
  const P = basePose();
  const c = wrap01(phase);
  const arm = mineArm(c, aim, high);
  // Weight eases out of the follow-through so the loop has no seam.
  const power = c < 0.46 ? lerp(0, -1, smooth(c / 0.46))
    : c < 0.83 ? arm.power : 1 - smooth((c - 0.83) / 0.17);
  P.lean = clamp(aim * 0.22, -0.2, 0.3) + 0.04 + power * 0.11;
  P.headTilt = clamp(aim * 0.2, -0.25, 0.25) - power * 0.03;
  P.naA = arm.a + P.lean;
  P.naB = arm.b;
  P.faA = 0.55 - power * 0.6; P.faB = 0.9;
  P.twist = power;
  P.rootY = 0.045 + Math.max(0, power) * 0.02 + clamp(aim, 0, 1.6) * 0.022;
  P.nfX = -0.085; P.ffX = 0.09;
  P.mouth = power > 0.5 ? 0.35 : 0;
  P.look = clamp(-aim, -1, 1) * 0.3;
  // Overhead: shoulder up, on his toes, head out of the way. Otherwise he
  // draws his head back a little to watch the pick go by.
  const h = high ? 1 : 0;
  P.high = h;
  P.toolA = arm.toolA;
  P.shrug = 0.05 * h;
  P.headX = high ? 0.028 : -0.105 - clamp(aim, 0, 1) * 0.02;
  P.rootY = lerp(P.rootY, 0.008, h);
  return P;
}

function attackPose(phase) {
  const P = basePose();
  const t = clamp(phase, 0, 1);
  // Raised in front, slashes down and settles. Kept out ahead of his face.
  const cock = [1.8, 0.5], end = [0.75, 0.12], rest = [0.35, 0.7];
  let a, b, power;
  if (t < 0.3) {
    const k = smooth(t / 0.3);
    a = lerp(rest[0], cock[0], k); b = lerp(rest[1], cock[1], k); power = -k;
  } else if (t < 0.74) {
    const k = smooth((t - 0.3) / 0.44);
    a = lerp(cock[0], end[0], k); b = lerp(cock[1], end[1], k); power = lerp(-1, 1, k);
  } else {
    const k = smooth((t - 0.74) / 0.26);
    a = lerp(end[0], rest[0], k); b = lerp(end[1], rest[1], k); power = 1 - k;
  }
  P.lean = 0.05 + power * 0.16;
  P.naA = a + P.lean; P.naB = b;
  P.faA = 0.3 - power * 0.8; P.faB = 0.8;
  P.toolA = lerp(-1.15, 0.6, (power + 1) / 2);
  P.headX = -0.105;
  P.twist = power;
  P.nfX = -0.1; P.ffX = 0.1;
  P.rootY = 0.048;
  P.mouth = 0.45;
  return P;
}

/**
 * Sample a clip. `phase` is in cycles for loops and 0..1 for one-shots.
 * @param {object} [params] speed (heights/s), vx/vy (tiles/s), aim (radians)
 */
export function samplePose(clip, phase, params = {}) {
  const p = LOOPING.includes(clip) ? wrap01(phase) : clamp(phase, 0, 1);
  const s = Math.sin(TAU * p);
  const c = Math.cos(TAU * p);
  const vx = params.vx || 0;
  const vy = params.vy || 0;
  let P = basePose();

  switch (clip) {
    case 'walk':
    case 'run':
    case 'crouchWalk':
      return locomotion(clip, p, params.speed == null
        ? (clip === 'run' ? 4.6 : clip === 'walk' ? 3.2 : 1.4) : params.speed);

    case 'idle': {
      const breath = Math.sin(TAU * p * 2);
      P.rootY = 0.006 - breath * 0.004;
      P.rootX = s * 0.008;
      P.lean = breath * 0.008;
      P.headTilt = s * 0.025 - breath * 0.006;
      P.naA += breath * 0.035; P.faA -= breath * 0.035;
      P.blink = Math.max(pulse(p, 0.27, 0.025), pulse(p, 0.83, 0.025), pulse(p, 0.89, 0.022));
      // A glance out at whoever is holding the iPad.
      const glance = smooth((p - 0.48) / 0.06) * (1 - smooth((p - 0.7) / 0.06));
      P.look = -glance;
      P.headTilt += glance * 0.07;
      P.mouth = glance * 0.25;
      return P;
    }

    case 'crouch': {
      const breath = Math.sin(TAU * p);
      P.rootY = 0.14 + breath * 0.004;
      P.rootX = -0.015;
      P.lean = 0.34; P.headTilt = -0.24;
      P.nfX = -0.035; P.ffX = 0.07;
      P.naA = 0.72; P.naB = 0.85; P.faA = 0.95; P.faB = 0.7;
      P.blink = pulse(p, 0.6, 0.04);
      return P;
    }

    case 'skid': {
      P.lean = -0.24; P.headTilt = 0.08; P.rootY = 0.082; P.rootX = -0.04;
      P.nfX = -0.04; P.ffX = 0.13; P.ffA = -0.3;
      P.naA = -0.9 - 0.15 * p; P.naB = 0.5; P.faA = 1.5 + 0.15 * p; P.faB = 0.45;
      P.mouth = 0.6;
      return P;
    }

    case 'jump': {
      // Stretch on the way up.
      const k = smooth(p * 2);
      P.rootY = -0.008; P.lean = 0.07; P.headTilt = -0.1; P.squash = 1 + 0.05 * (1 - p * 0.6);
      P.nfX = -0.085; P.nfY = -0.035 - 0.02 * k; P.nfA = 0.6;
      P.ffX = 0.075; P.ffY = -0.13 * (0.6 + 0.4 * k); P.ffA = 0.2;
      P.naA = -0.75; P.naB = 0.55; P.faA = 2.45; P.faB = 0.35;
      P.mouth = 0.5; P.look = 0.2;
      return P;
    }

    case 'apex':
      P.lean = 0.04; P.headTilt = -0.02;
      P.nfX = -0.08; P.nfY = -0.09; P.nfA = 0.35;
      P.ffX = 0.085; P.ffY = -0.11; P.ffA = -0.1;
      P.naA = -1.15; P.naB = 0.45; P.faA = 1.75; P.faB = 0.45;
      P.mouth = 0.65;
      return P;

    case 'fall': {
      // phase 0..1 as the fall builds: arms climb and legs reach for the ground.
      const k = smooth(p);
      P.lean = -0.03; P.headTilt = 0.08;
      P.nfX = -0.085; P.nfY = -0.075 + 0.045 * k; P.nfA = 0.3;
      P.ffX = 0.1; P.ffY = -0.05 + 0.03 * k; P.ffA = -0.15;
      P.naA = -1.5 - 0.8 * k; P.naB = 0.45; P.faA = 1.9 + 0.65 * k; P.faB = 0.4;
      P.mouth = 0.55 + 0.4 * k; P.look = -0.25;
      return P;
    }

    case 'land':
      return addLanding(samplePose('idle', 0), p, 1);

    case 'climb': {
      P.tilt = 0.04; P.lean = 0.05; P.headTilt = -0.12; P.look = 0.25;
      P.rootY = 0.035 + 0.012 * Math.cos(TAU * 2 * p);
      P.nfX = 0.045; P.nfY = -0.07 - 0.07 * c; P.nfA = -0.1;
      P.ffX = 0.035; P.ffY = -0.07 + 0.07 * c; P.ffA = -0.1;
      // Near hand reaches as the far foot steps up.
      P.naA = 0.95 - 0.5 * c; P.naB = 1.0 + 0.15 * c;
      P.faA = 1.75 + 0.55 * c; P.faB = 0.8 - 0.15 * c;
      return P;
    }

    case 'swim': {
      const thick = params.thick;
      const speed = Math.min(1, Math.abs(vx) / 3);
      const rising = clamp(-vy / 2.2, 0, 1);
      const flat = thick ? 0.3 + 0.45 * speed : 0.5 + 0.65 * speed;
      P.tilt = flat * (1 - rising * 0.75) + s * (thick ? 0.04 : 0.07);
      P.oy = s * (thick ? 0.012 : 0.022);
      P.headTilt = -P.tilt * 0.62;
      P.lean = -0.06;
      // Breaststroke: reach, sweep, gather.
      P.naA = 1.2 + 0.8 * c; P.naB = 0.55 - 0.4 * c;
      P.faA = 1.75 + 0.8 * c; P.faB = 0.55 - 0.4 * c;
      const kick = Math.sin(TAU * 2 * p);
      P.nfX = -0.03 + 0.085 * kick; P.nfY = -0.02 - 0.035 * (1 + kick); P.nfA = 0.8;
      P.ffX = 0.02 - 0.085 * kick; P.ffY = -0.02 - 0.035 * (1 - kick); P.ffA = 0.8;
      P.mouth = 0.1; P.look = 0.15;
      return P;
    }

    case 'tread': {
      const rising = clamp(-vy / 2.2, 0, 1);
      P.tilt = 0.08 + s * 0.035;
      P.oy = s * 0.022;
      P.headTilt = -0.06;
      P.naA = lerp(-1.25 - 0.35 * s, -0.4, rising); P.naB = 0.55 + 0.35 * c;
      P.faA = lerp(1.6 + 0.35 * s, 2.8, rising); P.faB = 0.55 + 0.35 * c;
      P.nfX = -0.03 + 0.07 * c; P.nfY = -0.05 - 0.05 * s; P.nfA = 0.5;
      P.ffX = 0.02 - 0.07 * c; P.ffY = -0.05 + 0.05 * s; P.ffA = 0.5;
      P.mouth = 0.25;
      return P;
    }

    case 'fly': {
      const k = smooth(Math.abs(vx) / 7);
      P.tilt = 1.02 * k + clamp(vy / 30, -0.2, 0.2) * (1 - k);
      P.oy = s * 0.02 - 0.03;
      P.headTilt = -0.72 * k;
      P.lean = -0.04 * k;
      P.naA = lerp(-0.7 - 0.12 * s, -0.25, k); P.naB = lerp(0.45, 0.15, k);
      P.faA = lerp(1.05 + 0.12 * s, 2.95, k); P.faB = lerp(0.35, 0.05, k);
      P.nfX = lerp(-0.035, -0.06, k) + 0.012 * s; P.nfY = -0.03 - 0.012 * c; P.nfA = 0.55 + 0.35 * k;
      P.ffX = lerp(0.055, -0.01, k) - 0.012 * s; P.ffY = -0.075 * (1 - k) - 0.02; P.ffA = 0.4 + 0.45 * k;
      P.mouth = 0.35 + 0.3 * k;
      P.blink = pulse(p, 0.5, 0.03);
      return P;
    }

    case 'row': {
      // Seated; the hull hides everything below the gunwale.
      P.rootY = 0.115; P.rootX = -0.05;
      P.lean = 0.07 + 0.2 * c;
      P.headTilt = -0.04 - 0.08 * c;
      P.nfX = 0.14; P.ffX = 0.19; P.nfY = -0.02; P.ffY = -0.02;
      // Catch far forward, pull to the chest.
      P.naA = 0.62 + 0.55 * c; P.naB = 0.95 - 0.7 * c;
      P.faA = 0.82 + 0.5 * c; P.faB = 0.9 - 0.65 * c;
      P.oy = 0.008 * s;
      P.blink = pulse(p, 0.7, 0.03);
      P.mouth = 0.12 + 0.2 * Math.max(0, -s);
      return P;
    }

    case 'ride': {
      // Astride: knees bent, feet forward, hands on the reins.
      P.rootY = 0.11; P.rootX = -0.02;
      P.lean = 0.06 + 0.02 * s;
      P.headTilt = -0.03;
      P.nfX = 0.1; P.ffX = 0.14; P.nfY = -0.05; P.ffY = -0.05;
      P.nfA = -0.15; P.ffA = -0.15;
      P.naA = 0.6; P.naB = 0.75;
      P.faA = 0.75; P.faB = 0.7;
      P.blink = pulse(p, 0.7, 0.03);
      return P;
    }

    case 'sit': {
      // Bottom on the seat (SEAT_TOP), back against the chair, hands in his lap.
      const breath = Math.sin(TAU * p * 2);
      // Now and then his feet swing, one and then the other.
      const swing = pulse(p, 0.7, 0.2) * Math.sin(TAU * (p - 0.5) * 5);
      P.sat = 1;
      P.rootY = 0.05 - breath * 0.002;
      P.rootX = 0.03;
      P.lean = -0.035 + breath * 0.012;
      P.headTilt = s * 0.03 + 0.01;
      P.shrug = breath * 0.004;
      P.nfX = 0.187 + 0.035 * Math.max(0, swing); P.nfY = -0.055 - 0.012 * Math.max(0, swing);
      P.ffX = 0.197 + 0.035 * Math.max(0, -swing); P.ffY = -0.055 - 0.012 * Math.max(0, -swing);
      P.nfA = -0.08; P.ffA = -0.08;
      P.naA = 0.08; P.naB = 1.2 + breath * 0.02;
      P.faA = 0.22; P.faB = 1.0;
      P.blink = pulse(p, 0.3, 0.02) + pulse(p, 0.86, 0.02);
      P.look = pulse(p, 0.5, 0.14) * 0.6;
      return P;
    }

    case 'mine':
      return minePose(p, params.aim || 0, params.high);

    case 'attack':
      return attackPose(p);

    case 'hurt':
      return addHurt(P, 1 - p * 0.35);

    default:
      return P;
  }
  return P;
}

/** Knees soak up a landing. t is 0..1 across the squash; k how hard it was. */
export function addLanding(P, t, k) {
  const e = t < 0.3 ? smooth(t / 0.3) : 1 - smooth((t - 0.3) / 0.7);
  const w = e * k;
  P.rootY += 0.1 * w;
  P.lean += 0.14 * w;
  P.headTilt += 0.06 * w;
  P.squash *= 1 - 0.09 * w;
  P.nfX -= 0.04 * w; P.ffX += 0.045 * w;
  P.naA = lerp(P.naA, -0.75, w * 0.45); P.faA = lerp(P.faA, 1.2, w * 0.45);
  P.blink = Math.max(P.blink, w * 0.7);
  return P;
}

/** A flinch, laid over whatever he was doing so his legs keep going. */
export function addHurt(P, w) {
  P.lean -= 0.17 * w;
  P.headTilt -= 0.12 * w;
  P.naA = lerp(P.naA, -0.85, w); P.naB = lerp(P.naB, 1.1, w);
  P.faA = lerp(P.faA, 1.6, w); P.faB = lerp(P.faB, 1.2, w);
  P.squint = Math.max(P.squint, w);
  P.mouth = Math.max(P.mouth, 0.85 * w);
  return P;
}

/** Holding something brings the near arm up where it can be seen, and the far one back out of its way. */
export function addCarry(P, w, kind) {
  const block = kind === 'block';
  P.naA = lerp(P.naA, (block ? 0.55 : 0.3) + P.naA * 0.35, w);
  P.naB = lerp(P.naB, block ? 1.15 : 0.95, w);
  P.faA = lerp(P.faA, P.faA * 0.6 - 0.3, w);
  return P;
}

export function blendPose(a, b, t) {
  const out = {};
  const k = clamp(t, 0, 1);
  for (const key in a) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

/** Two-bone leg. The knee always takes the forward side. */
function legIK(hx, hy, tx, ty) {
  const { thigh, shin } = BONES;
  let dx = tx - hx, dy = ty - hy;
  let d = Math.hypot(dx, dy) || 1e-6;
  const dc = clamp(d, 0.06, (thigh + shin) * 0.9995);
  const ux = dx / d, uy = dy / d;
  const along = (thigh * thigh - shin * shin + dc * dc) / (2 * dc);
  const off = Math.sqrt(Math.max(0, thigh * thigh - along * along));
  return {
    hip: { x: hx, y: hy },
    // (uy, -ux) points toward +x for a leg that points down.
    knee: { x: hx + ux * along + uy * off, y: hy + uy * along - ux * off },
    ankle: { x: hx + ux * dc, y: hy + uy * dc },
  };
}

function armFK(sx, sy, a, b) {
  const elbow = { x: sx + Math.sin(a) * BONES.upperArm, y: sy + Math.cos(a) * BONES.upperArm };
  const fa = a + b;
  return {
    shoulder: { x: sx, y: sy },
    elbow,
    hand: { x: elbow.x + Math.sin(fa) * BONES.foreArm, y: elbow.y + Math.cos(fa) * BONES.foreArm },
    // Canvas direction of the forearm: 0 forward, negative up.
    handA: Math.PI / 2 - fa,
  };
}

/** Joint positions for a pose. */
export function solve(P) {
  const hip = { x: P.rootX, y: HIP_Y + P.rootY };
  const cl = Math.cos(P.lean), sl = Math.sin(P.lean);
  const on = (x, y) => ({ x: hip.x + x * cl - y * sl, y: hip.y + x * sl + y * cl });

  const chest = on(0.004, -0.17);
  const neck = on(0.006, -0.225);
  const ha = P.lean * 0.45 + P.headTilt;
  const head = {
    x: neck.x + Math.sin(ha) * 0.2 + 0.006 + P.headX,
    y: neck.y - Math.cos(ha) * 0.2,
    a: ha,
  };
  const arm = (side, a, b) => {
    const [ox, oy] = SHOULDER[side];
    const s = on(ox + P.twist * (side === 'near' ? 0.022 : -0.018),
      oy - (side === 'near' ? P.shrug : 0));
    return armFK(s.x, s.y, a - P.lean, b);
  };
  const leg = (side, fx, fy, fa) => {
    const l = legIK(hip.x + HIP_X[side], hip.y, HIP_X[side] + fx, ANKLE_Y + fy);
    l.footA = fa;
    return l;
  };
  const J = {
    hip, chest, neck, head,
    near: arm('near', P.naA, P.naB),
    far: arm('far', P.faA, P.faB),
    nearLeg: leg('near', P.nfX, P.nfY, P.nfA),
    farLeg: leg('far', P.ffX, P.ffY, P.ffA),
    lean: P.lean, twist: P.twist, toolA: P.toolA + (P.tilt || 0), high: P.high, squash: P.squash, tilt: P.tilt,
    face: { blink: clamp(P.blink, 0, 1), look: P.look, mouth: P.mouth, squint: P.squint },
  };

  // Whole-body tip for swimming and flying, about his middle so the head does
  // not sweep a huge arc, then the bob.
  if (P.tilt || P.oy) {
    const ct = Math.cos(P.tilt), st = Math.sin(P.tilt);
    const move = (q) => {
      const x = q.x, y = q.y - PIVOT_Y;
      q.x = x * ct - y * st;
      q.y = x * st + y * ct + PIVOT_Y + P.oy;
    };
    [hip, chest, neck, head].forEach(move);
    for (const a of [J.near, J.far]) {
      [a.shoulder, a.elbow, a.hand].forEach(move);
      a.handA += P.tilt;
    }
    for (const l of [J.nearLeg, J.farLeg]) {
      [l.hip, l.knee, l.ankle].forEach(move);
      l.footA += P.tilt;
    }
    head.a += P.tilt;
    J.lean += P.tilt;
  }
  return J;
}

/** Half-size of the head, shared with the drawer. */
export const HEAD_R = 0.175;

/** Is this point over his eyes? `pad` is the size of the thing at the point. */
export function coversEyes(J, px, py, pad) {
  const { head } = J;
  const c = Math.cos(head.a), s = Math.sin(head.a);
  const dx = px - head.x, dy = py - head.y;
  const x = dx * c + dy * s, y = dy * c - dx * s;
  return x > 0.02 * HEAD_R - pad && x < 0.9 * HEAD_R + pad
    && y > -0.08 * HEAD_R - pad && y < 0.44 * HEAD_R + pad;
}

/**
 * Would the near hand or forearm cross his eyes if drawn in front of the head?
 * The drawer then puts that arm behind it: a face he can't see is a lost face.
 */
export function armCoversEyes(J) {
  const { near: { elbow, hand } } = J;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    if (coversEyes(J, elbow.x + (hand.x - elbow.x) * t, elbow.y + (hand.y - elbow.y) * t, 0.036)) return true;
  }
  return false;
}

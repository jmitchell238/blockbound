/**
 * Old Bramble, the Forest's guardian: how it moves and fights. Pure: chance,
 * the world and the player are passed in, and what happens comes back as a
 * list of events. brambleFight.js ties it to a running game.
 *
 * y is its feet, in tiles, as for the player.
 */
import { BLOCK, isFence, isGate } from '../content/blocks.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { blocksWay } from '../world/trees.js';
import { surfaceIn, bodyFits, STEP } from '../world/shapes.js';

/** Drawn about 3 by 3 tiles. */
export const BODY = { w: 2.6, h: 2.8 };
/** It never leaves this many tiles either side of home, or this far up or down. */
export const HOME_RADIUS = 12;
/** It charges from this near, so the wind-up is on the screen even held upright. */
export const CHARGE_FROM = 7;
const HOME_HIGH = 8;
/** Further from home than this for AWAY_SECS and it goes back to sleep. */
const AWAY_X = 18;
const AWAY_Y = 10;
const GONE_X = 34;
const AWAY_SECS = 4;
/** Never two hits closer together than this. */
export const HURT_GAP = 1.5;
/** A hit anywhere but the knot does this much of its worth. */
const GLANCE = 0.25;
export const WAKE_SECS = 2.2;
export const BEATEN_SECS = 3.2;
const DAZE_SECS = 1;
const THROW_SECS = 1;
const LET_GO = 0.65;
const ACORN_ARC = 3;
/** His feet this far above its feet and the charge passes under him. */
export const CLEAR = 0.9;

// hp is in the damage of his weapon: a stone sword does 16.
export const PROFILES = {
  easy: { hp: 700, rest: 2.2, windup: 1.5, speed: 5.5, reach: 0.9, stuck: 4.5, charge: 15, acorn: 5, flight: 1.9, walk: 1.2 },
  normal: { hp: 1100, rest: 1.5, windup: 1.1, speed: 7.5, reach: 1.1, stuck: 3, charge: 25, acorn: 8, flight: 1.5, walk: 1.7 },
  hard: { hp: 1300, rest: 1.2, windup: 0.9, speed: 8.5, reach: 1.1, stuck: 2.6, charge: 30, acorn: 10, flight: 1.3, walk: 1.9 },
};
/** Kids controls: the pace and the softness of Easy, and taps are slower than a mouse. */
const KIDS_HP = { easy: 600, normal: 800, hard: 1000 };

export function profileFor(difficultyId, controlMode) {
  const base = PROFILES[difficultyId] || PROFILES.normal;
  if (controlMode !== 'kids') return base;
  const id = PROFILES[difficultyId] ? difficultyId : 'normal';
  return { ...PROFILES.easy, hp: KIDS_HP[id], charge: Math.min(base.charge, 18), acorn: Math.min(base.acorn, 6) };
}

// ─── The ground ─────────────────────────────────────────────────────────────

const WET = new Set([BLOCK.WATER, BLOCK.LAVA, BLOCK.MAGMA]);

/**
 * Where its feet would be at x, at most `up` above and `down` below `fromY`,
 * or null. Never in a block, on a fence, at a drop, or beside water or lava.
 */
export function standAt(world, x, fromY, up = STEP, down = 1.05) {
  const y = surfaceIn(world, x - 0.3, x + 0.3, fromY - up - 0.01, fromY + down + 0.01);
  if (y == null || y < 5) return null;
  // Its middle full height, and its sides above a one-tile step.
  if (!bodyFits(world, x, y, 0.8, BODY.h) || !bodyFits(world, x, y - 1.02, 2, BODY.h - 1.02)) return null;
  const under = getTile(world, Math.floor(x), Math.floor(y + 0.001));
  if (isFence(under) || isGate(under)) return null;
  for (let tx = Math.floor(x - 1.2); tx <= Math.floor(x + 1.2); tx++) {
    for (let ty = Math.floor(y - 1.05); ty <= Math.floor(y + 1.05); ty++) {
      if (WET.has(getTile(world, tx, ty))) return null;
    }
  }
  // Ground (or a wall it cannot pass anyway) under each side: no standing over an edge.
  for (const side of [-0.9, 0.9]) {
    const sx = x + side;
    if (surfaceIn(world, sx - 0.05, sx + 0.05, y - 1.05, y + 1.05) == null
      && !blocksWay(world, Math.floor(sx), Math.floor(y - 1.5))) return null;
  }
  return y;
}

/** A place for it at or near x: `{x, y}` or null. */
export function spotNear(world, x, fromY, wide = 6, high = 3) {
  for (let d = 0; d <= wide; d++) {
    for (const side of d ? [d, -d] : [0]) {
      const at = x + side;
      // Level first, then a little above or below.
      for (let h = 0; h <= high; h++) {
        for (const dy of h ? [-h, h] : [0]) {
          const y = standAt(world, at, fromY + dy, 0.5, 0.5);
          if (y != null) return { x: wrapX(at), y };
        }
      }
    }
  }
  return null;
}

// ─── The creature ───────────────────────────────────────────────────────────

export function makeBramble(home, hp) {
  return {
    home: { x: wrapX(home.x), y: home.y },
    x: wrapX(home.x), y: home.y, facing: -1,
    hp, maxHp: hp,
    state: 'waking', t: 0, rest: 0, dir: -1, run: 0, gone: 0,
    hurtCd: 0, awayT: 0, over: false, turns: 0, thrown: 0, lift: 0, moving: 0,
    acorns: [],
  };
}

function go(b, state) {
  b.state = state;
  b.t = 0;
}

/** Home, asleep and whole again. */
export function sleep(b) {
  Object.assign(b, {
    x: b.home.x, y: b.home.y, hp: b.maxHp, awayT: 0, turns: 0, thrown: 0, hurtCd: 0, lift: 0, moving: 0,
  });
  b.acorns.length = 0;
  go(b, 'asleep');
}

export function wake(b) {
  if (b.state === 'asleep') go(b, 'waking');
}

export const awake = (b) => b.state !== 'asleep' && b.state !== 'beaten' && b.state !== 'gone';
export const secondHalf = (b) => b.hp <= b.maxHp / 2;

/** A blow of `dmg`: all of it on the knot, which only shows when it is stuck. */
export function strike(b, dmg) {
  if (!awake(b) || b.state === 'waking') return { dealt: 0, full: false };
  const full = b.state === 'stuck';
  const dealt = Math.min(b.hp, full ? dmg : Math.max(1, Math.round(dmg * GLANCE)));
  b.hp -= dealt;
  if (b.hp <= 0) {
    b.acorns.length = 0;
    go(b, 'beaten');
  }
  return { dealt, full };
}

/** Back where it belongs: something was built on it, or the ground went. */
function goHome(world, b) {
  const at = spotNear(world, b.home.x, b.home.y);
  if (!at) return go(b, 'gone');
  b.x = at.x;
  b.y = at.y;
  b.lift = 0;
  b.acorns.length = 0;
  go(b, b.state === 'asleep' ? 'asleep' : 'wander');
  b.rest = 1.5;
}

/** One step along, or false where it may not go. */
function move(world, b, dx, up, down) {
  const nx = b.x + dx;
  const off = wrapDeltaX(b.home.x, nx);
  // Out past its place it may only come back.
  if (Math.abs(off) > HOME_RADIUS && Math.abs(off) > Math.abs(wrapDeltaX(b.home.x, b.x))) return false;
  const y = standAt(world, nx, b.y, up, down);
  if (y == null || Math.abs(y - b.home.y) > HOME_HIGH) return false;
  b.lift += b.y - y;
  b.x = wrapX(nx);
  b.y = y;
  return true;
}

function hurt(b, env, out, dmg, kind, dir) {
  if (b.hurtCd > 0 || !env.canHurt) return false;
  b.hurtCd = HURT_GAP;
  out.push({ type: 'hurt', dmg, kind, dir });
  return true;
}

function throwAcorn(b, env, spread) {
  const p = env.player;
  const tx = p.x + spread;
  // Where it lands: the ground under him.
  const ground = surfaceIn(env.world, tx - 0.1, tx + 0.1, p.y - 1, p.y + 12) ?? p.y;
  b.acorns.push({
    x0: b.x + b.facing * 0.6, y0: b.y - 2.9, dx: wrapDeltaX(b.x + b.facing * 0.6, tx),
    tx: wrapX(tx), ty: ground, t: 0, secs: env.profile.flight, x: b.x + b.facing * 0.6, y: b.y - 2.9,
  });
}

function fly(b, env, dt, out) {
  const p = env.player;
  for (let i = b.acorns.length - 1; i >= 0; i--) {
    const a = b.acorns[i];
    a.t += dt;
    const u = Math.min(1, a.t / a.secs);
    a.x = wrapX(a.x0 + a.dx * u);
    a.y = a.y0 + (a.ty - 0.3 - a.y0) * u - 4 * ACORN_ARC * u * (1 - u);
    const hit = u > 0.4 && Math.abs(wrapDeltaX(a.x, p.x)) < p.w / 2 + 0.3 && a.y > p.y - p.h - 0.2 && a.y < p.y + 0.1;
    if (hit) hurt(b, env, out, env.profile.acorn, 'acorn', Math.sign(a.dx) || 1);
    if (hit || u >= 1 || (u > 0.15 && blocksWay(env.world, Math.floor(a.x), Math.floor(a.y)))) {
      b.acorns.splice(i, 1);
      out.push({ type: 'splat', x: a.x, y: a.y });
    }
  }
}

/** Can he be charged at from here? */
function inSight(b, env) {
  const p = env.player;
  if (Math.abs(wrapDeltaX(b.x, p.x)) > CHARGE_FROM || Math.abs(p.y - b.y) > 3.2) return false;
  return env.sees ? env.sees(b, p) : true;
}

function chooseAttack(b, env, out) {
  const p = env.player;
  const close = inSight(b, env);
  const far = secondHalf(b) && Math.abs(wrapDeltaX(b.x, p.x)) < 11 && Math.abs(p.y - b.y) < 8;
  // In the second half it throws before every other charge, and at him when a charge cannot reach.
  if (far && (!close || (b.turns % 2 === 1 && b.thrown !== b.turns))) {
    b.thrown = b.turns;
    if (!close) b.turns++;
    go(b, 'throw');
    out.push({ type: 'throw' });
  } else if (close) {
    b.turns++;
    b.dir = b.facing;
    b.run = Math.max(6, Math.min(12, Math.abs(wrapDeltaX(b.x, p.x)) + 3.5));
    b.over = false;
    go(b, 'windup');
    out.push({ type: 'windup' });
  }
}

/** Has the charge reached him? Once he is up over it, it is past him for good. */
function meets(b, env, out) {
  const p = env.player;
  const across = Math.abs(wrapDeltaX(b.x, p.x)) - p.w / 2;
  if (across >= env.profile.reach) return false;
  if (p.y <= b.y - CLEAR) {
    b.over = true;
    return false;
  }
  if (b.over || p.y - p.h >= b.y - 0.4) return false;
  return hurt(b, env, out, env.profile.charge, 'charge', b.dir);
}

function charge(b, env, dt, out) {
  const { world, profile } = env;
  let left = Math.min(profile.speed * dt, b.run);
  while (left > 1e-6) {
    const step = Math.min(0.2, left);
    left -= step;
    // It walks up half blocks and slopes, but a whole step stops it.
    if (!move(world, b, b.dir * step, STEP, 1.05)) {
      b.run = 0;
      break;
    }
    b.run -= step;
    if (meets(b, env, out)) {
      go(b, 'wander');
      b.rest = profile.rest + DAZE_SECS;
      return;
    }
  }
  if (b.run <= 1e-6) {
    go(b, 'stuck');
    out.push({ type: 'stuck' });
  }
}

/** Has he gone, or is it time to sleep? */
function left(b, env, dt) {
  const p = env.player;
  const dx = Math.abs(wrapDeltaX(b.home.x, p.x));
  const dy = Math.abs(p.y - b.home.y);
  b.awayT = dx > AWAY_X || dy > AWAY_Y ? b.awayT + dt : 0;
  return dx > GONE_X || b.awayT >= AWAY_SECS;
}

/**
 * Move the fight on by `dt`.
 * @param env {world, player, profile, canHurt, rng, sees?(b, player)}
 * @returns events: hurt, windup, charge, stuck, throw, splat, slept, gone
 */
export function stepBramble(b, env, dt) {
  const out = [];
  const { world, profile } = env;
  b.hurtCd = Math.max(0, b.hurtCd - dt);
  b.t += dt;
  b.moving = 0;
  b.lift = Math.sign(b.lift) * Math.max(0, Math.min(1.2, Math.abs(b.lift)) - 5 * dt);
  if (b.state === 'gone') return out;
  if (b.state === 'beaten') {
    if (b.t >= BEATEN_SECS) {
      go(b, 'gone');
      out.push({ type: 'gone' });
    }
    return out;
  }

  // Never inside a block, never in the air: it settles a step, or goes home.
  const y = standAt(world, b.x, b.y, 1.05, 1.05);
  if (y == null) goHome(world, b);
  else if (y !== b.y) {
    b.lift += b.y - y;
    b.y = y;
  }
  if (b.state === 'asleep' || b.state === 'gone') return out;

  if (left(b, env, dt)) {
    sleep(b);
    out.push({ type: 'slept' });
    return out;
  }
  fly(b, env, dt, out);

  const toPlayer = wrapDeltaX(b.x, env.player.x);
  const turnTo = () => { if (Math.abs(toPlayer) > 0.3) b.facing = Math.sign(toPlayer); };

  switch (b.state) {
    case 'waking':
      turnTo();
      if (b.t >= WAKE_SECS) {
        go(b, 'wander');
        b.rest = profile.rest;
      }
      break;
    case 'wander': {
      turnTo();
      // Near enough to charge from, and not on top of him.
      if (Math.abs(toPlayer) > 5.5 && move(world, b, b.facing * profile.walk * dt, 1.05, 1.05)) b.moving = profile.walk;
      b.rest -= dt;
      if (b.rest <= 0) chooseAttack(b, env, out);
      break;
    }
    case 'windup':
      if (b.t >= profile.windup) {
        go(b, 'charge');
        out.push({ type: 'charge' });
      }
      break;
    case 'charge':
      b.moving = profile.speed;
      charge(b, env, dt, out);
      break;
    case 'stuck':
      if (b.t >= profile.stuck) {
        go(b, 'wander');
        b.rest = profile.rest;
      }
      break;
    case 'throw':
      turnTo();
      if (b.t >= LET_GO && b.t - dt < LET_GO) {
        throwAcorn(b, env, (env.rng() - 0.5) * 0.8);
      }
      if (b.t >= THROW_SECS) {
        go(b, 'wander');
        b.rest = profile.rest;
      }
      break;
    default:
  }
  return out;
}

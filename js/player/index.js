import { cutDamage } from '../interact/wear.js';
import { digSeconds, getsDrop } from '../interact/digging.js';
import {
  WORLD_H, SKY_LIMIT, MAGMA_Y, GRAVITY, MOVE_SPEED, JUMP_VEL, MAX_FALL,
  COYOTE, JUMP_BUFFER, REACH, TILE,
} from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK, BLOCK_META, isPlatform, isWalkThrough, isBlockItem, isPortal, isLog } from '../content/blocks.js';
import { bodySolid, blocksWay, isTreeTrunk, collectWood, key, trunkGives, notePlacedLog } from '../world/trees.js';
export { blocksWay };
import { RIDE_W, RIDE_H, RIDE_SPEED, rideStep, deepWater } from '../entities/riding.js';
import { isFence, isGate, isTrapDoor, isBed, footOf, oakOf, inWood, woodOf } from '../content/blocks.js';
import { isTurnable, isSlopeKind, isFurnitureTurnable, autoLeft, slopeFacing } from '../interact/turn.js';
import { setTurned } from '../interact/meta.js';
import { placePortal, portalProblem } from '../interact/portals.js';
import { decorSupported, bedSpot } from '../interact/decor.js';
import { stepGrapple } from '../interact/grapple.js';
import {
  getTile, getWall, setTile, isSolid, isFixed, isClimbable, isHatchLadder, wrapX, wrapDeltaX, waterTop, bedPair,
} from '../world/index.js';
import { isShelteredAir } from '../world/shelter.js';
import { STEP, isShaped, shapeTop, shapedNear, surfaceIn, bodyFits, easeStep } from '../world/shapes.js';

/** How far the hull sits in the water, in tiles. */
export const BOAT_DRAFT = 0.2;

export function makePlayer(spawnTileX, spawnTileY) {
  return {
    // Continuous world coords in tiles (x wraps conceptually via camera)
    x: spawnTileX + 0.5,
    y: spawnTileY - 0.01,
    vx: 0,
    vy: 0,
    w: 0.55,
    h: 1.55,
    facing: 1,
    onGround: false,
    coyote: 0,
    jumpBuf: 0,
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    hunger: 100,
    maxHunger: 100,
    invuln: 0,
    anim: 0,
    mining: null, // { tx, ty, progress, need }
    placeCooldown: 0,
    fallVy: 0,
    fallDist: 0, // tiles fallen this airtime
    inBoat: false,
    spawnX: null,
    spawnY: null,
    /** Melee swing 0 = idle, >0 animating */
    attackT: 0,
    attackCd: 0,
    attackHit: false, // already applied damage this swing
    /** Set by survival each frame from difficulty + hunger */
    canSprint: true,
    sprinting: false,
    /** Creative / invincible flag (set from session difficulty) */
    godMode: false,
    /** Creative may fly (set from session) */
    canFly: false,
    /** Currently in fly mode (creative only) */
    flying: false,
    /** Double-tap jump window for fly toggle */
    _flyTapT: 0,
    /** Hold down to crouch (reduces height slightly, uses crouch sprite) */
    crouching: false,
    /** On a ladder under the player's own control, for the renderer. Not saved. */
    climbing: false,
  };
}

/**
 * Is the player walking into a single-block step they could hop onto?
 *
 * Deliberately stricter than steerClimbAndJump in systems/nav.js, which also
 * fires for two-tall walls and for "the target is above me". This one wants a
 * step exactly one tile high with two tiles of headroom, so it never triggers
 * against a wall the player could not clear anyway, and — because it needs a
 * horizontal intent — never while standing still or holding still under an
 * overhang.
 *
 * @param {number} ix horizontal intent, -1 / 0 / +1
 */
export const BOUNCE_TILES = 5;
/** How much harder the High Jump cheat pushes off: about twice as high. */
const HIGH_JUMP = 1.45;

/** His feet are on a trampoline. He is not thrown from a donkey, boat, rope or water. */
function onTrampoline(world, p, roped) {
  if (p.flying || p.ride || p.inBoat || p.swimming || roped) return false;
  const y = Math.floor(p.y + 0.05);
  if (Math.abs(p.y - y) > 0.06) return false;
  const box = playerAABB(p);
  for (let x = Math.floor(box.left + 0.001); x <= Math.floor(box.right - 0.001); x++) {
    if (getTile(world, x, y) === BLOCK.TRAMPOLINE) return true;
  }
  return false;
}

export function autoJumpStep(world, p, ix) {
  if (!ix) return false;
  const dir = Math.sign(ix);
  const ax = Math.floor(p.x + dir * 0.55);
  // p.y is the feet; the tile the body stands in is one above the ground.
  const footY = Math.floor(p.y - 0.02);
  if (p.onShape || shapedNear(world, ax, ax, footY - 1, footY)) {
    // Only a real wall is jumped: the near side of a half block or slope is walked up.
    const edge = dir > 0 ? ax : ax + 1;
    const top = surfaceIn(world, edge - (dir < 0 ? 0.05 : 0), edge + (dir > 0 ? 0.05 : 0), p.y - 1.05, p.y);
    return top != null && p.y - top > STEP && bodyFits(world, ax + 0.5, top, 0.9, p.h);
  }
  return blocksWay(world, ax, footY)          // a step, exactly one tall...
    && !isGate(getTile(world, ax, footY))     // (never a shut gate: that is opened, or jumped on purpose)
    && !blocksWay(world, ax, footY - 1)       // ...with room to stand on it...
    && !blocksWay(world, ax, footY - 2);      // ...and room for their head.
}

/**
 * Standing on furniture and wanting down: holding down, or walking at an opening
 * that his head only clears from the floor (a bed beside a doorway).
 */
function wantsOffFurniture(world, p, ix, down) {
  const cx = Math.floor(p.x);
  const footY = Math.floor(p.y - 0.02);
  if (!p.onGround || !isWalkThrough(getTile(world, cx, footY + 1))) return false;
  if (down) return true;
  if (!ix) return false;
  const ax = Math.floor(p.x + Math.sign(ix) * (p.w / 2 + 0.12));
  return blocksWay(world, ax, footY - 1) && !blocksWay(world, ax, footY) && !blocksWay(world, ax, footY + 1);
}

/** Magma burn, hp/sec before difficulty scaling. Scaled by player.hazardMul. */
const LAVA_DPS = 8;
/** Terminal sink speed in magma, tiles/sec. Falling through air is much faster. */
const LAVA_SINK = 1.1;
/** Upward swim speed in magma. Slower than water (2.2) but enough to clear a ledge. */
const LAVA_SWIM = 2.0;

export function playerAABB(p) {
  const w = p.ride ? RIDE_W : p.w;
  return {
    left: p.x - w / 2,
    right: p.x + w / 2,
    top: p.y - (p.ride ? RIDE_H : p.h),
    bottom: p.y,
  };
}

/**
 * Integrate platformer movement with wrapping tile collision.
 * @returns {{ mined: null|{tx,ty,id}, hurt: number }}
 */
export function updatePlayer(p, world, input, dt, tool = 'hand') {
  const result = { mined: null, hurt: 0, placed: false };

  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.dropT > 0) p.dropT = Math.max(0, p.dropT - dt);
  if (p.placeCooldown > 0) p.placeCooldown = Math.max(0, p.placeCooldown - dt);
  if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
  if (p.attackT > 0) p.attackT = Math.max(0, p.attackT - dt);

  // Creative fly toggle (set by session / double-tap JUMP / FLY button)
  if (!p.canFly) p.flying = false;
  if (input.flyToggle) {
    input.flyToggle = false;
    if (p.canFly) {
      p.flying = !p.flying;
      if (p.flying) {
        p.vy = 0;
        p.fallDist = 0;
        p.fallVy = 0;
        p.onGround = false;
      }
    }
  }

  // Horizontal intent
  let ix = 0;
  if (input.left) ix -= 1;
  if (input.right) ix += 1;
  if (Math.abs(input.stickX) > 0.2) ix = Math.sign(input.stickX);

  const col = Math.floor(p.x);
  const down = !!input.down || input.stickY > 0.3;
  // Climbed out of a hatch, he stands on the open door until he steps off it or goes back down.
  if (p.hatch && (down || p.flying || p.ride || p.inBoat || col !== p.hatch.x
    || Math.abs(p.y - p.hatch.y) > 0.5 || !isHatchLadder(world, col, p.hatch.y))) p.hatch = null;
  const hatch = (y) => isHatchLadder(world, col, Math.floor(y));
  const onLadder = !p.hatch && (isClimbable(world, col, Math.floor(p.y - 0.5))
    || hatch(p.y - 0.01) || (down && hatch(p.y + 0.01)));
  const wantClimb = !p.flying && !p.ride && onLadder && (input.up || input.down || Math.abs(input.stickY) > 0.3);

  p.climbing = wantClimb;

  // Crouch: hold down while grounded (not climbing / flying)
  p.crouching = !!(!p.flying && !p.ride && p.onGround && !wantClimb
    && (input.down || (input.stickY != null && input.stickY > 0.55)));
  if (!p.flying && !p.ride && wantsOffFurniture(world, p, ix, input.down || input.stickY > 0.55)) p.dropT = 0.25;
  if (p.crouching) ix *= 0.45; // slow crawl

  // Sprint: Shift / stick full deflection when canSprint (not while crouching)
  const stickMag = Math.hypot(input.stickX || 0, input.stickY || 0);
  const wantSprint = !p.crouching && !!(input.sprint || stickMag > 0.88) && ix !== 0 && !p.ride && p.canSprint !== false
    && (p.energy == null || p.energy >= 12);
  p.sprinting = wantSprint && !p.flying;
  // Fly is a bit faster than walk; sprint-in-fly even faster
  const flyMul = p.flying ? (wantSprint || input.sprint ? 2.1 : 1.55) : 1;
  const speedMul = (p.ride ? RIDE_SPEED : (p.sprinting ? 1.48 : 1) * flyMul) * (p.runBoost || 1);
  const targetVx = ix * (MOVE_SPEED * speedMul) / TILE; // tiles/sec
  const accel = p.ride ? 60 : p.flying ? 28 : (p.onGround ? 40 : 22);
  if (Math.abs(targetVx - p.vx) < accel * dt) p.vx = targetVx;
  else p.vx += Math.sign(targetVx - p.vx) * accel * dt;

  if (ix > 0.1) p.facing = 1;
  else if (ix < -0.1) p.facing = -1;

  // Auto-jump. Tap-to-walk has hopped steps since nav.js existed; driving
  // manually never did, so kids got stuck on single blocks the character
  // would have climbed on its own.
  const autoHop = !p.ride && p.autoJump !== false && !p.flying && !wantClimb && !p.crouching
    && p.onGround && autoJumpStep(world, p, ix);

  // A donkey takes a single step by itself: a small hop, not a full jump.
  if (p.ride && ix && p.onGround && !input.jump && rideStep(world, p, Math.sign(ix))) {
    p.vy = -14.4;
    p.onGround = false;
    p.coyote = 0;
  }

  // Hopping up a step by itself stays an ordinary hop with High Jump on.
  if (input.jump) p.hopOnly = false;
  else if (autoHop) p.hopOnly = true;
  const jumpVel = p.highJump && !p.hopOnly ? JUMP_VEL * HIGH_JUMP : JUMP_VEL;
  if (input.jump || autoHop) p.jumpBuf = JUMP_BUFFER;
  else p.jumpBuf = Math.max(0, p.jumpBuf - dt);

  // A new press of jump by a person, not one held down or made by tap-to-walk.
  const byHand = !!(input.jumpByHand ?? input.jump);
  let press = byHand && !p.jumpWas;
  p.jumpWas = byHand;
  let roped = false;
  if (p.grapple) {
    const how = stepGrapple(world, p, input, dt);
    roped = how === 'held';
    if (how) {
      press = false;
      p.airJumped = false;
      p.coyote = 0;
      p.jumpBuf = 0;
    }
    if (how === 'jump') { p.vy = JUMP_VEL / TILE; p.jumpWas = true; }
  }
  if (p.onGround || p.flying || p.ride || p.inBoat || p.swimming || wantClimb || roped) {
    p.airJumped = false;
    p.airY = null;
  }

  if (roped) {
    p.vx = 0;
    p.vy = 0;
    p.onGround = false;
    p.coyote = 0;
    p.jumpBuf = 0;
    p.fallDist = 0;
    p.fallVy = 0;
    p.crouching = false;
  } else if (p.flying) {
    // Free flight — no gravity. JUMP / W / stick-up = ascend, S / crouch / stick-down = descend
    let iy = 0;
    if (input.jump || input.up || input._touchFlyUp || (input.stickY != null && input.stickY < -0.28)) iy -= 1;
    if (input.down || input._touchFlyDown || (input.stickY != null && input.stickY > 0.28)) iy += 1;
    const flySpeed = (MOVE_SPEED * (input.sprint ? 1.9 : 1.35)) / TILE;
    const targetVy = iy * flySpeed;
    p.vy += (targetVy - p.vy) * Math.min(1, dt * 10);
    p.onGround = false;
    p.fallDist = 0;
    p.fallVy = 0;
    p.coyote = 0;
    p.jumpBuf = 0;
  } else if (wantClimb) {
    p.vy = 0;
    let iy = 0;
    if (input.up || input.stickY < -0.3) iy = -1;
    if (input.down || input.stickY > 0.3) iy = 1;
    p.vy = iy * (MOVE_SPEED * 0.7) / TILE;
    if (p.jumpBuf > 0 && !input.down) {
      p.vy = jumpVel / TILE;
      p.jumpBuf = 0;
      p.onGround = false;
      p.climbing = false;
    }
  } else {
    // Buoyancy. The swim stroke is applied at the end of a frame, so full
    // gravity at the start of the next one ate most of it before the player
    // actually moved — rising was under a tile per second and felt like the
    // stroke did nothing at all.
    const grav = p.swimming ? GRAVITY * 0.25 : GRAVITY;
    p.vy += (grav / TILE) * dt;
    if (p.vy > MAX_FALL / TILE) p.vy = MAX_FALL / TILE;

    if (p.onGround) p.coyote = COYOTE;
    else p.coyote = Math.max(0, p.coyote - dt);

    if (p.jumpBuf > 0 && p.coyote > 0) {
      p.vy = jumpVel / TILE;
      p.jumpBuf = 0;
      p.coyote = 0;
      p.onGround = false;
    } else if (press && !p.airJumped && !p.onGround && !p.ride && !p.inBoat && !p.swimming
        && p.worn && p.worn[3] && p.worn[3].id === 'cloud_boots') {
      p.vy = jumpVel / TILE;
      p.airJumped = true;
      // Only what he drops below this spot counts, or two jumps on flat grass would hurt.
      p.airY = p.y;
      p.jumpBuf = 0;
      p.fallDist = 0;
      p.fallVy = 0;
      result.puff = true;
    }
  }

  // Wood he is already inside (a trunk that just stopped being a tree) must
  // not shove him about: he walks or jumps out of it.
  const inside = woodAround(p, world);

  // A donkey stops at the edge of deep water.
  if (p.ride && p.vx && deepWater(world, p.x + p.vx * dt + Math.sign(p.vx) * RIDE_W / 2, p.y)) p.vx = 0;

  // Climbing through a hatch he is drawn into its middle, clear of the floor around it.
  if (wantClimb && !ix && [p.y + 0.01, p.y - 1, p.y - p.h - 0.2].some(hatch)) {
    const room = Math.max(0, 0.5 - p.w / 2 - 0.01);
    const to = Math.floor(p.x) + 0.5 + Math.max(-room, Math.min(room, p.x - Math.floor(p.x) - 0.5));
    p.x += Math.max(-4 * dt, Math.min(4 * dt, to - p.x));
  }

  // Move X with collision
  const stoodOn = p.y;
  p.x += p.vx * dt;
  // Keep x in a comfortable numeric range while preserving wrap equivalence
  if (p.x < 0) p.x += WORLD_W;
  if (p.x >= WORLD_W) p.x -= WORLD_W;
  if (!roped) resolveAxis(p, world, 'x', inside);

  // Move Y — track peak fall speed and distance for damage
  if (!p.flying && p.vy > 0) {
    if (p.vy > p.fallVy) p.fallVy = p.vy;
    p.fallDist = p.airY != null ? Math.max(0, p.y + p.vy * dt - p.airY) : (p.fallDist || 0) + p.vy * dt;
  }
  p.y += p.vy * dt;
  const wasGround = p.onGround;
  if (!p.flying) p.onGround = false;
  if (!roped) resolveAxis(p, world, 'y', inside);

  // A player buried in solid rock cannot be resolved by overlap: every side is
  // blocked, and the smaller number happens to point down, so the collision
  // step pushed them a little deeper every frame until they reached the magma
  // at the bottom of the world. Flying into the ground is how you get buried;
  // stopping the flight is when the sinking starts. Lift them out instead.
  if (!p.flying && !roped && ejectFromSolid(p, world, inside)) {
    p.fallDist = 0;
    p.fallVy = 0;
  }
  // The top of the ladder through an open hatch: he is out, and stays out.
  const lip = Math.round(p.y);
  if (p.climbing && p.vy < 0 && p.y - lip < 0.12 && hatch(lip) && !isClimbable(world, col, lip - 1)) {
    p.hatch = { x: col, y: lip };
    p.climbing = false;
    p.vy = 0;
  }
  if (p.hatch) {
    if (p.vy < 0) p.hatch = null; // jumped
    else {
      p.y = p.hatch.y;
      p.vy = 0;
      p.onGround = true;
    }
  }
  // Walking down a slope or off a half block: follow the ground, do not hop.
  if (!p.flying && !roped && wasGround && !p.onGround && p.vy >= 0 && !p.inBoat) followDown(p, world);
  if (!roped) noteShape(p, world, stoodOn, wasGround, dt);
  // Landing while flying: stay flying (hover) unless they toggled off
  if (p.flying) {
    p.onGround = false;
    p.fallVy = 0;
    p.fallDist = 0;
  } else if (p.onGround && !wasGround && !onTrampoline(world, p, roped)) {
    // Fall damage only after a real drop (~4+ tiles). 1–3 block hops are free.
    const dist = p.fallDist || 0;
    // Coming down from a bounce is free too, even off to the side.
    let safeDist = p.ride ? 6 : p.bounced ? BOUNCE_TILES + 2 : 3.75; // tiles free-fall before hurt
    if (p.highJump) safeDist = Math.max(safeDist, BOUNCE_TILES + 3);
    if (!p.godMode && !p.safe && !p.noFall && !p.softLand && dist > safeDist && p.invuln <= 0) {
      const dmg = Math.floor((dist - safeDist) * (p.ride ? 2.5 : 5));
      if (dmg > 0) {
        p.hp -= cutDamage(p.worn, Math.min(40, dmg)); // cap single hits
        p.invuln = 0.55;
        result.hurt = dmg;
        result.fall = true;
      }
    }
    p.fallVy = 0;
    p.fallDist = 0;
  }
  if (p.onGround) {
    p.fallVy = 0;
    p.fallDist = 0;
    p.bounced = false;
    p.softLand = false;
    // Holding down stands still on it.
    if (!(input.down || input.stickY > 0.55) && onTrampoline(world, p, roped)) {
      p.vy = -Math.sqrt(2 * (GRAVITY / TILE) * (BOUNCE_TILES + 0.2));
      p.onGround = false;
      p.coyote = 0;
      p.airJumped = false;
      p.bounced = true;
      result.bounce = true;
    }
  }

  // Sky limit — soft clamp
  if (p.y - p.h < SKY_LIMIT) {
    p.y = SKY_LIMIT + p.h;
    if (p.vy < 0) p.vy = 0;
  }
  // Magma / bottom
  if (p.y > WORLD_H - 1.2) {
    p.y = WORLD_H - 1.2;
    p.vy = Math.min(0, p.vy);
  }

  // Hazards
  const feet = getTile(world, Math.floor(p.x), Math.floor(p.y - 0.05));
  const body = getTile(world, Math.floor(p.x), Math.floor(p.y - p.h * 0.5));
  // The tile you are floating *on*. Bobbing at the surface of a magma pool
  // puts your feet exactly level with an adjacent ledge — a hair too low to
  // step onto, and too high to still count as submerged, so without this the
  // swim stroke cuts out at the surface and you can never climb out.
  const underfoot = getTile(world, Math.floor(p.x), Math.floor(p.y + 0.05));
  if ((BLOCK_META[feet] && BLOCK_META[feet].hazard) || (BLOCK_META[body] && BLOCK_META[body].hazard)) {
    // This branch was unreachable until magma stopped being solid: collision
    // always pushed the player out before it ran, so magma did nothing at all.
    // Waking it up needed two changes. The bounce is gone — it fought the
    // sinking magma is now supposed to allow, throwing the player up and down
    // instead of letting them swim. And 18 points every 0.8s made a four-deep
    // pool unsurvivable, so it burns continuously at a rate you can escape.
    if (!p.godMode && !p.safe) {
      const mul = p.hazardMul == null ? 1 : p.hazardMul;
      p.hp -= LAVA_DPS * mul * dt;
      // Block idle regen while burning. On Easy the burn is 2.8 hp/s and
      // survival regen is 3 hp/s, so standing still in magma healed faster
      // than it hurt and the player was simply immortal in it.
      p.burning = 0.75;
      p.burnFxT = (p.burnFxT || 0) - dt;
      if (mul > 0 && p.burnFxT <= 0) {
        p.burnFxT = 0.5;
        result.hurt = LAVA_DPS * mul * 0.5;
      }
    }
  }

  // Water / boat
  // Swim state for the renderer. Wading through a shallow puddle with your
  // feet wet is not swimming — that needs the chest under, or your feet under
  // with no ground beneath you. Kept separate from the physics branches below
  // because those also fire while standing in ankle-deep water.
  p.swimming = 0;
  if (!p.inBoat && !p.ride) {
    const liquid = (t) => t === BLOCK.WATER || t === BLOCK.LAVA;
    if (liquid(body)) p.swimming = body === BLOCK.LAVA ? 2 : 1;
    else if (liquid(feet) && !p.onGround) p.swimming = feet === BLOCK.LAVA ? 2 : 1;
  }

  // Water two or more deep breaks a fall. A one-deep puddle does not.
  if (!p.inBoat && deepAt(world, p.x, p.y)) {
    p.fallDist = 0;
    p.fallVy = 0;
    p.airY = null;
  }

  if (p.inBoat) {
    // Fast horizontal on water
    const targetBoat = ix * (MOVE_SPEED * 1.35) / TILE;
    p.vx += (targetBoat - p.vx) * Math.min(1, dt * 6);
    // Float: head for the surface, cancelling the gravity the next frame adds.
    const top = waterTop(world, p.x, p.y) ?? waterTop(world, p.x, p.y - p.h * 0.5);
    if (top != null) {
      const lift = (top + BOAT_DRAFT - p.y) * 8;
      p.vy = Math.max(-4, Math.min(3, lift)) - (GRAVITY / TILE) * dt;
    }
    if (feet !== BLOCK.WATER && body !== BLOCK.WATER) {
      // Beached
      p.vy = 0;
      if (p.onGround) p.inBoat = false; // leave boat on shore — recovered in game loop
    }
    if (input.jump || input.up) p.vy = -2.5;
  } else if (p.ride && feet === BLOCK.WATER) {
    p.vx *= 0.92; // wading
  } else if (!p.ride && (feet === BLOCK.WATER || body === BLOCK.WATER || underfoot === BLOCK.WATER)) {
    // `underfoot` matters for the same reason it does in magma: bobbing at the
    // surface puts your feet level with an adjacent ledge — a hair too low to
    // step onto, and too high to still count as being in the water. Without it
    // the stroke cuts out exactly where you need it and you can never get out.
    p.vx *= 0.92;
    if (p.vy > 1.5) p.vy *= 0.85;
    if (input.jump || input.up) p.vy = Math.min(p.vy, -2.2);
  } else if (feet === BLOCK.LAVA || body === BLOCK.LAVA || underfoot === BLOCK.LAVA) {
    // Magma is thick. You sink slowly rather than fall, and you can swim back
    // out under your own power — including up onto a one-block ledge, which is
    // what stops a fall into the slab being a dead end.
    p.vx *= 0.80;
    if (p.vy > LAVA_SINK) p.vy = LAVA_SINK;
    if (input.jump || input.up) p.vy = Math.min(p.vy, -LAVA_SWIM);
  }

  // Mining (creative: near-instant break)
  if (input.mineTx != null && input.mineTy != null) {
    const tx = input.mineTx;
    const ty = input.mineTy;
    const dist = Math.hypot(wrapDeltaX(p.x, tx + 0.5), (p.y - p.h * 0.5) - (ty + 0.5));
    if (dist <= (p.reach || REACH)) {
      const id = getTile(world, tx, ty);
      const meta = BLOCK_META[id];
      // Creative can break almost anything except bedrock/magma
      const mineable = meta && meta.mine > 0 && id !== BLOCK.AIR && !isFixed(world, tx, ty)
        && (p.godMode ? meta.mine < 99 : meta.mine < 50);
      if (mineable) {
        // Keep a short minimum so dig animation always has a beat to read
        const need = p.godMode ? 0.16 : p.fastDig ? 0.12 : digSeconds(tool, id);
        // Changing tool starts again, so time and drop are always the same tool's.
        if (!p.mining || p.mining.tx !== wrapX(tx) || p.mining.ty !== ty || p.mining.tool !== tool) {
          const weak = !p.godMode && !getsDrop(tool, id);
          p.mining = { tx: wrapX(tx), ty, progress: 0, need, tool, weak };
          if (weak) result.weak = id;
        }
        p.mining.progress += dt;
        // Face the block being mined (look left/right toward it)
        const aimDx = wrapDeltaX(p.x, p.mining.tx + 0.5);
        if (Math.abs(aimDx) > 0.12) {
          p.facing = aimDx > 0 ? 1 : -1;
        }
        if (p.mining.progress >= p.mining.need) {
          const { weak } = p.mining;
          // Asked while the tree still stands.
          const tree = isLog(id) ? trunkGives(world, wrapX(tx), ty) : null;
          // Asked while both halves of a bed are still there.
          const bed = bedPair(world, tx, ty);
          setTile(world, tx, ty, BLOCK.AIR);
          result.mined = { tx: wrapX(tx), ty, id, drop: weak ? null : meta.drops, weak, tree, bed };
          p.mining = null;
        }
      } else {
        p.mining = null;
      }
    } else {
      p.mining = null;
    }
  } else {
    p.mining = null;
  }

  // Energy drain slowly while moving (creative keeps full energy)
  if (!p.godMode) {
    const moving = Math.abs(p.vx) > 0.1 || Math.abs(p.vy) > 0.5;
    if (moving) p.energy = Math.max(0, p.energy - dt * (p.sprinting ? 2.4 : 1.2));
    else p.energy = Math.min(p.maxEnergy, p.energy + dt * 4);
  } else {
    p.energy = p.maxEnergy;
  }

  // Walk cycle: ~10 frames/sec while moving (4-frame loop ≈ 2.5 cycles/sec)
  // Idle/air: slow phase for subtle motion only
  if (p.onGround && Math.abs(p.vx) > 0.25 && !p.crouching) {
    p.anim += dt * 10;
  } else if (p.swimming) {
    // Strokes are slower than a walk cycle, and magma is thicker than water.
    p.anim += dt * (p.swimming === 2 ? 3.5 : 6);
  } else {
    p.anim += dt * 2;
  }
  return result;
}

/** Is he in water two or more deep, or floating on top of it? */
function deepAt(world, x, y) {
  const wet = (row) => getTile(world, Math.floor(x), row) === BLOCK.WATER;
  const feet = Math.floor(y - 0.05);
  const under = Math.floor(y + 0.05);
  return (wet(feet) && (wet(feet - 1) || wet(feet + 1))) || (wet(under) && wet(under + 1));
}

/**
 * Lift a player who is completely inside solid tiles up to the nearest space
 * tall enough to stand in. Returns true if they were moved.
 *
 * This is the case overlap resolution cannot answer. It is only reachable by
 * getting inside terrain in the first place — flying down through the ground —
 * so it should be rare, and doing nothing is not an option: the alternative is
 * sinking through the world.
 */
export function ejectFromSolid(p, world, inside) {
  const cx = Math.floor(p.x);
  const feetY = Math.floor(p.y - 0.05);
  const headY = Math.floor(p.y - p.h + 0.05);
  // Furniture never holds him: stacked pieces must not lift him on top.
  const stuck = (y) => blocksWay(world, cx, y) && !isShaped(getTile(world, cx, y))
    && !(inside && inside.has(key(cx, y)));
  if (!stuck(feetY) || !stuck(headY)) return false;

  // Scan up for two clear tiles — one to stand in, one for the head.
  for (let y = headY; y >= 1; y--) {
    if (bodySolid(world, cx, y) || bodySolid(world, cx, y - 1)) continue;
    p.y = y + 1;
    p.vy = 0;
    p.onGround = false;
    return true;
  }
  return false;
}

/** Wood his body overlaps, and all the wood joined to it, by "x,y". */
function woodAround(p, world) {
  const box = playerAABB(p);
  let found = null;
  for (let ty = Math.floor(box.top + 0.02); ty <= Math.floor(box.bottom - 0.02); ty++) {
    for (let tx = Math.floor(box.left + 0.02); tx <= Math.floor(box.right - 0.02); tx++) {
      if (!isLog(getTile(world, tx, ty)) || isTreeTrunk(world, tx, ty)) continue;
      if (!found) found = new Set();
      if (found.has(key(tx, ty))) continue;
      for (const t of collectWood(world, tx, ty).tiles) found.add(key(t.tx, t.ty));
    }
  }
  return found;
}

function followDown(p, world) {
  const box = playerAABB(p);
  if (!p.onShape && !shapedNear(world, box.left, box.right, box.bottom, box.bottom + STEP)) return;
  const top = surfaceIn(world, box.left, box.right, box.bottom - 0.001, box.bottom + STEP);
  if (top == null || !bodyFits(world, p.x, top, box.right - box.left, p.ride ? RIDE_H : p.h)) return;
  p.y = top;
  p.vy = 0;
  p.onGround = true;
}

/**
 * Remember whether he stands on a shape, and draw a half step as a quick rise
 * or fall rather than a jolt: `lift` is added to where he is drawn.
 */
function noteShape(p, world, before, wasGround, dt) {
  const box = playerAABB(p);
  const on = p.onGround && shapedNear(world, box.left, box.right, box.bottom - 0.01, box.bottom + 0.01);
  if (wasGround && p.onGround && (on || p.onShape)) easeStep(p, before, dt);
  else if (p.lift) easeStep(p, p.y, dt);
  if (on || p.onShape) p.onShape = !!on;
}

/** Lift the feet onto a low edge (half block, slope) before walls push back. */
function stepUp(p, world, box) {
  const top = surfaceIn(world, box.left, box.right, box.bottom - STEP, box.bottom - 0.001, !!p.onShape);
  if (top == null || !bodyFits(world, p.x, top, box.right - box.left, p.ride ? RIDE_H : p.h)) return;
  p.y = top;
  const b = playerAABB(p);
  box.top = b.top;
  box.bottom = b.bottom;
}

export function resolveAxis(p, world, axis, inside, wallsOnly) {
  const box = playerAABB(p);
  if (axis === 'x' && !wallsOnly && (p.onShape || shapedNear(world, box.left, box.right, box.top, box.bottom))) {
    // Real walls push back first; then the feet can be set on the low edge.
    resolveAxis(p, world, axis, inside, true);
    Object.assign(box, playerAABB(p));
    stepUp(p, world, box);
  }
  const minTX = Math.floor(box.left);
  const maxTX = Math.floor(box.right);
  const minTY = Math.floor(box.top);
  const maxTY = Math.floor(box.bottom - 0.001);

  for (let ty = minTY; ty <= maxTY; ty++) {
    for (let txi = minTX; txi <= maxTX; txi++) {
      const tx = txi;
      const tid = getTile(world, tx, ty);
      // Furniture collides the same way a platform does: you land on top of it,
      // but it never stops you walking past. A bed beside a doorway should not
      // be a wall.
      const isPlat = (isPlatform(tid) || isWalkThrough(tid)) && !(p.ride && isFence(tid));
      if (!bodySolid(world, tx, ty) && !isPlat) continue;
      if (inside && inside.has(key(tx, ty))) continue;

      const rel = nearestTileX(p.x, tx);
      let tl = rel;
      let tr = rel + 1;
      // Sideways, feet at or above the low tread meet only the riser, not the whole tile.
      if (axis === 'x' && BLOCK_META[tid]?.steps && box.bottom <= ty + 0.502) {
        if (BLOCK_META[tid].shape === 'up') tl += 0.5;
        else tr -= 0.5;
      }
      // A half block or slope is only as tall as its floor under him.
      const tt = isShaped(tid) ? shapeTop(tid, rel, ty, box.left, box.right) ?? ty + 1 : ty;
      const tb = ty + 1;

      if (box.right <= tl || box.left >= tr || box.bottom <= tt || box.top >= tb) continue;
      if (wallsOnly && (isPlat || box.bottom - tt <= STEP)) continue;
      // A hair's depth into a slope is the floor, not a wall.
      if (axis === 'x' && isShaped(tid) && box.bottom - tt <= 0.002) continue;

      // One-way platforms: only collide when falling onto top
      if (isPlat) {
        if (axis !== 'y') continue;
        if (p.dropT > 0 && isWalkThrough(tid)) continue;
        if (p.vy < 0) continue; // jumping up through
        if (box.bottom - p.vy * 0.02 > tt + 0.35) continue; // already deep inside
        // only land on top surface
        const overlapT = box.bottom - tt;
        if (overlapT > 0 && overlapT < 0.55 && p.vy >= 0) {
          p.y -= overlapT;
          p.vy = 0;
          p.onGround = true;
          const b2 = playerAABB(p);
          box.left = b2.left; box.right = b2.right; box.top = b2.top; box.bottom = b2.bottom;
        }
        continue;
      }

      if (axis === 'x') {
        const overlapL = box.right - tl;
        const overlapR = tr - box.left;
        if (overlapL < overlapR) {
          p.x -= overlapL;
          p.vx = Math.min(0, p.vx);
        } else {
          p.x += overlapR;
          p.vx = Math.max(0, p.vx);
        }
      } else {
        const overlapT = box.bottom - tt;
        const overlapB = tb - box.top;
        if (overlapT < overlapB) {
          p.y -= overlapT;
          p.vy = Math.min(0, p.vy);
          p.onGround = true;
        } else {
          p.y += overlapB;
          p.vy = Math.max(0, p.vy);
        }
      }
      const b2 = playerAABB(p);
      box.left = b2.left;
      box.right = b2.right;
      box.top = b2.top;
      box.bottom = b2.bottom;
    }
  }
}

/** Tile world-x as continuous coordinate nearest to playerX. */
export function nearestTileX(playerX, tileX) {
  const base = wrapX(tileX);
  // candidates: base + k*WORLD_W
  let best = base;
  let bestD = Infinity;
  for (let k = -1; k <= 1; k++) {
    const c = base + k * WORLD_W;
    // compare center
    const d = Math.abs((c + 0.5) - playerX);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  // Also handle player near 0 with tile near WORLD_W
  const c2 = base - WORLD_W;
  if (Math.abs((c2 + 0.5) - playerX) < bestD) best = c2;
  const c3 = base + WORLD_W;
  if (Math.abs((c3 + 0.5) - playerX) < bestD) best = c3;
  return best;
}

/**
 * When the player taps a solid block with an attachable item (torch, ladder, campfire),
 * place into the adjacent empty cell on the face toward the player.
 * @returns {{tx:number,ty:number,solidTx:number,solidTy:number}|null}
 */
export function adjacentPlaceCell(p, world, solidTx, solidTy) {
  const scx = nearestTileX(p.x, solidTx) + 0.5;
  const scy = solidTy + 0.5;
  const pcy = p.y - p.h * 0.5;
  const dx = p.x - scx;
  const dy = pcy - scy;

  // Prefer dominant axis (face the player is looking at), then other sides
  const order = Math.abs(dx) >= Math.abs(dy)
    ? [
        { tx: solidTx + (dx >= 0 ? 1 : -1), ty: solidTy },
        { tx: solidTx, ty: solidTy + (dy >= 0 ? 1 : -1) },
        { tx: solidTx, ty: solidTy + (dy >= 0 ? -1 : 1) },
        { tx: solidTx + (dx >= 0 ? -1 : 1), ty: solidTy },
      ]
    : [
        { tx: solidTx, ty: solidTy + (dy >= 0 ? 1 : -1) },
        { tx: solidTx + (dx >= 0 ? 1 : -1), ty: solidTy },
        { tx: solidTx + (dx >= 0 ? -1 : 1), ty: solidTy },
        { tx: solidTx, ty: solidTy + (dy >= 0 ? -1 : 1) },
      ];

  for (const c of order) {
    if (c.ty < SKY_LIMIT || c.ty >= MAGMA_Y) continue;
    const t = getTile(world, c.tx, c.ty);
    if (t !== BLOCK.AIR && t !== BLOCK.WATER) continue;
    const dist = Math.hypot(wrapDeltaX(p.x, c.tx + 0.5), pcy - (c.ty + 0.5));
    if (dist > (p.reach || REACH)) continue;
    return { tx: c.tx, ty: c.ty, solidTx, solidTy };
  }
  return null;
}

/** Things stand on a whole top, not on a half block or a slope. */
const flatTop = (world, x, y) => isSolid(world, x, y) && !isShaped(getTile(world, x, y));

/**
 * Which face a torch is mounted on.
 * @returns {'floor'|'ceil'|'left'|'right'|'wall'}
 */
export function resolveTorchAttach(world, placeTx, placeTy, solidTx, solidTy) {
  if (solidTx != null && solidTy != null) {
    const dx = wrapDeltaX(solidTx + 0.5, placeTx + 0.5); // solid → torch
    const dy = placeTy - solidTy;
    if (Math.abs(dx) >= Math.abs(dy)) {
      // solid left of torch → mount on left wall
      return dx > 0 ? 'left' : 'right';
    }
    // solid above torch → hanging from ceiling
    return dy > 0 ? 'ceil' : 'floor';
  }
  // Infer from neighbors (prefer walls so standing next to a wall looks mounted)
  if (isSolid(world, placeTx - 1, placeTy)) return 'left';
  if (isSolid(world, placeTx + 1, placeTy)) return 'right';
  if (flatTop(world, placeTx, placeTy + 1) || isPlatform(getTile(world, placeTx, placeTy + 1))) {
    return 'floor';
  }
  if (isSolid(world, placeTx, placeTy - 1)) return 'ceil';
  return getWall(world, placeTx, placeTy) ? 'wall' : 'floor';
}

function hasHangSupport(world, tx, ty) {
  // Ceiling / underside of block or platform above
  return isSolid(world, tx, ty - 1) || isPlatform(getTile(world, tx, ty - 1));
}

function hasFloorSupport(world, tx, ty) {
  return flatTop(world, tx, ty + 1) || isPlatform(getTile(world, tx, ty + 1));
}

/**
 * Lanterns hang from something above, or sit on the floor.
 * Prefer hang when both possible (especially when attaching under a solid).
 * @returns {'hang'|'floor'|null} null = no valid support
 */
export function resolveLanternMode(world, placeTx, placeTy, solidTx, solidTy) {
  const hang = hasHangSupport(world, placeTx, placeTy);
  const floor = hasFloorSupport(world, placeTx, placeTy);
  if (solidTx != null && solidTy != null) {
    const dy = placeTy - solidTy;
    // Placed under the solid we tapped → hang
    if (dy > 0 && hang) return 'hang';
    // Placed on top of solid → floor
    if (dy < 0 && floor) return 'floor';
  }
  if (hang && floor) return 'hang'; // prefer hanging
  if (hang) return 'hang';
  if (floor) return 'floor';
  return null;
}

/** Non-solid attachables: tap a solid face to place against it (torch, ladder, campfire). */
export function isAttachableBlock(blockId) {
  const meta = BLOCK_META[blockId];
  if (!meta || meta.solid || isPortal(blockId)) return false;
  // Signs mount like a torch does: tap the wall you want it on and it goes on
  // the face toward you, so "above the door" and "on this wall" both work.
  return !!(meta.light || meta.climb || meta.mount
    || blockId === BLOCK.CAMPFIRE || oakOf(blockId) === BLOCK.SIGN);
}

/**
 * Try to place a block. On success returns { tx, ty } of the cell written.
 * Tap solid wall with torch/ladder/campfire → places on the face toward the player.
 * With `dry` nothing is written: it returns { cells: [[x, y, id]] } it would write.
 */
export function tryPlace(p, world, tx, ty, blockId, turn, dry) {
  if (!dry && p.placeCooldown > 0) return false;
  if (!isBlockItem(blockId)) return false;
  if (blockId === BLOCK.LAVA || blockId === BLOCK.BEDROCK || blockId === BLOCK.WATER) return false;
  ty = Math.floor(ty);
  tx = Math.floor(tx);
  if (ty < SKY_LIMIT || ty >= MAGMA_Y) return false;

  // A portal is six cells that walk through, with rules of its own.
  if (blockId === BLOCK.PORTAL) {
    if (Math.hypot(wrapDeltaX(p.x, tx + 0.5), (p.y - p.h * 0.5) - (ty + 0.5)) > (p.reach || REACH)) return false;
    // A portal is walked through, so it is in nobody's way.
    if (dry) return portalProblem(world, tx, ty) ? false : { cells: [] };
    const at = placePortal(world, tx, ty);
    if (!at) return false;
    p.placeCooldown = 0.12;
    return { tx: at.x, ty: at.y };
  }

  const meta = BLOCK_META[blockId];
  let placeTx = tx;
  let placeTy = ty;
  let cur = getTile(world, placeTx, placeTy);
  let solidTx = null;
  let solidTy = null;

  // A vine tapped onto a ceiling or another vine grows from the bottom of it.
  if (blockId === BLOCK.VINE && cur !== BLOCK.AIR && cur !== BLOCK.WATER) {
    if (cur !== BLOCK.VINE) placeTy++;
    while (getTile(world, placeTx, placeTy) === BLOCK.VINE) placeTy++;
    cur = getTile(world, placeTx, placeTy);
  }

  // Tap solid/occupied: attachables go on the face toward the player
  if (cur !== BLOCK.AIR && cur !== BLOCK.WATER) {
    if (!isAttachableBlock(blockId)) return false;
    const adj = adjacentPlaceCell(p, world, placeTx, placeTy);
    if (!adj) return false;
    solidTx = adj.solidTx;
    solidTy = adj.solidTy;
    placeTx = adj.tx;
    placeTy = adj.ty;
    cur = getTile(world, placeTx, placeTy);
  }

  if (cur !== BLOCK.AIR && cur !== BLOCK.WATER) return false;

  const dist = Math.hypot(wrapDeltaX(p.x, placeTx + 0.5), (p.y - p.h * 0.5) - (placeTy + 0.5));
  if (dist > (p.reach || REACH)) return false;

  // Don't place inside the player. Things he walks straight past are fine there.
  const rel = nearestTileX(p.x, placeTx);
  const box = playerAABB(p);
  if (!((meta.decor || meta.thin) && !meta.solid) && box.right > rel && box.left < rel + 1 && box.bottom > placeTy && box.top < placeTy + 1) return false;

  // A bed is two tiles wide, with floor under both.
  if (isBed(blockId)) {
    const at = bedSpot(world, placeTx, placeTy, turn, p.facing, box);
    if (!at) return false;
    if (dry) return { cells: [[at.x, placeTy, blockId], [at.fx, placeTy, footOf(blockId)]] };
    setTile(world, at.x, placeTy, blockId);
    setTile(world, at.fx, placeTy, footOf(blockId));
    if (world.meta) for (const x of [at.x, at.fx]) setTurned(world.meta, x, placeTy, at.left);
    p.placeCooldown = 0.12;
    return { tx: at.x, ty: placeTy };
  }

  // Full blocks need a neighbor; attachables need support too (no floating mid-air torches)
  const skipSupport = meta && meta.platform;
  let lanternMode = null;
  if (meta.thin) {
    if (!decorSupported(world, blockId, placeTx, placeTy)) return false;
  } else if (blockId === BLOCK.LANTERN) {
    // Lanterns only hang from above or rest on a floor — not free-floating on walls alone
    lanternMode = resolveLanternMode(world, placeTx, placeTy, solidTx, solidTy);
    if (!lanternMode) return false;
  } else if (!skipSupport) {
    let hasSupport =
      isSolid(world, placeTx - 1, placeTy) ||
      isSolid(world, placeTx + 1, placeTy) ||
      isSolid(world, placeTx, placeTy - 1) ||
      (isAttachableBlock(blockId) ? flatTop : isSolid)(world, placeTx, placeTy + 1) ||
      isPlatform(getTile(world, placeTx, placeTy + 1)) ||
      // Stack ladders vertically (climb shafts)
      (oakOf(blockId) === BLOCK.LADDER && (
        oakOf(getTile(world, placeTx, placeTy - 1)) === BLOCK.LADDER ||
        oakOf(getTile(world, placeTx, placeTy + 1)) === BLOCK.LADDER
      ));
    // Cave "back wall" is visual only (air) — ladders may mount anywhere underground/sheltered.
    if (!hasSupport && oakOf(blockId) === BLOCK.LADDER
        && isShelteredAir(world, wrapX(placeTx), placeTy)) {
      hasSupport = true;
    }
    // Things that hang can hang on a wall the player built.
    if (!hasSupport && (oakOf(blockId) === BLOCK.LADDER || blockId === BLOCK.TORCH || oakOf(blockId) === BLOCK.SIGN)
        && getWall(world, placeTx, placeTy)) {
      hasSupport = true;
    }
    // A hatch hangs from a side or a ladder, never from the floor or ceiling alone.
    if (isTrapDoor(blockId)) {
      hasSupport = [-1, 1].some(d => isSolid(world, placeTx + d, placeTy) || isTrapDoor(getTile(world, placeTx + d, placeTy)))
        || [-1, 1].some(d => oakOf(getTile(world, placeTx, placeTy + d)) === BLOCK.LADDER);
    }
    if (!hasSupport) return false;
  }

  // A door is two tiles tall, so it needs headroom and writes both halves. The
  // tap always lands on the bottom half — that is where a child aims.
  if (oakOf(blockId) === BLOCK.DOOR) {
    const above = getTile(world, placeTx, placeTy - 1);
    if (above !== BLOCK.AIR && above !== BLOCK.WATER) return false;
    if (placeTy - 1 < SKY_LIMIT) return false;
    // Don't place the upper half inside the player either.
    const relD = nearestTileX(p.x, placeTx);
    const boxD = playerAABB(p);
    if (boxD.right > relD && boxD.left < relD + 1
        && boxD.bottom > placeTy - 1 && boxD.top < placeTy) return false;
    const top = inWood(BLOCK.DOOR_TOP, woodOf(blockId));
    if (dry) return { cells: [[placeTx, placeTy, blockId], [placeTx, placeTy - 1, top]] };
    setTile(world, placeTx, placeTy, blockId);
    setTile(world, placeTx, placeTy - 1, top);
    p.placeCooldown = 0.12;
    return { tx: wrapX(placeTx), ty: placeTy };
  }

  // A lamp post is two tiles tall, like a door.
  if (blockId === BLOCK.LAMP_POST) {
    const above = getTile(world, placeTx, placeTy - 1);
    if ((above !== BLOCK.AIR && above !== BLOCK.WATER) || placeTy - 1 < SKY_LIMIT) return false;
    if (dry) return { cells: [[placeTx, placeTy, blockId], [placeTx, placeTy - 1, BLOCK.LAMP_TOP]] };
    setTile(world, placeTx, placeTy - 1, BLOCK.LAMP_TOP);
  }

  // `turn` is the way he chose with Turn; without one it is worked out here.
  const left = isTurnable(blockId) && (turn ?? autoLeft(world, blockId, placeTx, placeTy, p.facing));
  const id = isSlopeKind(blockId) ? slopeFacing(blockId, left) : blockId;
  if (dry) return { cells: [[placeTx, placeTy, id]] };
  setTile(world, placeTx, placeTy, id);
  if (blockId === BLOCK.WOOD) notePlacedLog(world, placeTx, placeTy);
  // It hangs open on the side away from him: the left one when he faces left.
  if (isTrapDoor(blockId) && world.meta) setTurned(world.meta, wrapX(placeTx), placeTy, p.facing < 0);
  if (isFurnitureTurnable(blockId) && world.meta) setTurned(world.meta, wrapX(placeTx), placeTy, left);
  p.placeCooldown = 0.12;
  const out = { tx: wrapX(placeTx), ty: placeTy };
  if (blockId === BLOCK.TORCH) {
    out.attach = resolveTorchAttach(world, placeTx, placeTy, solidTx, solidTy);
  }
  if (blockId === BLOCK.LANTERN) {
    out.attach = lanternMode;
  }
  return out;
}

/** Two clear tiles to stand in, with his feet at `y`. */
function roomToWake(world, x, y) {
  return [y - 1, y - 2].every(cy => !blocksWay(world, x, cy) && getTile(world, x, cy) !== BLOCK.LAVA);
}

export function findSpawn(world, player) {
  if (player && player.spawnX != null && player.spawnY != null) {
    const sx = wrapX(player.spawnX);
    let sy = player.spawnY | 0;
    // Validate bed still nearby
    let ok = false;
    for (let dy = -2; dy <= 2 && !ok; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (isBed(getTile(world, sx + dx, sy + dy))) ok = true;
      }
    }
    if (ok) {
      // Built over or flooded with lava: wake just beside it, else at the world spawn.
      for (const dx of [0, -1, 1, -2, 2]) {
        const x = wrapX(sx + dx);
        if (roomToWake(world, x, sy)) return { x, y: sy, atBed: true };
      }
    }
  }
  // No valid bed found; fall back to world-centre spawn
  const sx = Math.floor(WORLD_W / 2);
  let sy = world.surface[sx];
  while (sy < WORLD_H - 1 && !bodySolid(world, sx, sy + 1)) sy++;
  while (sy > SKY_LIMIT && bodySolid(world, sx, sy)) sy--;
  return { x: sx, y: sy + 1, atBed: false };
}

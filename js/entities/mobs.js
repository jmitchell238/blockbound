import { villageAt } from '../world/villages.js';
import {
  WORLD_H, SKY_LIMIT, GRAVITY, TILE,
} from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK, isPlatform, isCrop, isFence, isGate, isThin, isGlass, isLeaves, isLog, oakOf } from '../content/blocks.js';
import { TOOLS, isTool } from '../content/tools.js';
import { tileKey } from '../content/items.js';
import { getTile, getWall, isSolid, wrapX, wrapDeltaX, waterTop, isDoorTileOpen } from '../world/index.js';
import { bodySolid } from '../world/trees.js';
import { isShaped, floorAt, shapedNear, surfaceIn, bodyFits, walkShaped, easeStep, STEP } from '../world/shapes.js';
import { RIDE_H } from './riding.js';
import { addItem, selectedSlot, getMeleeWeapon } from '../inventory/inventory.js';
import { saveAnimals, loadAnimals, saveHatched, loadHatched } from './animals.js';
import { saveFish, loadFish } from './fish.js';
import { caught, mapSafe } from '../core/safety.js';

/**
 * Grounded walking mobs + item drops.
 * y = feet position (same as player). Bodies draw upward from the feet.
 */

export const MOB = {
  rabbit:   { hostile: false, hp: 8,  speed: 1.4, w: 0.55, h: 0.55, dmg: 0,  nightOnly: false },
  wolf:     { hostile: true,  hp: 22, speed: 2.1, w: 0.75, h: 0.7,  dmg: 11, nightOnly: false, aggroRange: 9 },
  zombie:   { hostile: true,  hp: 30, speed: 1.15, w: 0.6, h: 1.45, dmg: 12, nightOnly: true, aggroRange: 12 },
  skeleton: { hostile: true,  hp: 20, speed: 1.55, w: 0.55, h: 1.5,  dmg: 14, nightOnly: true, aggroRange: 14 },
};

export function makeEntityState() {
  return {
    drops: [],
    critters: [], // rabbits (passive)
    animals: [], // sheep / chickens / cows
    hostiles: [], // wolf / zombie / skeleton
  };
}

export function spawnDrop(ents, x, y, id, count) {
  count = count || 1;
  ents.drops.push({
    x: x + (Math.random() - 0.5) * 0.3,
    y: y + 0.2,
    vx: (Math.random() - 0.5) * 2.5,
    vy: -2 - Math.random() * 1.5,
    id,
    count,
    // A portal is too hard to come by to time out on the ground.
    life: id === BLOCK.PORTAL ? 1e9 : 60,
    bob: Math.random() * Math.PI * 2,
  });
}

/** Snap feet to the top of the solid/platform under (x, preferY). */
export function groundFeetY(world, x, preferY) {
  const tx = Math.floor(x);
  let y = Math.floor(preferY);
  y = Math.max(SKY_LIMIT + 1, Math.min(WORLD_H - 2, y));

  // If inside solid, push up
  // Never up out of wood: one caught in a trunk walks out instead.
  while (y > SKY_LIMIT && bodySolid(world, tx, Math.floor(y - 0.01))
      && !isLog(getTile(world, tx, Math.floor(y - 0.01)))) {
    y -= 1;
  }
  // Fall down until standing on something
  let guard = 0;
  while (guard++ < WORLD_H) {
    const below = Math.floor(y + 0.001);
    if (bodySolid(world, tx, below) || isPlatform(getTile(world, tx, below))) {
      return below; // feet on top of tile `below`
    }
    if (below >= WORLD_H - 1) return WORLD_H - 2;
    y += 1;
  }
  return preferY;
}

export function solidUnder(world, x, feetY) {
  const tx = Math.floor(x);
  const below = Math.floor(feetY + 0.001);
  return bodySolid(world, tx, below) || isPlatform(getTile(world, tx, below));
}

export function wallAt(world, x, feetY, h, fromX) {
  const tx = Math.floor(x);
  // Check torso tiles
  const mid = Math.floor(feetY - h * 0.5);
  const head = Math.floor(feetY - h + 0.1);
  // Wood in the column it already stands in cannot hold it there.
  const own = fromX != null && Math.floor(fromX) === tx;
  const wall = (y) => bodySolid(world, tx, y) && !(own && isLog(getTile(world, tx, y)));
  return wall(mid) || wall(head);
}

export function makeMob(kind, x, feetY) {
  const def = MOB[kind] || MOB.rabbit;
  return {
    kind,
    x: x + 0.5,
    y: feetY,
    vx: (Math.random() < 0.5 ? -1 : 1) * def.speed * (0.6 + Math.random() * 0.4),
    facing: 1,
    anim: Math.random() * 10,
    hop: 0,
    hp: def.hp,
    maxHp: def.hp,
    atkCd: 0,
    w: def.w,
    h: def.h,
    hostile: !!def.hostile,
  };
}

export function spawnCritter(ents, x, feetY) {
  // Passive rabbits only
  ents.critters.push(makeMob('rabbit', x, feetY));
}

export function seedCritters(ents, world, n) {
  n = n || Math.min(50, Math.max(12, Math.floor(WORLD_W / 160)));
  let tries = 0;
  // Hatched rabbits are not part of the wild ones.
  const want = n + ents.critters.filter(c => c.egg).length;
  while (ents.critters.length < want && tries < n * 50) {
    tries++;
    const x = Math.floor(Math.random() * WORLD_W);
    const surface = world.surface[x];
    // First solid below surface air
    let feet = surface + 1;
    while (feet < WORLD_H - 1 && !isSolid(world, x, feet)) feet++;
    if (feet >= WORLD_H - 2) continue;
    if (getTile(world, x, feet - 1) !== BLOCK.AIR && !isLeaves(getTile(world, x, feet - 1))) continue;
    const bio = world.biome[x];
    if (bio === 1 && Math.random() < 0.4) continue; // fewer in desert
    spawnCritter(ents, x, feet);
  }
}

export function spawnHostile(ents, x, feetY, kind) {
  const nightKinds = ['zombie', 'skeleton', 'wolf'];
  const k = kind || nightKinds[Math.floor(Math.random() * nightKinds.length)];
  ents.hostiles.push(makeMob(k, x, feetY));
}

/** A used tool keeps its wear. Returns how many did not fit. */
function addWorn(inv, d) {
  for (const arr of [inv.hotbar, inv.bag]) {
    const i = arr.indexOf(null);
    if (i >= 0) {
      arr[i] = { id: d.id, count: 1, durability: d.durability };
      return 0;
    }
  }
  return d.count;
}

export function updateDrops(ents, world, player, inv, dt) {
  const picked = [];
  for (let i = ents.drops.length - 1; i >= 0; i--) try {
    const d = ents.drops[i];
    d.life -= dt;
    d.bob += dt * 6;
    d.vy += (GRAVITY / TILE) * 0.35 * dt;
    // An empty boat floats; everything else sinks.
    const top = d.id === 'boat' ? waterTop(world, d.x, d.y) : null;
    if (top != null) d.vy = Math.max(-4, Math.min(3, (top + 0.1 - d.y) * 8));
    const shaped = shapedNear(world, d.x - 0.5, d.x + 0.5, d.y - 0.5, d.y + 1.2);
    // A thrown thing stops at a wall instead of popping up on top of it.
    if (d.thrown) {
      const ax = d.x + d.vx * dt;
      const ahead = getTile(world, Math.floor(ax), Math.floor(d.y + 0.15));
      // A low edge is not a wall: it comes to rest on top.
      if (isShaped(ahead) ? surfaceIn(world, ax, ax + 0.001, d.y - 1, d.y - 0.35) != null
        : bodySolid(world, Math.floor(ax), Math.floor(d.y + 0.15))) d.vx = 0;
    }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.96;
    if (d.wait > 0) d.wait -= dt;

    const ty = Math.floor(d.y + 0.15);
    const tx = Math.floor(d.x);
    const rest = shaped ? surfaceIn(world, d.x - 0.01, d.x + 0.01, d.y - 0.6, d.y + 0.15, true, bodySolid)
      : bodySolid(world, tx, ty) ? ty : null;
    if (rest != null) {
      d.y = rest - 0.05;
      d.vy = 0;
      d.vx *= 0.7;
    }

    const dist = Math.hypot(wrapDeltaX(player.x, d.x), (player.y - player.h * 0.5) - d.y);
    if (dist < 1.4 && !(d.wait > 0)) {
      const left = d.durability != null ? addWorn(inv, d) : addItem(inv, d.id, d.count);
      if (left < d.count) {
        picked.push({ id: d.id, n: d.count - left });
        if (left <= 0) ents.drops.splice(i, 1);
        else d.count = left;
      }
    } else if (d.life <= 0) {
      ents.drops.splice(i, 1);
    }

    if (d.x < 0) d.x += WORLD_W;
    if (d.x >= WORLD_W) d.x -= WORLD_W;
  } catch (err) { caught('a dropped item', err); }
  return picked;
}

/** `shaped`: a half block or slope stops the line only below its surface. */
export function hasLineOfSight(world, x0, y0, x1, y1, shaped) {
  const dx = wrapDeltaX(x0, x1);
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.15) return true;
  const steps = Math.max(2, Math.ceil(dist * 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x0 + dx * t;
    const y = y0 + dy * t;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const tile = getTile(world, tx, ty);
    if (tile === BLOCK.AIR || tile === BLOCK.WATER || oakOf(tile) === BLOCK.LADDER
        || tile === BLOCK.TORCH || tile === BLOCK.LANTERN || isLeaves(tile) || isGlass(tile)
        || tile === BLOCK.CAMPFIRE || isFence(tile) || isGate(tile) || isPlatform(tile) || isCrop(tile) || isThin(tile)) {
      continue;
    }
    if (oakOf(tile) === BLOCK.DOOR && world.meta && world.meta.openDoors
        && world.meta.openDoors[tileKey(tx, ty)]) {
      continue;
    }
    if (shaped && isShaped(tile)) {
      if (ty + 1 - y <= floorAt(tile, x - tx)) return false;
      continue;
    }
    if (bodySolid(world, tx, ty)) return false;
  }
  return true;
}

export function playerIsSheltered(world, player) {
  const px = Math.floor(player.x);
  const py = Math.floor(player.y - player.h * 0.5);
  let solids = 0;
  for (let dy = -2; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (isSolid(world, px + dx, py + dy)) solids++;
    }
  }
  const surface = world.surface[wrapX(px)];
  const depth = player.y - surface;
  return depth > 2.5 && solids >= 3;
}

export function stepMobWalk(m, world, dt, targetVx) {
  const def = MOB[m.kind] || MOB.rabbit;
  m.anim += dt * (6 + Math.abs(targetVx) * 3);
  m.vx = targetVx;

  const face = Math.sign(m.vx) || m.facing || 1;
  m.facing = face;

  const nextX = m.x + m.vx * dt;
  if (shapedNear(world, Math.min(m.x, nextX) - def.w, Math.max(m.x, nextX) + def.w, m.y - 1.05, m.y + 1.5)) {
    stepOnShapes(m, world, dt, nextX, def);
    return;
  }
  delete m.lift;
  const stepX = nextX + face * 0.25;

  // Cliff: no ground ahead → turn
  if (!solidUnder(world, stepX, m.y)) {
    m.vx *= -1;
    m.facing = Math.sign(m.vx) || 1;
  } else if (wallAt(world, stepX, m.y, def.h, m.x)) {
    m.vx *= -1;
    m.facing = Math.sign(m.vx) || 1;
  } else {
    m.x = nextX;
  }

  if (m.x < 0) m.x += WORLD_W;
  if (m.x >= WORLD_W) m.x -= WORLD_W;

  // Gravity-ish snap to ground (walk, don't float)
  const grounded = solidUnder(world, m.x, m.y);
  if (!grounded) {
    // Fall
    m.y += Math.min(8 * dt, 0.4);
    m.y = groundFeetY(world, m.x, m.y);
  } else {
    m.y = groundFeetY(world, m.x, m.y);
  }
}

/** Walking where the floor has half steps and slopes; turns at walls and drops. */
function stepOnShapes(m, world, dt, nextX, def) {
  const wasY = m.y;
  const l = () => m.x - def.w / 2;
  // Inside something (just spawned, or built over): come up on top.
  for (let t = 0; t < 8 && !bodyFits(world, m.x, m.y, 0.05, def.h); t++) {
    m.y = surfaceIn(world, l(), l() + def.w, m.y - 1.05, m.y - 0.01) ?? Math.floor(m.y - 0.01);
  }
  // Furniture holds a mob up here as it does everywhere else (groundFeetY).
  const under = surfaceIn(world, l(), l() + def.w, m.y - STEP, m.y + 0.02, true, bodySolid);
  if (under == null) {
    const drop = Math.min(8 * dt, 0.4);
    m.y = surfaceIn(world, l(), l() + def.w, m.y, m.y + drop, true, bodySolid)
      ?? surfaceIn(world, l(), l() + def.w, m.y - STEP, m.y, false)
      ?? m.y + drop;
    return;
  }
  const y = walkShaped(world, m.y, nextX, def.w, def.h, bodySolid);
  if (y == null) {
    m.vx *= -1;
    m.facing = Math.sign(m.vx) || 1;
    m.y = under;
  } else {
    m.x = nextX;
    m.y = y;
  }
  if (m.x < 0) m.x += WORLD_W;
  if (m.x >= WORLD_W) m.x -= WORLD_W;
  easeStep(m, wasY, dt);
}

function fenceBetween(world, h, player) {
  const a = Math.floor(h.x);
  const step = Math.sign(wrapDeltaX(h.x, player.x)) || 1;
  const n = Math.abs(Math.floor(h.x + wrapDeltaX(h.x, player.x)) - a);
  for (let i = 1; i < n; i++) {
    const x = a + step * i;
    const y = Math.floor(h.y - 0.5);
    const id = getTile(world, x, y);
    if (isFence(id) || (isGate(id) && !isDoorTileOpen(world, x, y))) return true;
  }
  return false;
}

/**
 * Night hostiles + day wolves near player.
 * @param {object} [opts]
 * @param {boolean} [opts.hostiles=true] when false (creative), clear and skip hostiles
 * @param {number} [opts.damageMul=1] multiplies melee damage dealt to the player
 */
export function updateHostiles(ents, world, player, dt, timeOfDay, ui, opts) {
  opts = opts || {};
  const allowHostiles = opts.hostiles !== false;
  const damageMul = opts.damageMul != null ? opts.damageMul : 1;

  // Creative / peaceful: none come by themselves and none can hurt. Ones hatched
  // from a spawn egg were asked for, so they stay.
  const calm = !allowHostiles || player.godMode;
  if (calm && ents.hostiles) {
    for (let i = ents.hostiles.length - 1; i >= 0; i--) if (!ents.hostiles[i].egg) ents.hostiles.splice(i, 1);
  }

  const day = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  const night = day < 0.35;
  const sheltered = playerIsSheltered(world, player);

  // Despawn pure night mobs at dawn; keep wolves
  if (!night) {
    for (let i = ents.hostiles.length - 1; i >= 0; i--) {
      const { kind: k, egg } = ents.hostiles[i];
      if (!egg && (k === 'zombie' || k === 'skeleton')) ents.hostiles.splice(i, 1);
    }
  }

  // Spawn
  if (!calm && !sheltered && ents.hostiles.filter(h => !h.egg).length < 6 && Math.random() < dt * 0.14) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const sx = wrapX(Math.floor(player.x) + side * (10 + Math.floor(Math.random() * 12)));
    let feet = world.surface[sx] + 1;
    while (feet < WORLD_H - 1 && !isSolid(world, sx, feet)) feet++;
    // Nothing comes out of thin air in front of a wall someone built.
    const walled = getWall(world, sx, feet - 1) || getWall(world, sx, feet - 2);
    // Nor out of the water, which a sea or lake bed is under.
    const wet = getTile(world, sx, feet - 1) === BLOCK.WATER || getTile(world, sx, feet - 2) === BLOCK.WATER;
    // Nor out of the middle of a village.
    if (!walled && !wet && !villageAt(world, sx, 6) && feet < WORLD_H - 2 && Math.abs(feet - player.y) < 10) {
      let kind;
      if (night) {
        const r = Math.random();
        kind = r < 0.4 ? 'zombie' : r < 0.75 ? 'skeleton' : 'wolf';
      } else {
        kind = 'wolf'; // rare day wolves
        if (Math.random() > 0.35) kind = null;
      }
      if (kind) spawnHostile(ents, sx, feet, kind);
    }
  }

  const hits = [];
  const pEyeX = player.x;
  const pEyeY = player.y - player.h * 0.45;

  for (let i = ents.hostiles.length - 1; i >= 0; i--) try {
    const h = ents.hostiles[i];
    const def = MOB[h.kind] || MOB.zombie;
    h.atkCd = Math.max(0, h.atkCd - dt);

    if (def.nightOnly && !night && !h.egg) {
      ents.hostiles.splice(i, 1);
      continue;
    }

    const dx = wrapDeltaX(h.x, player.x);
    const dy = player.y - h.y;
    const dist = Math.hypot(dx, dy);
    const canSee = hasLineOfSight(world, h.x, h.y - def.h * 0.5, pEyeX, pEyeY);
    const aggro = def.aggroRange || 10;

    let targetVx;
    // Animals Are Friendly: a wolf only wanders.
    const gentle = !!player.friendly && h.kind === 'wolf';
    if (canSee && !sheltered && !gentle && dist < aggro) {
      targetVx = Math.sign(dx || 1) * def.speed;
    } else {
      if (Math.random() < dt * 0.25) h.vx *= -1;
      targetVx = Math.sign(h.vx || 1) * def.speed * 0.55;
    }

    stepMobWalk(h, world, dt, targetVx);

    // Melee
    const reach = h.kind === 'skeleton' ? 1.35 : 1.2;
    if (canSee && !sheltered && !gentle && !player.godMode && !player.safe && dist < reach && h.atkCd <= 0 && player.invuln <= 0
        && !fenceBetween(world, h, player)
        && !(player.attackT > 0) && damageMul > 0) {
      h.atkCd = h.kind === 'zombie' ? 1.25 : 1.0;
      const dmg = Math.max(1, Math.round(def.dmg * damageMul));
      hits.push({ dmg, kind: h.kind });
    }

    if (Math.abs(dx) > 45 || (sheltered && dist > 8 && !h.egg)) {
      ents.hostiles.splice(i, 1);
      continue;
    }
    if (h.hp <= 0) {
      // Drops by type
      if (h.kind === 'rabbit') spawnDrop(ents, h.x, h.y - 0.3, 'apple', 1);
      else if (h.kind === 'wolf') {
        spawnDrop(ents, h.x, h.y - 0.3, BLOCK.LEAVES, 1);
        if (Math.random() < 0.4) spawnDrop(ents, h.x, h.y - 0.2, 'apple', 1);
      } else if (h.kind === 'skeleton') {
        spawnDrop(ents, h.x, h.y - 0.3, BLOCK.BONE || BLOCK.STONE, 1);
        if (Math.random() < 0.5) spawnDrop(ents, h.x, h.y - 0.2, 'stick', 1);
      } else {
        // zombie
        if (Math.random() < 0.5) spawnDrop(ents, h.x, h.y - 0.3, 'apple', 1);
        if (Math.random() < 0.3) spawnDrop(ents, h.x, h.y - 0.2, BLOCK.DIRT, 1);
      }
      ents.hostiles.splice(i, 1);
    }
  } catch (err) { caught('a bad guy', err); }
  return hits;
}

export function updateCritters(ents, world, dt) {
  for (const c of ents.critters) try {
    // Rabbits hop occasionally
    if (Math.random() < dt * 0.2) c.hop = 0.35;
    c.hop = Math.max(0, c.hop - dt);

    if (Math.random() < dt * 0.2) c.vx *= -1;
    // A hatched one does not stray far from where it came out.
    if (c.egg && c.homeX != null) {
      const home = wrapDeltaX(c.x, c.homeX);
      if (Math.abs(home) > 6) c.vx = Math.sign(home) * Math.abs(c.vx || 1);
    }
    const spd = (MOB.rabbit.speed) * (0.7 + Math.random() * 0.2);
    const targetVx = Math.sign(c.vx || 1) * spd;
    stepMobWalk(c, world, dt, targetVx);

    // Small hop offset for draw only (don't break feet permanently)
    c.drawHop = c.hop > 0 ? Math.sin(c.hop * Math.PI / 0.35) * 0.25 : 0;
  } catch (err) { caught('a rabbit', err); }
}

/**
 * Can a swing of `tool` get to `e`? 'hit', 'far', or 'blocked' when something
 * solid is between. `small` is a rabbit or farm animal. Which way he faces is
 * the caller's business.
 *
 * Reach is the gap between his body and its body, so one in a hole or up a step
 * is as near as it looks. The numbers give the same distance on level ground as
 * measuring from his chest to one point of it did, which is what players know.
 */
export function meleeCheck(world, player, tool, e, small) {
  const def = small ? null : MOB[e.kind] || MOB.zombie;
  const tw = (small ? e.w : def.w) || 0.55;
  const th = (small ? e.h : def.h) || 0.55;
  const pw = player.w || 0.55;
  const ph = player.h || 1.55;
  const reach = tool.reach || 1.65;
  const far = small ? reach : reach + (tool.id === 'hand' ? 0.45 : 0.35);
  const level = small ? ph * 0.5 - 0.25 : (ph - th) * 0.5;
  const most = Math.sqrt(far * far - level * level) - (pw + tw) / 2;
  const tall = player.ride ? RIDE_H : ph;
  const gapX = Math.max(0, Math.abs(wrapDeltaX(player.x, e.x)) - (pw + tw) / 2);
  const gapY = Math.max(0, e.y - th - player.y, player.y - tall - e.y);
  // Any open line from over his head (an arm raised), his eyes or his shins to
  // its top, middle or bottom. Mounted, he is high enough already.
  const sees = [player.ride ? tall - 0.1 : ph + 0.3, ph * 0.45, 0.2].some(a => [th - 0.05, th * 0.5, 0.1].some(
    b => hasLineOfSight(world, player.x, player.y - a, e.x, e.y - b, true)));
  if (!sees) return 'blocked';
  // Up and down is held shorter, or a long sword would reach two floors.
  return Math.hypot(gapX, gapY) <= most && gapY <= Math.max(0.95, reach - 0.65) ? 'hit' : 'far';
}

/**
 * @param {number} [damageMul=1] difficulty player→mob damage multiplier
 */
export function tryMeleeAttack(player, inv, ents, world, damageMul) {
  if (!player || player.attackCd > 0) return { kills: 0, hits: 0, dmg: 0, fist: false };
  const tool = getMeleeWeapon(inv);
  const fist = !tool.weapon && tool.id === 'hand';
  const mul = damageMul != null ? damageMul : 1;
  const dmg = Math.max(1, Math.round((tool.damage || (fist ? 9 : 5)) * mul));
  player.attackT = fist ? 0.18 : 0.22;
  player.attackCd = fist ? 0.28 : (tool.weapon ? 0.32 : 0.38);
  player.attackHit = false;
  player.invuln = Math.max(player.invuln, 0.2);

  let hits = 0;
  let kills = 0;
  if (!ents || !ents.hostiles) return { kills: 0, hits: 0, dmg, fist };

  const face = player.facing >= 0 ? 1 : -1;
  const px = player.x;

  for (let i = ents.hostiles.length - 1; i >= 0; i--) {
    const h = ents.hostiles[i];
    const dx = wrapDeltaX(px, h.x);
    // Behind him only what is right on top of him.
    if (Math.abs(dx) > 0.85 && Math.sign(dx) !== face) continue;
    if (meleeCheck(world, player, tool, h, false) !== 'hit') continue;

    h.hp -= dmg;
    h.vx = face * (fist ? 2.8 : 3.5);
    hits++;
    player.attackHit = true;
    if (h.hp <= 0) {
      // death handled next updateHostiles pass — do it here
      if (h.kind === 'skeleton' && Math.random() < 0.5) spawnDrop(ents, h.x, h.y - 0.3, 'stick', 1);
      else if (Math.random() < 0.5) spawnDrop(ents, h.x, h.y - 0.3, 'apple', 1);
      ents.hostiles.splice(i, 1);
      kills++;
    }
  }

  // Also let players "hunt" rabbits and wild animals for food
  for (const list of [ents.critters, ents.animals]) {
    if (!list) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c.tame || c.fed) continue; // friends, or on the way to it
      const dx = wrapDeltaX(px, c.x);
      if (Math.abs(dx) > 0.7 && Math.sign(dx) !== face) continue;
      if (meleeCheck(world, player, tool, c, true) !== 'hit') continue;
      c.hp = (c.hp || 8) - dmg;
      hits++;
      if (c.hp <= 0) {
        spawnDrop(ents, c.x, c.y - 0.2, 'apple', 1 + (Math.random() < 0.5 ? 1 : 0));
        list.splice(i, 1);
        kills++;
      }
    }
  }

  if (hits > 0 && inv && !fist && !player.godMode && !player.noWear) {
    const slot = selectedSlot(inv);
    if (slot && isTool(slot.id) && !TOOLS[slot.id].armour && TOOLS[slot.id].durability < Infinity) {
      slot.durability = (slot.durability != null ? slot.durability : TOOLS[slot.id].durability) - 1;
      if (slot.durability <= 0) {
        inv.hotbar[inv.selected] = null;
        inv.tool = 'hand';
      }
    }
  }

  return { kills, hits, dmg, fist };
}


export function serializeEntities(ents) {
  const pets = saveAnimals(ents);
  const hatched = saveHatched(ents);
  const hfish = saveFish(ents);
  return {
    ...(pets.length ? { pets } : {}),
    ...(hatched.length ? { hatched } : {}),
    ...(hfish.length ? { hfish } : {}),
    drops: mapSafe(ents.drops, 'saving a drop', d => ({ x: d.x, y: d.y, id: d.id, count: d.count, life: d.life, durability: d.durability })),
    critters: mapSafe(ents.critters, 'saving a rabbit', c => ({
      x: c.x, y: c.y, vx: c.vx, kind: c.kind || 'rabbit', hp: c.hp, facing: c.facing,
      ...(c.egg ? { e: 1, home: c.homeX } : {}),
    })),
    // Mobs from eggs are not saved.
    hostiles: mapSafe(ents.hostiles || [], 'saving a bad guy', h => !h.egg && ({
      x: h.x, y: h.y, vx: h.vx, kind: h.kind, hp: h.hp, facing: h.facing,
    })),
  };
}

export function deserializeEntities(data) {
  const ents = makeEntityState();
  if (!data) return ents;
  ents.animals = loadAnimals(data.pets).concat(loadHatched(data.hatched));
  const fish = loadFish(data.hfish);
  if (fish.length) ents.fish = fish;
  if (data.drops) {
    for (const d of data.drops) {
      ents.drops.push({
        x: d.x, y: d.y, vx: 0, vy: 0, id: d.id, count: d.count || 1,
        life: d.life != null ? d.life : 30, bob: 0, durability: d.durability,
      });
    }
  }
  if (data.critters) {
    for (const c of data.critters) {
      const kind = (c.kind === 'dodo' || c.kind === 'bunny') ? 'rabbit' : (c.kind || 'rabbit');
      const m = makeMob(kind, c.x - 0.5, c.y);
      m.x = c.x;
      m.y = c.y;
      m.vx = c.vx || m.vx;
      m.hp = c.hp != null ? c.hp : m.hp;
      if (c.e) {
        m.egg = true;
        m.homeX = Number.isFinite(c.home) ? c.home : c.x;
      }
      ents.critters.push(m);
    }
  }
  if (data.hostiles) {
    for (const h of data.hostiles) {
      // Migrate old kinds
      let kind = h.kind;
      if (kind === 'scorpion' || kind === 'dropbear') kind = Math.random() < 0.5 ? 'zombie' : 'skeleton';
      if (!MOB[kind]) kind = 'zombie';
      const m = makeMob(kind, h.x - 0.5, h.y);
      m.x = h.x;
      m.y = h.y;
      m.vx = h.vx || m.vx;
      m.hp = h.hp != null ? h.hp : m.hp;
      ents.hostiles.push(m);
    }
  }
  return ents;
}

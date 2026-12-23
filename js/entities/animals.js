/**
 * Sheep, chickens, cows, donkeys and red pandas. y = feet. Wild ones come and go like rabbits; fed
 * ones turn tame, are saved, and give gifts timed by world.meta.clock.
 */
import { WORLD_H } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK, isPlatform, isFence, isGate, isGrassy } from '../content/blocks.js';
import { SEED_ITEMS } from '../content/crops.js';
import { getTile, getWall, wrapX, wrapDeltaX } from '../world/index.js';
import { blocksWay } from '../world/trees.js';
import { STEP, shapedNear, surfaceIn, bodyFits, walkShaped, easeStep } from '../world/shapes.js';
import { addItem, swapItem, selectedSlot } from '../inventory/inventory.js';
import { isBambooForest } from '../world/land.js';
import { caught, safely, mapSafe } from '../core/safety.js';

export const ANIMALS = {
  sheep:   { name: 'Sheep', w: 0.9, h: 0.8, speed: 1.0, hp: 8, gift: 'wool', count: 2, wait: 240 },
  chicken: { name: 'Chicken', w: 0.5, h: 0.55, speed: 1.2, hp: 8, gift: 'egg', count: 1, wait: 200 },
  cow:     { name: 'Cow', w: 1.1, h: 1.0, speed: 0.85, hp: 8, gift: 'bucket_milk', count: 1, wait: 150 },
  donkey:  { name: 'Donkey', w: 1.1, h: 1.28, speed: 1.1, hp: 8 },
  // Bamboo Forest only. No gift: a friend to pet.
  redpanda: { name: 'Red Panda', w: 0.85, h: 0.78, speed: 0.9, hp: 8 },
};
export const PANDA_NAMES = ['Momo', 'Tofu', 'Mochi', 'Maple', 'Sesame', 'Peaches', 'Biscuit', 'Clover',
  'Ginger', 'Plum', 'Acorn', 'Pumpkin', 'Hazel', 'Poppy', 'Rusty', 'Dumpling', 'Juniper', 'Honey',
  'Pepper', 'Apricot', 'Noodle', 'Sunny', 'Berry', 'Pebble'];
export const PANDA_WILD = 3;
export const ANIMAL_KINDS = Object.keys(ANIMALS);
export const MAX_TAME = 24;
export const WILD_CAP = 5;
const NEAR = 40;       // they appear within this
const GONE = 70;       // wild ones this far away wander off for good
const SIM = 60;        // further than this, nothing moves

const FOOD_OF = { sheep: 'wheat', cow: 'wheat', donkey: 'carrot', redpanda: BLOCK.BAMBOO };
export const likes = (kind, item) => (kind === 'chicken' ? SEED_ITEMS.includes(item) : item === FOOD_OF[kind]);
/** Donkeys are a rarer sight than the others. */
export function wildKind(r = Math.random()) {
  return r >= 0.9 ? 'donkey' : ANIMAL_KINDS[Math.floor((r / 0.9) * 3)];
}
export const tameCount = (ents) => ents.animals.filter(a => a.tame).length;

export function makeAnimal(kind, x, y) {
  const d = ANIMALS[kind];
  return {
    kind, x, y, w: d.w, h: d.h, hp: d.hp, maxHp: d.hp,
    facing: Math.random() < 0.5 ? -1 : 1, anim: Math.random() * 10,
    state: 'idle', timer: Math.random() * 2, eatT: 0, loveT: 0, hopT: 0,
    tame: false, fed: 0, need: 0, homeX: x, ready: 0, shorn: false, follow: false,
  };
}

const stands = (world, x, y) => blocksWay(world, x, y) || isPlatform(getTile(world, x, y));
/** Furniture is nothing to an animal, but a fence is a wall. */
const stops = (world, x, y) => blocksWay(world, x, y) || isFence(getTile(world, x, y));
/** What may be hopped up onto: never a Fence Gate, which holds them as its fence does. */
const step = (world, x, y) => blocksWay(world, x, y) && !isGate(getTile(world, x, y));
const wet = (t) => t === BLOCK.WATER || t === BLOCK.LAVA;

function columnClear(world, x, top, bottom) {
  for (let y = top; y <= bottom; y++) if (stops(world, x, y) || wet(getTile(world, x, y))) return false;
  return true;
}

/** Are there half blocks or slopes where this animal is or is going? */
const onShapes = (world, a, nx) => shapedNear(world,
  Math.min(a.x, nx) - a.w / 2 - 0.1, Math.max(a.x, nx) + a.w / 2 + 0.1, a.y - 1.05, a.y + 2.05);
const closed = (world, x, y) => stops(world, x, y) || wet(getTile(world, x, y));

/** The same walk where the floor has half steps and slopes. */
function walkOnShapes(a, world, nx, steps) {
  let y = walkShaped(world, a.y, nx, a.w, a.h, closed, steps ? 2.05 : STEP);
  if (y == null && steps) {
    const up = surfaceIn(world, nx - a.w / 2, nx + a.w / 2, a.y - 1.05, a.y, true, step);
    if (up != null && bodyFits(world, nx, up, a.w, a.h, closed)) y = up;
  }
  if (y == null) return false;
  if (Math.abs(y - a.y) > STEP) a.hopT = 0.3;
  a.x = wrapPos(nx);
  a.y = y;
  return true;
}

/** Walk one frame; false when the way is shut. `steps` allows one block up or two down. */
function walk(a, world, dt, dir, speed, steps) {
  const nx = a.x + dir * speed * dt;
  if (onShapes(world, a, nx)) return walkOnShapes(a, world, nx, steps);
  const tx = Math.floor(nx + dir * a.w / 2);
  if (tx === Math.floor(a.x)) { a.x = wrapPos(nx); return true; }
  const row = Math.floor(a.y - 0.01);
  const top = Math.floor(a.y - a.h + 0.05);
  if (columnClear(world, tx, top, row)) {
    if (stands(world, tx, row + 1)) { a.x = wrapPos(nx); return true; }
    if (!steps) return false;
    for (let down = 1; down <= 2; down++) {
      if (!columnClear(world, tx, row + 1, row + down)) return false;
      if (stands(world, tx, row + down + 1)) { a.x = wrapPos(tx + 0.5); a.hopT = 0.3; return true; }
    }
    return false;
  }
  // Hop up one block while following him.
  if (steps && step(world, tx, row) && columnClear(world, tx, top - 1, row - 1)) {
    a.x = wrapPos(tx + 0.5);
    a.y = row;
    a.hopT = 0.3;
    return true;
  }
  return false;
}

const wrapPos = (x) => ((x % WORLD_W) + WORLD_W) % WORLD_W;

function settle(a, world, dt) {
  if (onShapes(world, a, a.x)) {
    const l = a.x - a.w / 2;
    const r = a.x + a.w / 2;
    // Built over: come up on top.
    for (let t = 0; t < 8 && !bodyFits(world, a.x, a.y, 0.05, a.h); t++) {
      a.y = surfaceIn(world, l, r, a.y - 1.05, a.y - 0.01) ?? Math.floor(a.y - 0.01);
    }
    const drop = Math.min(1, 8 * dt);
    let s = surfaceIn(world, l, r, a.y - 0.001, a.y + drop);
    // Falling past the side of a slope: it catches.
    if (s == null) {
      const up = surfaceIn(world, l, r, a.y - STEP, a.y, false);
      if (up != null && bodyFits(world, a.x, up, a.w, a.h)) s = up;
    }
    a.y = s ?? Math.min(WORLD_H - 2, a.y + drop);
    return;
  }
  const col = Math.floor(a.x);
  // Built over: come up on top.
  while (a.y > 2 && blocksWay(world, col, Math.floor(a.y - 0.01))) a.y = Math.floor(a.y - 0.01);
  const row = Math.floor(a.y + 0.001);
  if (stands(world, col, row)) a.y = row;
  else a.y = Math.min(WORLD_H - 2, Math.min(row + 1, a.y + 8 * dt));
}

/** A grass spot with room for an animal, or null. */
export function grassSpot(world, x) {
  const col = wrapX(x);
  for (let y = world.surface[col] - 3; y < world.surface[col] + 4 && y < WORLD_H - 2; y++) {
    if (!stands(world, col, y)) continue;
    if (!isGrassy(getTile(world, col, y)) || getWall(world, col, y - 1)) return null;
    const air = (r) => getTile(world, col, r) === BLOCK.AIR;
    return air(y - 1) && air(y - 2) ? { x: col + 0.5, y } : null;
  }
  return null;
}

function trySpawn(ents, world, px, min, max) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const x = Math.floor(px) + side * (min + Math.floor(Math.random() * (max - min)));
  const spot = grassSpot(world, x);
  if (!spot) return false;
  let kind = wildKind();
  if (isBambooForest(world, spot.x) && Math.random() < 0.65
    && ents.animals.filter(a => a.kind === 'redpanda' && !a.tame && !a.egg).length < PANDA_WILD) kind = 'redpanda';
  ents.animals.push(makeAnimal(kind, spot.x, spot.y));
  return true;
}

function population(ents, world, player, dt, day) {
  let near = 0;
  for (let i = ents.animals.length - 1; i >= 0; i--) {
    const a = ents.animals[i];
    if (a.tame || a.egg) continue;   // friends and hatched ones stay
    const d = Math.abs(wrapDeltaX(player.x, a.x));
    if (d > GONE) ents.animals.splice(i, 1);
    else if (!a.penned) near++; // a village pen's own do not count
  }
  if (!ents.animalsSeeded) {
    // A world just opened has some about already.
    ents.animalsSeeded = true;
    for (let t = 0; t < 60 && near < WILD_CAP; t++) if (trySpawn(ents, world, player.x, 6, NEAR)) near++;
    return;
  }
  ents.animalT = (ents.animalT || 0) - dt;
  if (ents.animalT > 0) return;
  ents.animalT = 8;
  if (day && near < WILD_CAP) trySpawn(ents, world, player.x, 20, NEAR);
}

export function updateAnimals(ents, world, player, inv, dt, timeOfDay) {
  const day = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5 >= 0.35;
  safely('new animals', () => population(ents, world, player, dt, day));
  const held = selectedSlot(inv);
  const clock = (world.meta && world.meta.clock) || 0;
  for (const a of ents.animals) try {
    // Seen farther off first, so coming near can surprise a red panda.
    const came = a.kind === 'redpanda' && pandaNear(a, player, dt);
    if (a.ridden) continue;   // riding.js moves it
    const toPlayer = wrapDeltaX(a.x, player.x);
    if (Math.abs(toPlayer) > SIM) continue;
    const def = ANIMALS[a.kind];
    a.loveT = Math.max(0, a.loveT - dt);
    a.hopT = Math.max(0, a.hopT - dt);
    a.shorn = a.kind === 'sheep' && clock < a.ready;

    const follow = !!(a.tame && held && likes(a.kind, held.id)
      && Math.abs(toPlayer) < 12 && Math.abs(player.y - a.y) < 6);
    if (a.follow && !follow) a.homeX = a.x;   // stays where he leads it
    if (follow) a.cheer = false;
    a.follow = follow;

    let moving = 0;
    const wasY = a.y;
    if (a.kind === 'redpanda' && a.eatT <= 0 && !follow) pandaStartle(a, world, toPlayer, came);
    if (a.eatT > 0) {
      a.eatT = Math.max(0, a.eatT - dt);
      a.state = 'eat';
    } else if (follow) {
      a.facing = toPlayer < 0 ? -1 : 1;
      a.state = 'idle';
      if (Math.abs(toPlayer) > 1.4 && walk(a, world, dt, a.facing, def.speed * 1.7, true)) {
        a.state = 'walk';
        moving = def.speed * 1.7;
      }
    } else {
      a.timer -= dt;
      if (a.timer <= 0 && a.kind === 'redpanda') pandaMood(a, day);
      else if (a.timer <= 0) {
        const r = Math.random();
        const home = a.tame || a.egg ? wrapDeltaX(a.x, a.homeX) : 0;
        a.state = !day ? 'idle' : r < 0.45 ? 'walk' : r < 0.65 ? 'eat' : 'idle';
        if (a.state === 'walk') {
          a.facing = Math.abs(home) > 3 ? Math.sign(home) : (Math.random() < 0.5 ? -1 : 1);
        }
        a.timer = 1.5 + Math.random() * 2.5;
      }
      if (a.state === 'walk') {
        if (walk(a, world, dt, a.facing, def.speed, false)) moving = def.speed;
        else {
          // Turn round and think about it, so a tight spot never jitters.
          a.facing = -a.facing;
          a.state = 'idle';
          a.timer = 1 + Math.random() * 1.5;
        }
      }
    }
    // Down at once when busy, falling, or built over.
    if (a.state === 'rear' && (a.hopT > 0 || a.fell || !canRear(world, a))) a.state = 'idle';
    a.anim += dt * (2 + moving * 5);
    a.moving = moving > 0;
    settle(a, world, dt);
    a.fell = a.y > wasY + 1e-6;
    if (a.lift || a.y !== wasY) { if (onShapes(world, a, a.x)) easeStep(a, wasY, dt); else delete a.lift; }
  } catch (err) { caught('an animal', err); }
}

/** Room over it for a raised head and arms: it is about 1.4 tiles tall on its hind legs. */
export const canRear = (world, a) => bodyFits(world, a.x, a.y, 0.8, 1.4);

/** True the moment he comes near, having been farther off. */
function pandaNear(a, player, dt) {
  a.startled = Math.max(0, (a.startled || 0) - dt);
  const near = Math.abs(wrapDeltaX(a.x, player.x)) <= 5 && Math.abs(player.y - a.y) <= 3;
  const came = near && a.away === true;
  a.away = !near;
  return came;
}

/** Up on its hind legs: happily after a pat, or surprised by him. */
function pandaStartle(a, world, toPlayer, came) {
  const cheer = a.cheer && a.loveT <= 0;
  if (cheer) a.cheer = false;
  else if (!came || a.startled || a.loveT > 0 || ['nap', 'munch', 'eat'].includes(a.state)) return;
  if (a.hopT > 0 || a.fell || !canRear(world, a)) return;
  a.state = 'rear';
  a.timer = cheer ? 2 : 2.5;
  if (!cheer) {
    a.facing = toPlayer < 0 ? -1 : 1;
    a.startled = 20;
  }
}

/** What a red panda does next: it sits, munches, looks about, stands tall and naps in the day. */
export function pandaMood(a, day, r = Math.random()) {
  const s = day
    ? (r < 0.32 ? 'walk' : r < 0.46 ? 'sit' : r < 0.64 ? 'munch' : r < 0.76 ? 'nap' : r < 0.86 ? 'rear' : 'idle')
    : (r < 0.18 ? 'walk' : r < 0.46 ? 'sit' : r < 0.6 ? 'munch' : r < 0.7 ? 'rear' : 'idle');
  a.state = s;
  if (s === 'walk') {
    const home = a.tame || a.egg ? wrapDeltaX(a.x, a.homeX) : 0;
    a.facing = Math.abs(home) > 3 ? Math.sign(home) : (Math.random() < 0.5 ? -1 : 1);
  }
  a.timer = s === 'nap' ? 7 + Math.random() * 7 : s === 'walk' ? 1.5 + Math.random() * 2.5 : s === 'rear' ? 2 + Math.random() : 3 + Math.random() * 4;
}

/**
 * Animals crowd together, so one that has something to do with what he holds
 * wins over one that is merely closer.
 */
function pick(ents, inv, clock, distance) {
  let best = null;
  let bestScore = Infinity;
  for (const a of ents.animals || []) {
    if (a.ridden) continue;
    const d = distance(a);
    if (d == null) continue;
    // Feeding what is in his hand comes before collecting from a friend nearby.
    const verb = inv && animalVerb(a, inv, clock);
    const score = d + (verb === 'Feed' ? 0 : verb ? 5 : 10);
    if (score < bestScore) { best = a; bestScore = score; }
  }
  return best;
}

/** The animal drawn over this tile, if any. Tight, so tapping beside it reaches the block. */
export function findAnimalAtTile(ents, tx, ty, inv, clock) {
  return pick(ents, inv, clock, (a) => {
    const dx = Math.abs(wrapDeltaX(tx + 0.5, a.x));
    return dx > a.w / 2 + 0.3 || ty + 0.5 > a.y || ty + 1 <= a.y - Math.max(1, a.h) ? null : dx;
  });
}

export function nearAnimal(ents, player, inv, clock) {
  return pick(ents, inv, clock, (a) => {
    const d = Math.hypot(wrapDeltaX(player.x, a.x), player.y - a.y);
    return d < 1.8 ? d : null;
  });
}

/** What the big button would do: 'Feed', 'Shear', 'Milk', 'Collect' or null. */
export function animalVerb(a, inv, clock) {
  const held = selectedSlot(inv);
  if (held && likes(a.kind, held.id) && !a.tame) return 'Feed';
  if (a.kind === 'redpanda') return a.tame && !(held && likes(a.kind, held.id)) ? 'Pet' : null;
  if (a.kind === 'donkey') return a.tame ? 'Ride' : null;
  if (held && likes(a.kind, held.id)) return null;
  if (!a.tame || (clock || 0) < a.ready) return null;
  return a.kind === 'sheep' ? 'Shear' : a.kind === 'cow' ? 'Milk' : 'Collect';
}

/**
 * Tap or F on an animal. Null when there is nothing gentle to do (a wild one
 * and no food), so the caller may treat it like a rabbit.
 */
export function useAnimal(ents, world, a, inv, player) {
  const def = ANIMALS[a.kind];
  const held = selectedSlot(inv);
  const clock = (world.meta && world.meta.clock) || 0;
  a.facing = wrapDeltaX(a.x, player.x) < 0 ? -1 : 1;
  // A friendly donkey is for riding, whatever is in his hand.
  if (a.kind === 'donkey' && a.tame) return { ok: false, ride: true, msg: null };
  const called = a.name || def.name;
  // A nap or a meal is put down for him.
  if (a.kind === 'redpanda' && (a.tame || (held && likes(a.kind, held.id)))) { a.state = 'sit'; a.timer = 3; a.cheer = false; }
  if (held && likes(a.kind, held.id)) {
    if (a.tame) {
      a.loveT = 1.4;
      return { ok: true, msg: called + ' is happy to follow you' };
    }
    if (a.eatT > 0) return { ok: false, msg: null };
    const need = player.friendly ? 1 : a.need || (Math.random() < 0.25 ? 1 : Math.random() < 0.7 ? 2 : 3);
    const taming = a.fed + 1 >= need;
    if (taming && tameCount(ents) >= MAX_TAME) {
      return { ok: false, msg: 'You have ' + MAX_TAME + ' animals. That is plenty!' };
    }
    if (!player.godMode && --held.count <= 0) inv.hotbar[inv.selected] = null;
    a.need = need;
    a.fed++;
    a.eatT = 0.9;
    a.loveT = 1.4;
    if (!taming) return { ok: true, fed: true, msg: def.name + ' liked that! Give it more.' };
    a.tame = true;
    delete a.egg;   // counts as a friend from now on
    a.homeX = a.x;
    a.ready = 0;
    if (a.kind === 'redpanda') {
      a.name = pandaName(ents);
      return { ok: true, fed: true, tamed: true, msg: a.name + ' the Red Panda is your friend now!' };
    }
    return { ok: true, fed: true, tamed: true, msg: 'The ' + def.name.toLowerCase() + ' is your friend now!' };
  }
  if (!a.tame) return null;
  if (a.kind === 'redpanda') {
    a.loveT = 1.4;
    a.cheer = true;   // up it stands when the hearts are gone
    return { ok: true, pet: true, msg: called + ' loves a gentle pat' };
  }
  if (clock < a.ready) {
    return {
      ok: false,
      msg: a.kind === 'sheep' ? 'The wool is growing back' : a.kind === 'cow' ? 'No milk yet' : 'No egg yet',
    };
  }
  if (a.kind === 'cow') {
    if (![...inv.hotbar, ...inv.bag].some(s => s && s.id === 'bucket')) {
      return { ok: false, msg: 'You need an empty Bucket to milk' };
    }
    if (!swapItem(inv, 'bucket', 'bucket_milk')) return { ok: false, msg: 'Your bag is full!' };
  } else if (!roomFor(inv, def.gift, def.count)) {
    return { ok: false, msg: 'Your bag is full!' };
  } else {
    addItem(inv, def.gift, def.count);
  }
  a.ready = clock + def.wait;
  a.shorn = a.kind === 'sheep';
  a.loveT = 1.4;
  return {
    ok: true, gift: def.gift,
    msg: a.kind === 'sheep' ? 'Got some wool' : a.kind === 'cow' ? 'Filled the bucket with milk' : 'Got an egg',
  };
}

/** A name no other friend of his has. */
function pandaName(ents) {
  const used = new Set(ents.animals.map(a => a.name));
  const free = PANDA_NAMES.filter(n => !used.has(n));
  return free[Math.floor(Math.random() * free.length)] || PANDA_NAMES[0];
}

function roomFor(inv, id, count) {
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  return addItem({ hotbar: copy(inv.hotbar), bag: copy(inv.bag) }, id, count) === 0;
}

/** Only the tame ones are saved. */
export function saveAnimals(ents) {
  return mapSafe(ents.animals || [], 'saving a pet', a => a.tame && ({
    k: a.kind, x: a.x, y: a.y, home: a.homeX, ready: Math.round(a.ready),
    ...(a.ridden ? { r: 1 } : {}),
    ...(a.name ? { n: a.name } : {}),
  }));
}

/** Hatched ones he has not befriended yet. */
export function saveHatched(ents) {
  return mapSafe(ents.animals || [], 'saving a hatched animal', a => a.egg && !a.tame && ({
    k: a.kind, x: a.x, y: a.y, home: a.homeX,
    ...(a.fed ? { f: a.fed, nd: a.need } : {}),
  }));
}

export function loadHatched(list) {
  const out = [];
  for (const d of Array.isArray(list) ? list : []) {
    if (!d || !Object.hasOwn(ANIMALS, d.k) || !Number.isFinite(d.x) || !Number.isFinite(d.y)) continue;
    const a = makeAnimal(d.k, d.x, d.y);
    a.egg = true;
    a.homeX = Number.isFinite(d.home) ? d.home : d.x;
    a.fed = d.f | 0;
    a.need = d.nd | 0;
    out.push(a);
  }
  return out;
}

export function loadAnimals(list) {
  const out = [];
  for (const d of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_TAME || !d || !ANIMALS[d.k]) continue;
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) continue;
    const a = makeAnimal(d.k, d.x, d.y);
    a.tame = true;
    a.homeX = Number.isFinite(d.home) ? d.home : d.x;
    a.ready = d.ready || 0;
    if (d.r) a.ridden = true;   // the session puts him back on
    if (typeof d.n === 'string') a.name = d.n.slice(0, 20);
    out.push(a);
  }
  return out;
}

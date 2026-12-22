/** Half blocks, slopes and arches: floors, walking, never inside, and nothing else changed. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };

async function game(dir) {
  const load = (rel) => import(pathToFileURL(path.join(dir, rel)).href);
  const g = {
    W: await load('js/world/index.js'), S: await load('js/core/worldSize.js'),
    B: await load('js/content/blocks.js'), P: await load('js/player/index.js'),
    A: await load('js/entities/animals.js'), R: await load('js/entities/riding.js'),
    M: await load('js/entities/mobs.js'), E: await load('js/entities/state.js'),
    V: await load('js/interact/villagers.js'), N: await load('js/systems/nav.js'),
    I: await load('js/inventory/inventory.js'),
  };
  g.S.applyWorldSize(1024);
  return g;
}
const now = await game(root);
const { BLOCK } = now.B;
const SH = await import(pathToFileURL(path.join(root, 'js/world/shapes.js')).href);

const DT = 1 / 60;
const FLOOR = 60;
let rngState = 1;
const seed = (s) => { rngState = s >>> 0 || 1; };
const rand = () => {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
};
Math.random = rand;

/** Rough ground: hills of whole blocks, platforms and fences, and optionally shapes. */
function rough(g, s, shapes) {
  seed(s);
  const world = g.W.generateWorld(1);
  const set = (x, y, id) => g.W.setTile(world, g.W.wrapX(x), y, id);
  let h = FLOOR;
  for (let x = 0; x < 200; x++) {
    const r = rand();
    if (r < 0.12) h = Math.max(FLOOR - 4, h - 1);
    else if (r < 0.24) h = Math.min(FLOOR + 2, h + 1);
    for (let y = FLOOR - 14; y < FLOOR + 10; y++) set(x, y, y >= h ? BLOCK.STONE : BLOCK.AIR);
    const extra = rand();
    if (extra < 0.05) set(x, h - 3, BLOCK.PLATFORM);
    else if (extra < 0.08) set(x, h - 1, BLOCK.TABLE);
    else if (extra < 0.11) set(x, h - 1, BLOCK.FENCE);
    else if (extra < 0.14) set(x, h - 4, BLOCK.STONE);
    if (shapes && rand() < 0.4 && !(extra < 0.11)) {
      const ids = [BLOCK.HALF_WOOD, BLOCK.HALF_STONE, BLOCK.SLOPE_WOOD, BLOCK.SLOPE_BRICK_L, BLOCK.SLOPE_STONE, BLOCK.SLOPE_SANDSTONE_L];
      set(x, h - 1, ids[Math.floor(rand() * ids.length)]);
    }
    if (shapes && rand() < 0.05) set(x, h - 4, BLOCK.HALF_BRICK);
    if (shapes && rand() < 0.05) set(x, h - 4, BLOCK.ARCH_STONE);
    world.surface[x] = h;
  }
  for (const x of [-1, 200]) for (let y = FLOOR - 14; y < FLOOR + 10; y++) set(x, y, BLOCK.STONE);
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}

const noInput = () => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 });
/** Held keys that change now and then, mostly walking. */
function driver(s) {
  let state = s;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  let held = noInput();
  let left = 0;
  return () => {
    if (left-- <= 0) {
      left = 10 + Math.floor(next() * 80);
      const r = next();
      held = { ...noInput(), left: r < 0.4, right: r >= 0.4 && r < 0.85, jump: next() < 0.15, down: next() < 0.05, sprint: next() < 0.2 };
    }
    return { ...held };
  };
}

function walker(g, world, x) {
  let y = FLOOR - 8;
  while (!g.W.isSolid(world, x, y)) y++;
  const p = g.P.makePlayer(x, y);
  p.hp = p.maxHp = 1e9;
  return p;
}

/** Everything that moves, simulated together; returns the positions of each frame. */
function simulate(g, s, frames, { shapes = false, ride = false, watch } = {}) {
  const world = rough(g, s, shapes);
  seed(s * 7 + 1);
  const p = walker(g, world, 40);
  const ents = g.E.makeEntityState();
  ents.animalsSeeded = true;
  ents.animalT = 1e9;
  ['sheep', 'chicken', 'cow', 'donkey', 'sheep', 'donkey'].forEach((kind, i) => {
    const a = g.A.makeAnimal(kind, 30 + i * 6 + 0.5, walker(g, world, 30 + i * 6).y + 0.01);
    a.tame = true;
    a.homeX = a.x;
    ents.animals.push(a);
  });
  for (let i = 0; i < 6; i++) {
    const x = 26 + i * 7;
    ents.critters.push(g.M.makeMob('rabbit', x, walker(g, world, x).y + 0.01));
    ents.hostiles.push(g.M.makeMob(i % 2 ? 'zombie' : 'wolf', x + 2, walker(g, world, x + 2).y + 0.01));
  }
  for (let i = 0; i < 12; i++) {
    ents.drops.push({ x: 20 + i * 5 + 0.3, y: FLOOR - 10, vx: (i % 3 - 1) * 4, vy: 0, id: BLOCK.STONE, count: 1, life: 1e9, bob: 0, thrown: !(i % 2), wait: 1e9 });
  }
  const inv = g.I.makeInventory();
  if (ride) {
    const d = ents.animals[3];
    p.x = d.x;
    p.y = d.y - 0.01;
    p.onGround = true;
    g.R.mount(world, p, d);
  }
  const home = [42, walker(g, world, 42).y + 1 - 0.99 | 0];
  const folk = [];
  for (const x of [50, 80]) folk.push({ kind: 'farmer', resident: { kind: 'farmer', sx: x, sy: FLOOR - 4 }, x: x + 0.5, y: Math.round(walker(g, world, x).y + 0.01), vx: 0, facing: 1, h: 1.55, w: 0.6, onGround: true, path: [], wait: 1 });
  const input = driver(s * 13 + 5);
  const out = [];
  for (let f = 0; f < frames; f++) {
    g.P.updatePlayer(p, world, input(), DT, 1);
    if (p.ride) g.R.rideTick(world, p, DT);
    g.A.updateAnimals(ents, world, p, inv, DT, 0.5);
    g.M.updateCritters(ents, world, DT);
    g.M.updateHostiles(ents, world, p, DT, 0.0, null, { damageMul: 0 });
    g.M.updateDrops(ents, world, p, inv, DT);
    for (const v of folk) g.V.stepWalker(world, v, DT, { night: false, player: p, seen: true, rand });
    const all = [p, ...ents.animals, ...ents.critters, ...ents.hostiles, ...ents.drops, ...folk];
    out.push(all.map(e => `${e.x},${e.y},${e.vx || 0}`).join(';'));
    if (watch) watch(f, world, p, ents, folk);
  }
  return out;
}

/** Tap-to-walk back and forth along the ground. */
function tapWalk(g, s, shapes, watch) {
  const world = rough(g, s, shapes);
  const p = walker(g, world, 40);
  const input = noInput();
  const out = [];
  let arrived = 0;
  for (let n = 0; n < 24; n++) {
    const tx = 40 + ((n * 11) % 37);
    let ty = FLOOR - 7;
    while (!g.W.isSolid(world, tx, ty)) ty++;
    g.N.setMoveTarget(input, tx, ty - 1);
    for (let f = 0; f < 420 && g.N.kidsQueueMarkers(input).length; f++) {
      Object.assign(input, noInput());
      g.N.applyKidsNav(p, world, input, DT);
      g.P.updatePlayer(p, world, input, DT, 1);
      out.push(`${p.x},${p.y}`);
      if (watch) watch(f, world, p);
    }
    if (Math.abs(p.x - tx - 0.5) < 1.5) arrived++;
    g.N.clearMoveTarget(input);
  }
  return { out, arrived };
}

console.log('the floor of a tile');
ok(SH.floorAt(BLOCK.STONE, 0.3) === 1 && SH.floorAt(BLOCK.AIR, 0.3) === 0, 'whole blocks are 1, air is 0');
ok(SH.floorAt(BLOCK.HALF_STONE, 0) === 0.5 && SH.floorAt(BLOCK.HALF_STONE, 1) === 0.5, 'a half block is half');
ok(SH.floorAt(BLOCK.SLOPE_WOOD, 0.25) === 0.25 && SH.floorAt(BLOCK.SLOPE_WOOD_L, 0.25) === 0.75, 'slopes rise right or left');
ok(SH.floorAt(BLOCK.ARCH_BRICK, 0.5) === 0 && !SH.isShaped(BLOCK.ARCH_BRICK), 'an arch is no floor at all');

/** How far a body's solid overlap goes into any block: 0 when clear. */
function buried(world, x, y, w, h, stop) {
  return SH.bodyFits(world, x, y - 0.03, w - 0.06, h - 0.08, stop) ? 0 : 1;
}
const T = await import(pathToFileURL(path.join(root, 'js/world/trees.js')).href);
const whole = (world, x, y) => T.blocksWay(world, x, y) && !now.B.isPlatform(now.W.getTile(world, x, y));

function watcher() {
  const seen = new WeakMap();
  const bad = { inside: 0, shake: 0, where: [] };
  const look = (tag, world, e, w, h, grounded, stop = whole, who = e, climbing = false) => {
    const drawn = e.y + (e.lift || 0);
    const last = seen.get(who);
    // Away from the new blocks everything is v1.9.116, proven above.
    const near = SH.shapedNear(world, e.x - 1.5, e.x + 1.5, e.y - 2.5, e.y + 1.5);
    if (near && !climbing && buried(world, e.x, e.y, w, h, stop)) {
      bad.inside++;
      if (bad.where.length < 3) bad.where.push(`${tag} inside at ${e.x.toFixed(2)},${e.y.toFixed(2)}`);
    }
    // Sudden vertical movement while on the ground, or up and down over and over.
    let flips = last ? last.flips : [];
    if (last) {
      const d = drawn - last.drawn;
      if (near && grounded && last.grounded && Math.abs(d) > 0.22) {
        bad.shake++;
        if (bad.where.length < 6) bad.where.push(`${tag} jolt ${d.toFixed(2)} at ${e.x.toFixed(2)},${e.y.toFixed(2)}`);
      }
      const moved = Math.abs(e.x - last.x) > 1e-4;
      if (!moved && grounded && Math.abs(d) > 0.02) flips = [...flips, Math.sign(d)].slice(-4);
      else if (moved) flips = [];
      if (flips.length === 4 && flips[0] !== flips[1] && flips[1] !== flips[2] && flips[2] !== flips[3]) {
        bad.shake++;
        if (bad.where.length < 6) bad.where.push(`${tag} shakes at ${e.x.toFixed(2)},${e.y.toFixed(2)}`);
        flips = [];
      }
    }
    seen.set(who, { drawn, grounded, x: e.x, flips });
  };
  return { bad, look };
}

console.log('long walks with shapes scattered about');
for (const [s, ride] of [[11, false], [12, false], [13, false], [14, true], [15, true], [16, false]]) {
  const { bad, look } = watcher();
  const xs = new Set();
  const moved = new Map();
  simulate(now, s, 7200, {
    shapes: true, ride,
    watch: (f, world, p, ents, folk) => {
      xs.add(Math.floor(p.x));
      look('him', world, p, p.ride ? now.R.RIDE_W : p.w, p.ride ? 2.1 : p.h, p.onGround, p.ride ? now.R.stopsRider : whole);
      ents.animals.forEach((a, i) => { if (!a.ridden) look(a.kind + i, world, a, Math.min(a.w, 0.95), a.h, true); });
      ents.critters.forEach((m, i) => look('rabbit' + i, world, m, 0.2, m.h, true));
      ents.hostiles.forEach((m, i) => look('mob' + i, world, m, 0.2, m.h, true));
      folk.forEach((v, i) => {
        // Drawn feet, not the tile they are counted on.
        const at = { x: v.x, y: v.y + (v.lift || 0) };
        // Between two rows they cut the corner, as they always have on stairs.
        look('villager' + i, world, at, 0.1, v.h, true, whole, v, v.path.length > 0 || Math.abs(at.y - SH.surfaceIn(world, v.x - 0.05, v.x + 0.05, at.y - 0.6, at.y + 0.6)) > 0.01);
        moved.set(i, (moved.get(i) || new Set()).add(Math.floor(v.x)));
      });
    },
  });
  ok(bad.inside === 0, `seed ${s}: nobody is ever inside a block (${bad.inside}) ${bad.where.join(' | ')}`);
  ok(bad.shake === 0, `seed ${s}: nobody jolts or shakes (${bad.shake}) ${bad.where.join(' | ')}`);
  ok(xs.size > 8, `seed ${s}: he gets about (${xs.size} columns)`);
}

function lane(build) {
  const world = now.W.generateWorld(1);
  for (let x = 0; x < 80; x++) {
    for (let y = FLOOR - 16; y < FLOOR + 6; y++) now.W.setTile(world, x, y, y < FLOOR ? BLOCK.AIR : BLOCK.STONE);
    world.surface[x] = FLOOR;
  }
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  build((x, up, id) => now.W.setTile(world, x, FLOOR - up, id));
  return world;
}
/** Hold one way for some seconds; what the walk looked like. */
function walk(world, p, dir, secs) {
  let air = 0;
  let jolt = 0;
  let hurt = 0;
  let last = p.y + (p.lift || 0);
  for (let f = 0; f < secs * 60; f++) {
    const r = now.P.updatePlayer(p, world, { ...noInput(), left: dir < 0, right: dir > 0 }, DT, 1);
    if (!p.onGround) air++;
    hurt += r.hurt;
    jolt = Math.max(jolt, Math.abs(p.y + (p.lift || 0) - last));
    last = p.y + (p.lift || 0);
  }
  return { air, jolt, hurt };
}
const stand = (x) => { const p = now.P.makePlayer(x, FLOOR); p.onGround = true; return p; };

console.log('whole blocks keep their rules');
{
  const solid = Object.keys(now.B.BLOCK_META).map(Number).filter(id => now.B.BLOCK_META[id].solid && !now.B.BLOCK_META[id].shape);
  ok(solid.every(id => [0, 0.3, 1].every(x => SH.floorAt(id, x) === 1)), `every whole block's floor is 1 everywhere (${solid.length})`);
  const step = lane(set => { for (let x = 12; x < 16; x++) set(x, 1, BLOCK.STONE); });
  const p = stand(8);
  p.autoJump = false;
  walk(step, p, 1, 1.5);
  ok(Math.abs(p.x - (12 - p.w / 2)) < 0.01 && p.y > FLOOR - 0.05, `a one-block step stops him (${p.x.toFixed(2)},${p.y.toFixed(2)})`);
  p.autoJump = true;
  const up = walk(step, p, 1, 0.5);
  ok(up.air > 5 && Math.abs(p.y - (FLOOR - 1)) < 0.05, `and still takes a jump (${up.air} frames in the air)`);
  const wall = lane(set => { for (let u = 1; u <= 4; u++) set(12, u, BLOCK.STONE); });
  const q = stand(8);
  walk(wall, q, 1, 3);
  ok(q.x < 12 && q.y > FLOOR - 3, 'a tall wall still stops him');
  ok([FLOOR, FLOOR - 0.5].every(y => !SH.shapedNear(step, 8, 16, y - 2, y)), 'and no step-up logic is woken without a shape');
  walk(step, q, -1, 1);
  ok(!('onShape' in q) && !('lift' in q), 'a walk among whole blocks leaves no shape state behind');
}

console.log('half blocks');
{
  const world = lane(set => { for (let x = 10; x < 14; x++) set(x, 1, BLOCK.HALF_STONE); });
  const p = stand(8);
  const up = walk(world, p, 1, 0.6);
  ok(Math.abs(p.y - (FLOOR - 0.5)) < 0.02 && p.x > 10, `he walks up onto it (${p.x.toFixed(2)},${p.y.toFixed(2)})`);
  ok(up.air === 0 && up.jolt < 0.2, `without a jump or a snap (air ${up.air}, jolt ${up.jolt.toFixed(3)})`);
  const down = walk(world, p, 1, 1.2);
  ok(Math.abs(p.y - FLOOR) < 0.02 && down.air === 0 && down.jolt < 0.2, `and off the far end (air ${down.air}, jolt ${down.jolt.toFixed(3)})`);
}
console.log('slopes');
{
  const world = lane(set => {
    for (let i = 0; i < 5; i++) {
      set(10 + i, 1 + i, BLOCK.SLOPE_WOOD);
      for (let u = 1; u <= i; u++) set(10 + i, u, BLOCK.PLANKS);
    }
    for (let x = 15; x < 18; x++) for (let u = 1; u <= 5; u++) set(x, u, BLOCK.PLANKS);
    for (let i = 0; i < 5; i++) {
      set(18 + i, 5 - i, BLOCK.SLOPE_WOOD_L);
      for (let u = 1; u <= 4 - i; u++) set(18 + i, u, BLOCK.PLANKS);
    }
  });
  const p = stand(8);
  let top = FLOOR;
  const res = { air: 0, jolt: 0, hurt: 0 };
  for (let i = 0; i < 30 && p.x < 26; i++) {
    const r = walk(world, p, 1, 0.2);
    res.air += r.air; res.hurt += r.hurt; res.jolt = Math.max(res.jolt, r.jolt);
    top = Math.min(top, p.y);
  }
  ok(p.x > 24 && Math.abs(top - (FLOOR - 5)) < 0.02 && Math.abs(p.y - FLOOR) < 0.02, `up five and down five (${p.x.toFixed(1)}, top ${top})`);
  ok(res.air === 0 && res.hurt === 0 && res.jolt < 0.2, `no hopping, no harm, no jolt (air ${res.air}, jolt ${res.jolt.toFixed(3)})`);
  const back = stand(25);
  let air = 0;
  for (let i = 0; i < 30 && back.x > 8; i++) air += walk(world, back, -1, 0.2).air;
  ok(back.x < 9 && air === 0, `and the same way back (air ${air})`);
  const j = stand(8);
  for (let i = 0; i < 60 && j.x < 11.5; i++) walk(world, j, 1, 1 / 60);
  const from = j.y;
  let high = j.y;
  for (let f = 0; f < 90; f++) {
    now.P.updatePlayer(j, world, { ...noInput(), jump: f === 0 }, DT, 1);
    high = Math.min(high, j.y);
  }
  ok(from - high > 1 && j.onGround && !buried(world, j.x, j.y, j.w, j.h), `jumping from a slope works (${(from - high).toFixed(2)} high)`);
}

console.log('tap-to-walk');
{
  const { bad, look } = watcher();
  let arrived = 0;
  let total = 0;
  for (const s of [21, 22, 23]) {
    arrived += tapWalk(now, s, true, (f, world, p) => look('him' + s, world, p, p.w, p.h, p.onGround)).arrived;
    total += tapWalk(now, s, false).arrived;
  }
  ok(bad.inside === 0 && bad.shake === 0, `rough ground with shapes: never inside, no jolt ${bad.where.join(' | ')}`);
  ok(arrived >= total - 8, `he arrives about as often with shapes (${arrived}) as without (${total}) of 72`);
  const world = lane(set => { for (let x = 12; x < 16; x++) set(x, 1, BLOCK.HALF_BRICK); set(20, 1, BLOCK.SLOPE_STONE); set(21, 1, BLOCK.STONE); });
  const p = stand(8);
  const input = noInput();
  now.N.setMoveTarget(input, 21, FLOOR - 2);
  let jumps = 0;
  for (let f = 0; f < 600; f++) {
    Object.assign(input, noInput());
    now.N.applyKidsNav(p, world, input, DT);
    if (input.jump) jumps++;
    now.P.updatePlayer(p, world, input, DT, 1);
  }
  ok(Math.abs(p.x - 21.5) < 1 && jumps === 0, `a route over half blocks and a slope, without jumping (${p.x.toFixed(2)}, ${jumps})`);
}

console.log('animals, donkey, drops');
{
  const world = lane(set => { for (let x = 12; x < 16; x++) set(x, 1, BLOCK.HALF_WOOD); set(16, 1, BLOCK.SLOPE_WOOD_L); });
  const donkey = Object.assign(now.A.makeAnimal('donkey', 9.5, FLOOR), { tame: true });
  const p = stand(9);
  ok(now.R.mount(world, p, donkey), 'mounted');
  let top = FLOOR;
  let air = 0;
  for (let f = 0; f < 120 && p.x < 20; f++) {
    now.P.updatePlayer(p, world, { ...noInput(), right: true }, DT, 1);
    now.R.rideTick(world, p, DT);
    top = Math.min(top, p.y);
    if (!p.onGround) air++;
  }
  ok(p.ride && p.x > 17 && Math.abs(top - (FLOOR - 1)) < 0.1 && air === 0, `the donkey walks over (${p.x.toFixed(1)}, ${top}, air ${air})`);
  p.x = 13.5; p.y = FLOOR - 0.5; p.vx = 0;
  now.P.updatePlayer(p, world, noInput(), DT, 1);
  now.R.rideTick(world, p, DT);
  now.R.getOff(world, p);
  ok(Math.abs(p.y - (FLOOR - 0.5)) < 0.02 && Math.abs(donkey.y - (FLOOR - 0.5)) < 0.02, 'getting off on a half block leaves both on top of it');

  const ents = now.E.makeEntityState();
  ents.drops.push({ x: 13.5, y: FLOOR - 5, vx: 0, vy: 0, id: BLOCK.STONE, count: 1, life: 1e9, bob: 0, wait: 1e9 });
  ents.drops.push({ x: 16.25, y: FLOOR - 5, vx: 0, vy: 0, id: BLOCK.STONE, count: 1, life: 1e9, bob: 0, wait: 1e9 });
  ents.drops.push({ x: 9.5, y: FLOOR - 0.9, vx: 6, vy: -2, id: BLOCK.STONE, count: 1, life: 1e9, bob: 0, thrown: true, wait: 1e9 });
  const far = stand(60);
  for (let f = 0; f < 300; f++) now.M.updateDrops(ents, world, far, now.I.makeInventory(), DT);
  const [a, b, c] = ents.drops;
  ok(Math.abs(a.y - (FLOOR - 0.55)) < 0.01, `a drop rests on a half block (${a.y})`);
  ok(Math.abs(b.y - (FLOOR - 0.8)) < 0.05, `and on a slope (${b.y})`);
  ok(c.y < FLOOR && c.x > 10, `a thrown thing lands and stays up (${c.x.toFixed(2)},${c.y.toFixed(2)})`);
}

console.log('things, rooms and saves');
{
  const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
  const { RECIPES } = await load('js/content/recipes.js');
  const { recipeTabId } = await load('js/interact/stations.js');
  const { creativeCatalog } = await load('js/core/difficulty.js');
  const { creativeGroup } = await load('js/content/catalog.js');
  const { itemInfo } = await load('js/interact/bagOps.js');
  const { toolKindFor } = await load('js/interact/autoTool.js');
  const H = await load('js/world/shelter.js');
  const HOUSE = await load('js/world/house.js');
  const D = await load('js/interact/decor.js');
  const L = await load('js/interact/walls.js');
  const G = await load('js/session/GameController.js');
  const B = now.B;
  const items = [110, 111, 112, 113, 114, 115, 116, 117, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK];
  const made = items.map(id => RECIPES.filter(r => r.out[0] === id));
  ok(made.every(l => l.length === 1 && l[0].out[1] === 2 && l[0].in.length === 1 && l[0].in[0][1] === 1
    && l[0].in[0][0] === B.SHAPE_MATS[B.BLOCK_META[l[0].out[0]].mat].from), 'two shapes from one of its own block');
  ok(made.every(l => recipeTabId(l[0]) === 'blocks' && creativeGroup(l[0].out[0]) === 'blocks'), 'in the Blocks group');
  ok(items.every(id => creativeCatalog().includes(id)) && [118, 119, 120, 121].every(id => !creativeCatalog().includes(id)), 'Creative lists each once');
  ok([...items, BLOCK.SANDSTONE].every(id => itemInfo({ id }).length > 5 && toolKindFor(id)), 'a line of info and a tool');
  ok([118, 119, 120, 121].every(id => B.BLOCK_META[id].drops === id - 4), 'a left slope drops the same item');

  const world = lane(() => {});
  const p = stand(10);
  p.facing = -1;
  now.P.tryPlace(p, world, 8, FLOOR - 1, BLOCK.SLOPE_STONE);
  p.facing = 1;
  p.placeCooldown = 0;
  now.P.tryPlace(p, world, 12, FLOOR - 1, BLOCK.SLOPE_STONE);
  ok(now.W.getTile(world, 8, FLOOR - 1) === BLOCK.SLOPE_STONE_L && now.W.getTile(world, 12, FLOOR - 1) === BLOCK.SLOPE_STONE, 'a slope faces the way he does');
  now.W.setTile(world, 14, FLOOR - 1, BLOCK.HALF_STONE);
  p.placeCooldown = 0;
  ok(!now.P.tryPlace(p, world, 14, FLOOR - 2, BLOCK.TORCH) && !D.decorSupported(world, BLOCK.TABLE, 14, FLOOR - 2), 'no torch or table stands on a half block');
  ok(!D.decorSupported(world, BLOCK.ARCH_STONE, 20, FLOOR - 3), 'an arch needs something over it');
  now.W.setTile(world, 20, FLOOR - 4, BLOCK.STONE);
  ok(D.decorSupported(world, BLOCK.ARCH_STONE, 20, FLOOR - 3), 'and hangs under a ceiling');
  now.W.setTile(world, 20, FLOOR - 1, BLOCK.ARCH_BRICK);
  const walkBy = stand(18);
  walk(world, walkBy, 1, 1.5);
  ok(walkBy.x > 23 && walkBy.y === walkBy.y && Math.abs(walkBy.y - FLOOR) < 0.02, 'an arch never blocks');
  ok(L.planWallTap(world, 14, FLOOR - 1, 'wall_stone') === null || L.planWallTap(world, 14, FLOOR - 1, 'wall_stone').action === 'place', 'a back wall goes behind a half block');
  ok([110, 115, 120].every(id => H.isRoofSolidId(id) && !now.W.isLightTransparent(id)), 'half blocks and slopes roof out rain and light');
  ok(!H.isRoofSolidId(BLOCK.ARCH_STONE) && now.W.isLightTransparent(BLOCK.ARCH_STONE), 'arches do not');

  // A room with a sloped roof and a half block in its wall is still closed.
  const house = lane(set => {
    for (let x = 30; x <= 37; x++) set(x, 5, x < 34 ? BLOCK.SLOPE_WOOD : BLOCK.SLOPE_WOOD_L);
    for (let u = 1; u <= 4; u++) { set(30, u, BLOCK.STONE); set(37, u, BLOCK.STONE); }
    set(30, 1, BLOCK.HALF_STONE);
  });
  ok(HOUSE.checkHouse(house, 33, FLOOR - 2).closed, 'the house check counts them closed');
  now.W.setTile(house, 33, FLOOR - 5, BLOCK.AIR);
  ok(!HOUSE.checkHouse(house, 33, FLOOR - 2).closed, 'and still finds a real hole');

  const saved = lane(set => { [110, 111, 112, 113, 114, 117, 118, 121, 122, 123, 124].forEach((id, i) => set(10 + i, 1, id)); });
  const back = now.W.deserializeWorld(JSON.parse(JSON.stringify(now.W.serializeWorld(saved))));
  ok([110, 111, 112, 113, 114, 117, 118, 121, 122, 123, 124].every((id, i) => now.W.getTile(back, 10 + i, FLOOR - 1) === id), 'saved and loaded');
  const on = stand(10);
  on.x = 10.5; on.y = FLOOR - 0.5;
  G.sanitizePlayerInWorld(saved, on);
  ok(on.y === FLOOR - 0.5, `loading on a half block leaves him there (${on.y})`);

  const cost = (shapes) => {
    const w = rough(now, 31, shapes);
    const m = walker(now, w, 40);
    const input = driver(5);
    const t = performance.now();
    for (let f = 0; f < 6000; f++) now.P.updatePlayer(m, w, input(), DT, 1);
    return (performance.now() - t) / 6000;
  };
  const plain = cost(false);
  const shaped = cost(true);
  ok(shaped < 1, `a frame of walking costs ${shaped.toFixed(3)} ms among shapes, ${plain.toFixed(3)} without`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);

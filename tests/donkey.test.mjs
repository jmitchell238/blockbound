/** The donkey: taming, riding, never inside a wall, saving, portals, death. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK, isFence } = await load('js/content/blocks.js');
const E = await load('js/entities/state.js');
const A = await load('js/entities/animals.js');
const R = await load('js/entities/riding.js');
const I = await load('js/inventory/inventory.js');
const P = await load('js/player/index.js');
const { updateSurvival } = await load('js/systems/survival.js');
const { selectClip } = await load('js/render/hero/pose.js');

S.applyWorldSize(1024);
const FLOOR = 60;
const DT = 1 / 60;

function flat() {
  const world = W.generateWorld(1);
  for (let x = 0; x < S.WORLD_W; x++) {
    for (let y = 0; y < FLOOR + 14; y++) W.setTile(world, x, y, y < FLOOR ? BLOCK.AIR : y === FLOOR ? BLOCK.GRASS : BLOCK.DIRT);
    world.surface[x] = FLOOR;
  }
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}
const put = (world, x, y, id) => W.setTile(world, x, y, id);
const column = (world, x, height, id = BLOCK.STONE) => { for (let i = 1; i <= height; i++) put(world, x, FLOOR - i, id); };
function rider(world, x) {
  const p = P.makePlayer(x, FLOOR);
  p.x = x + 0.5;
  p.onGround = true;
  const d = Object.assign(A.makeAnimal('donkey', x + 0.5, FLOOR), { tame: true });
  if (!R.mount(world, p, d)) throw new Error('no mount');
  return { p, d };
}
const idle = () => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 });
function step(world, p, input) {
  const r = P.updatePlayer(p, world, input, DT, 1);
  if (p.ride) R.rideTick(world, p, DT);
  return r;
}
const run = (world, p, input, secs) => { for (let i = 0; i < secs * 60; i++) step(world, p, { ...input }); };
const inWall = (world, p) => {
  const b = P.playerAABB(p);
  for (let y = Math.floor(b.top + 0.03); y <= Math.floor(b.bottom - 0.03); y++) {
    for (let x = Math.floor(b.left + 0.03); x <= Math.floor(b.right - 0.03); x++) {
      if (R.stopsRider(world, W.wrapX(x), y)) return true;
    }
  }
  return false;
};

console.log('\ntaming');
{
  const world = flat();
  const ents = E.makeEntityState();
  ents.animalsSeeded = true; ents.animalT = 1e9;
  const d = A.makeAnimal('donkey', 100.5, FLOOR);
  ents.animals.push(d);
  const p = P.makePlayer(101, FLOOR);
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'wheat', count: 5 };
  ok(A.animalVerb(d, inv, 0) === null && A.useAnimal(ents, world, d, inv, p) === null, 'wheat does nothing for a donkey');
  inv.hotbar[0] = { id: 'carrot', count: 5 };
  ok(A.animalVerb(d, inv, 0) === 'Feed', 'a carrot says Feed');
  for (let i = 0; i < 4 && !d.tame; i++) { d.eatT = 0; A.useAnimal(ents, world, d, inv, p); }
  ok(d.tame, 'carrots tame it');
  ok(A.animalVerb(d, inv, 0) === 'Ride' && A.useAnimal(ents, world, d, inv, p).ride, 'a friend offers a ride, carrot or not');
  ok(A.tameCount(ents) === 1, 'counts toward the cap');
  ok(A.wildKind(0.95) === 'donkey' && A.wildKind(0.1) === 'sheep' && A.wildKind(0.45) === 'chicken' && A.wildKind(0.75) === 'cow', 'donkeys are rarer (1 in 10)');
  p.attackCd = 0;
  const sword = I.makeInventory(); sword.hotbar[0] = { id: 'iron_sword', count: 1 };
  p.x = 100;
  for (let i = 0; i < 5; i++) { p.attackCd = 0; E.tryMeleeAttack(p, sword, ents, world); }
  ok(ents.animals.includes(d) && d.hp === 8, 'never hurt');
}

console.log('\nriding');
{
  const world = flat();
  const { p, d } = rider(world, 100);
  ok(p.ride === d && d.ridden && selectClip(p) === 'ride', 'on, seated');
  ok(!A.nearAnimal({ animals: [d] }, p), 'the donkey under him is not a target');
  run(world, p, { ...idle(), right: true }, 2);
  ok(Math.abs(p.vx - 1.6 * 155 / 28) < 0.01 && d.x === p.x, 'trots at 1.6 times his walk, donkey with him');
  run(world, p, idle(), 0.5);
  ok(R.getOff(world, p) && !p.ride && !d.ridden && Math.abs(p.x - d.x) > 0.5 && Math.abs(p.x - d.x) < 1.2, 'off, beside it');
}

console.log('\nsteps, jumps, doors, water, fences');
for (const [height, jump, over] of [[1, false, true], [2, false, false], [2, true, true], [3, true, false]]) {
  const world = flat();
  for (let x = 104; x < 120; x++) column(world, x, height);
  const { p } = rider(world, 100);
  run(world, p, { ...idle(), right: true, jump }, 2);
  ok((p.x > 105) === over, `${height} high ${jump ? 'jumping' : 'walking'}: ${over ? 'up' : 'stopped'}`);
}
for (const [wall, name] of [[1, 'walking'], [2, 'jumping']]) {
  const world = flat();
  put(world, 104, FLOOR - 1, BLOCK.FENCE);
  const { p } = rider(world, 100);
  run(world, p, { ...idle(), right: true, jump: wall === 2 }, 2);
  ok(wall === 1 ? p.x < 104 : p.x > 106, `fence ${name}: ${wall === 1 ? 'stops' : 'cleared'}`);
}
{
  const world = flat();
  for (let y = FLOOR - 12; y <= FLOOR - 3; y++) put(world, 104, y, BLOCK.STONE);
  const { p } = rider(world, 100);
  run(world, p, { ...idle(), right: true }, 2);
  ok(p.x < 104 && R.tooSmall(world, p, 1), 'a two-high doorway stops them, and says so');
  run(world, p, { ...idle(), right: true, jump: true }, 2);
  ok(p.x < 104 && !inWall(world, p), 'jumping does not squeeze through');
  R.getOff(world, p);
  run(world, p, { ...idle(), right: true }, 2);
  ok(p.x > 105, 'he walks through on foot');
}
{
  const world = flat();
  for (let x = 104; x < 110; x++) { put(world, x, FLOOR, BLOCK.WATER); put(world, x, FLOOR + 1, BLOCK.WATER); }
  for (const jump of [false, true]) {
    const { p } = rider(world, 100);
    run(world, p, { ...idle(), right: true, jump }, 3);
    ok(p.ride && p.x < 104 && p.y < FLOOR + 0.1, `stops at deep water${jump ? ', jumping too' : ''}`);
    R.getOff(world, p);
  }
  for (let x = 104; x < 110; x++) put(world, x, FLOOR + 1, BLOCK.DIRT);
  const { p } = rider(world, 100);
  run(world, p, { ...idle(), right: true, jump: false }, 3);
  ok(p.ride && p.x > 110, 'wades a shallow ford and climbs out');
}
{
  const world = flat();
  for (let x = 100; x < 110; x++) put(world, x, FLOOR, BLOCK.LAVA);
  const { p, d } = rider(world, 98);
  d.safe = { x: 98.5, y: FLOOR };
  run(world, p, { ...idle(), right: true }, 0.6);
  const hp = p.hp;
  run(world, p, idle(), 1);
  ok(p.hp < hp, 'magma burns as ever');
  R.getOff(world, p);
  ok(d.x < 100 && d.y === FLOOR, 'the donkey is left on safe ground');
}
{
  const fall = (h, mounted) => {
    const world = flat();
    const p = P.makePlayer(100, FLOOR - h);
    if (mounted) p.ride = A.makeAnimal('donkey', p.x, p.y);
    for (let i = 0; i < 200; i++) step(world, p, idle());
    return 100 - p.hp;
  };
  ok(fall(5, true) === 0 && fall(5, false) > 0 && fall(10, true) > 0 && fall(10, true) < fall(10, false), 'falls are gentler');
}

console.log('\nlong random rides');
for (const seed of [3, 11, 29, 57, 101, 202]) {
  let n = seed;
  const rnd = () => ((n = (n * 48271) % 2147483647) / 2147483647);
  const world = flat();
  // A rough country across the seam: steps, caves, doorways, ponds, trees, fences.
  for (let off = -60; off < 60; off++) {
    const x = W.wrapX(off);
    if (Math.abs(off) < 3) continue;
    const r = rnd();
    if (r < 0.2) column(world, x, 1);
    else if (r < 0.28) column(world, x, 2);
    else if (r < 0.30) column(world, x, 3);
    else if (r < 0.38) { put(world, x, FLOOR, BLOCK.WATER); if (rnd() < 0.6) put(world, x, FLOOR + 1, BLOCK.WATER); }
    else if (r < 0.43) put(world, x, FLOOR - 1, BLOCK.FENCE);
    else if (r < 0.52) { for (let y = FLOOR - 9; y <= FLOOR - 3 - (rnd() < 0.5 ? 1 : 0); y++) put(world, x, y, BLOCK.STONE); }
    else if (r < 0.58) { column(world, x, 6, BLOCK.WOOD); put(world, x, FLOOR - 7, BLOCK.LEAVES); put(world, W.wrapX(x + 1), FLOOR - 6, BLOCK.LEAVES); }
    else if (r < 0.64) { put(world, x, FLOOR, BLOCK.AIR); put(world, x, FLOOR + 1, BLOCK.AIR); }
    else if (r < 0.68) put(world, x, FLOOR - 4 - Math.floor(rnd() * 3), BLOCK.STONE);
    else if (r < 0.71) put(world, x, FLOOR - 1, BLOCK.BED);
  }
  const { p, d } = rider(world, 0);
  let way = 1, was = 0, bad = 0, lost = 0, deep = 0, input = idle(), far = 0, mounts = 0;
  for (let i = 0; i < 60 * 600; i++) {
    if (i % 40 === 0) {
      if (i % 3000 === 0) way = rnd() < 0.5 ? -1 : 1;
      const r = rnd();
      const dir = r < 0.7 ? way : r < 0.85 ? -way : 0;
      input = { ...idle(), left: dir < 0, right: dir > 0, jump: rnd() < 0.4 };
    }
    // Stuck for good? He digs the way open, as a child would.
    if (i % 300 === 0) {
      if (p.ride && Math.abs(W.wrapDeltaX(was, p.x)) < 1) {
        for (const dx of [1.1, 2]) for (let y = FLOOR - 9; y <= FLOOR + 1; y++) put(world, W.wrapX(Math.floor(p.x + way * dx)), y, y < FLOOR ? BLOCK.AIR : BLOCK.DIRT);
      }
      was = p.x;
    }
    if (!p.ride) { if (!R.mount(world, p, d)) lost++; else mounts++; }
    step(world, p, { ...input });
    if (p.ride) {
      if (inWall(world, p)) bad++;
      if (R.deepWater(world, p.x, p.y) && p.y > FLOOR + 0.2) deep++;
      far = Math.max(far, Math.abs(W.wrapDeltaX(0.5, p.x)));
    }
  }
  ok(!bad && !deep && lost === 0, `seed ${seed}: in a wall ${bad}, in deep water ${deep}, lost ${lost}, got off ${mounts}, roamed ${far.toFixed(0)}`);
}

console.log('\nsaving and death');
{
  const world = flat();
  const { p, d } = rider(world, 100);
  const ents = E.makeEntityState();
  ents.animals.push(d);
  const data = JSON.parse(JSON.stringify(E.serializeEntities(ents)));
  const back = E.deserializeEntities(data).animals[0];
  ok(data.pets[0].r === 1 && back.ridden && back.kind === 'donkey' && back.x === p.x, 'saved in the saddle');
  p.ride = null; back.ridden = false;
  ok(R.mount(world, p, back), 'and put back on');
  p.hp = -5;
  p.onGround = true;
  updateSurvival({ player: p, world, input: idle(), ui: {}, difficultyId: 'normal' }, DT);
  ok(!p.ride && !back.ridden && back.x === 100.5 && back.y === FLOOR && p.hp === 100, 'death leaves the donkey where he fell');
}

console.log('\nportal room');
{
  const world = flat();
  ok(!!R.rideSpot(world, 200, FLOOR - 1), 'open ground has room');
  for (let x = 190; x < 215; x++) for (let y = FLOOR - 9; y <= FLOOR - 3; y++) put(world, x, y, BLOCK.STONE);
  ok(R.rideSpot(world, 200, FLOOR - 1) === null, 'a low room has none');
}

console.log(failed ? `\n${failed} FAILED` : '\nall donkey tests passed');
process.exit(failed ? 1 : 0);

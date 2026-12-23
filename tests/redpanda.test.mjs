/** Red pandas: where they live, befriending, moods, saving and their pictures. */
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
const { BLOCK } = await load('js/content/blocks.js');
const { isBambooForest } = await load('js/world/land.js');
const E = await load('js/entities/state.js');
const M = await load('js/entities/mobs.js');
const A = await load('js/entities/animals.js');
const I = await load('js/inventory/inventory.js');
const { drawCreature } = await load('js/entities/draw.js');
const { itemInfo } = await load('js/interact/bagOps.js');

const NOON = 0.5;
const player = (x, y) => ({ x, y, w: 0.6, h: 1.55, godMode: false, facing: 1 });
function bag(...slots) {
  const inv = I.makeInventory();
  slots.forEach(([id, count], i) => { inv.hotbar[i] = { id, count }; });
  return inv;
}

console.log('\nthey live in the Bamboo Forest and nowhere else');
{
  for (const [w, seed] of [[1024, 3], [4096, 777], [4096, 12], [8192, 5], [16384, 99]]) {
    S.applyWorldSize(w);
    const world = W.generateWorld(seed);
    let inside = 0, outside = 0, mostNear = 0;
    let spot = -1;
    for (let x = 0; x < w && spot < 0; x++) {
      if (isBambooForest(world, x) && isBambooForest(world, x - 30) && isBambooForest(world, x + 30) && A.grassSpot(world, x)) spot = x;
    }
    for (const at of [spot, (spot + (w >> 1)) % w, w >> 1]) {
      for (let n = 0; n < 40; n++) {
        const ents = E.makeEntityState();
        const g = world.surface[at] + 1;
        A.updateAnimals(ents, world, player(at + 0.5, g), bag(), 0.01, NOON);
        const pandas = ents.animals.filter(a => a.kind === 'redpanda');
        mostNear = Math.max(mostNear, pandas.length);
        for (const a of pandas) { if (isBambooForest(world, a.x)) inside++; else outside++; }
      }
    }
    ok(inside > 0 && outside === 0, `${w}/${seed}: ${inside} seen in the bamboo, ${outside} elsewhere`);
    ok(mostNear <= A.PANDA_WILD, `no more than ${A.PANDA_WILD} wild ones about (${mostNear})`);
  }
}

S.applyWorldSize(1024);
const FLOOR = 60;
function flat() {
  const world = W.generateWorld(1);
  for (let x = 0; x < S.WORLD_W; x++) {
    for (let y = 0; y < FLOOR + 6; y++) W.setTile(world, x, y, y < FLOOR ? BLOCK.AIR : y === FLOOR ? BLOCK.GRASS : BLOCK.DIRT);
    world.surface[x] = FLOOR;
  }
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}
const still = () => { const e = E.makeEntityState(); e.animalsSeeded = true; e.animalT = 1e9; return e; };

console.log('\nbefriending with bamboo');
{
  const world = flat();
  const ents = still();
  const a = A.makeAnimal('redpanda', 100.5, FLOOR);
  ents.animals.push(a);
  const p = player(101.5, FLOOR);
  ok(A.animalVerb(a, bag(['wheat', 5]), 0) === null && A.useAnimal(ents, world, a, bag(), p) === null, 'a wild one wants nothing but bamboo');
  const inv = bag([BLOCK.BAMBOO, 10]);
  ok(A.animalVerb(a, inv, 0) === 'Feed', 'holding bamboo, the button says Feed');
  a.state = 'nap';
  let feeds = 0;
  let last = null;
  while (!a.tame && feeds < 5) { a.eatT = 0; last = A.useAnimal(ents, world, a, inv, p); feeds++; }
  ok(a.tame && feeds <= 3 && I.countItem(inv, BLOCK.BAMBOO) === 10 - feeds && a.loveT > 0 && a.state !== 'nap',
    `friends after ${feeds} canes, with hearts, and awake`);
  ok(A.PANDA_NAMES.includes(a.name) && last.msg.includes(a.name), `named ${a.name}`);
  const empty = bag();
  a.loveT = 0;
  const pat = A.useAnimal(ents, world, a, empty, p);
  ok(A.animalVerb(a, empty, 0) === 'Pet' && pat.ok && !pat.gift && a.loveT > 0 && I.countItem(empty, BLOCK.BAMBOO) === 0,
    'a friend can be petted, and gives nothing away');
  const names = new Set([a.name]);
  for (let i = 0; i < 8; i++) {
    const b = A.makeAnimal('redpanda', 90 + i, FLOOR);
    ents.animals.push(b);
    const food = bag([BLOCK.BAMBOO, 10]);
    while (!b.tame) { b.eatT = 0; A.useAnimal(ents, world, b, food, p); }
    names.add(b.name);
  }
  ok(names.size === 9, 'each friend has a name of its own');
  while (A.tameCount(ents) < A.MAX_TAME) ents.animals.push(Object.assign(A.makeAnimal('sheep', 50, FLOOR), { tame: true }));
  const more = A.makeAnimal('redpanda', 120.5, FLOOR);
  ents.animals.push(more);
  const food = bag([BLOCK.BAMBOO, 10]);
  for (let i = 0; i < 6; i++) { more.eatT = 0; A.useAnimal(ents, world, more, food, p); }
  ok(!more.tame && A.tameCount(ents) === A.MAX_TAME, 'the same cap as the other animals');
}

console.log('\nfollowing, moods and saving');
{
  const world = flat();
  const ents = still();
  const a = Object.assign(A.makeAnimal('redpanda', 100.5, FLOOR), { tame: true, name: 'Momo' });
  ents.animals.push(a);
  const inv = bag([BLOCK.BAMBOO, 10]);
  for (let i = 0; i < 200; i++) A.updateAnimals(ents, world, player(108.5, FLOOR), inv, 0.05, NOON);
  ok(Math.abs(a.x - 108.5) < 2, `follows him when he holds bamboo (${a.x.toFixed(1)})`);
  const seen = new Set();
  for (let i = 0; i < 100; i++) { A.pandaMood(a, true, i / 100); seen.add(a.state); }
  ok(['walk', 'sit', 'munch', 'nap', 'idle'].every(s => seen.has(s)), 'by day it walks, sits, munches, naps and looks about');
  const night = new Set();
  for (let i = 0; i < 100; i++) { A.pandaMood(a, false, i / 100); night.add(a.state); }
  ok(!night.has('nap'), 'naps are a daytime thing');
  const calm = bag();
  for (let i = 0; i < 6000; i++) A.updateAnimals(ents, world, player(108.5, FLOOR), calm, 0.05, NOON);
  ok(Math.abs(W.wrapDeltaX(a.homeX, a.x)) < 8 && a.y === FLOOR, 'left alone it stays about home, on the ground');
  const back = M.deserializeEntities(JSON.parse(JSON.stringify(M.serializeEntities(ents))));
  const b = back.animals[0];
  ok(b.kind === 'redpanda' && b.tame && b.name === 'Momo' && Math.abs(b.x - a.x) < 1e-6, 'the friend is saved with its name');
  const wild = still();
  wild.animals.push(A.makeAnimal('redpanda', 100.5, FLOOR));
  ok(!A.saveAnimals(wild).length, 'wild ones are not saved');
}

console.log('\nharm rules are those of the other animals');
{
  const ents = still();
  const friend = Object.assign(A.makeAnimal('redpanda', 101.2, FLOOR), { tame: true });
  ents.animals.push(friend);
  ents.hostiles = [];
  for (let i = 0; i < 20; i++) M.tryMeleeAttack(player(100.5, FLOOR), bag(['iron_sword', 1]), ents, {});
  ok(ents.animals.includes(friend) && friend.hp === friend.maxHp, 'a friend cannot be hurt');
}

console.log('\na world with no bamboo');
{
  S.applyWorldSize(1024);
  const world = flat();
  delete world.biome;
  const ents = E.makeEntityState();
  for (let i = 0; i < 2000; i++) A.updateAnimals(ents, world, player(100.5, FLOOR), bag(), 1, NOON);
  ok(ents.animals.length > 0 && ents.animals.every(a => a.kind !== 'redpanda'), 'other animals as ever, no red pandas');
}

console.log('\npictures');
{
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...args) => { calls.push(k); return { addColorStop() {} }; }),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  for (const state of ['idle', 'walk', 'sit', 'munch', 'eat', 'nap']) {
    const a = Object.assign(A.makeAnimal('redpanda', 0, 0), { state, moving: state === 'walk', tame: true, loveT: 1 });
    calls.length = 0;
    let err = null;
    try { for (const facing of [1, -1]) drawCreature(ctx, { ...a, facing }, 50, 50, 40); } catch (e) { err = e; }
    ok(!err && calls.length > 40, `${state} draws` + (err ? ': ' + err.message : ''));
  }
  ok(itemInfo({ id: BLOCK.BAMBOO }).includes('panda'), 'bamboo says who likes it');
}

process.exit(failed ? 1 : 0);

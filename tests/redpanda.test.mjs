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
  ok(['walk', 'sit', 'munch', 'nap', 'rear', 'idle'].every(s => seen.has(s)), 'by day it walks, sits, munches, naps, stands tall and looks about');
  const night = new Set();
  for (let i = 0; i < 100; i++) { A.pandaMood(a, false, i / 100); night.add(a.state); }
  ok(!night.has('nap'), 'naps are a daytime thing');
  for (const day of [true, false]) {
    let up = 0, secs = true;
    for (let i = 0; i < 100; i++) {
      A.pandaMood(a, day, i / 100);
      if (a.state === 'rear') { up++; secs = secs && a.timer >= 2 && a.timer <= 3; }
    }
    ok(up >= 8 && up <= 12 && secs, `${day ? 'by day' : 'at night'} about one mood in ten is standing tall, for a few seconds (${up}%)`);
  }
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

console.log('\nstanding up on its hind legs');
{
  const world = flat();
  const calm = bag();
  const realRandom = Math.random;
  Math.random = () => 0.99;   // moods stay at looking about, so only he sets it off
  const setup = (o = {}) => {
    const ents = still();
    const a = Object.assign(A.makeAnimal('redpanda', 100.5, FLOOR), { timer: 1e9 }, o);
    ents.animals.push(a);
    return { ents, a };
  };
  const run = (ents, at, secs, inv = calm) => {
    let up = 0;
    for (let i = 0; i < secs * 20; i++) {
      A.updateAnimals(ents, world, player(at, FLOOR), inv, 0.05, NOON);
      if (ents.animals[0].state === 'rear') up += 0.05;
    }
    return up;
  };

  let { ents, a } = setup({ state: 'walk' });
  run(ents, 112, 0.2);
  a.state = 'walk';
  run(ents, 104, 0.05);
  const x = a.x;
  ok(a.state === 'rear' && a.facing === 1 && !a.moving, 'coming near surprises it: it stops, faces him and stands');
  const up = run(ents, 104, 6);
  ok(Math.abs(up - 2.5) < 0.3 && a.x === x, `for a moment, without a step (${up.toFixed(1)} s)`);
  a.timer = 1e9; a.state = 'idle';
  run(ents, 112, 1);
  ok(run(ents, 104, 1) === 0, 'not again so soon');
  run(ents, 112, 20);
  a.timer = 1e9; a.state = 'idle';
  ok(run(ents, 104, 1) > 0, 'but again after a while');

  ({ ents, a } = setup());
  ok(run(ents, 103, 2) === 0, 'no surprise at someone who was there all along');
  for (const state of ['nap', 'munch']) {
    ({ ents, a } = setup({ state }));
    run(ents, 112, 0.2);
    ok(run(ents, 104, 1) === 0, `no surprise during a ${state}`);
  }
  ({ ents, a } = setup({ tame: true }));
  run(ents, 112, 0.2);
  ok(run(ents, 104, 1, bag([BLOCK.BAMBOO, 3])) === 0, 'nor while he leads it with bamboo');

  W.setTile(world, 100, FLOOR - 2, BLOCK.STONE);
  ({ ents, a } = setup());
  run(ents, 112, 0.2);
  ok(run(ents, 104, 1) === 0, 'never under a low ceiling');
  a.state = 'rear';
  run(ents, 112, 0.05);
  ok(a.state !== 'rear', 'and built over, it comes down');
  W.setTile(world, 100, FLOOR - 2, BLOCK.AIR);

  ({ ents, a } = setup({ tame: true, name: 'Momo' }));
  const p = player(101.5, FLOOR);
  run(ents, 101.5, 0.2);
  A.useAnimal(ents, world, a, calm, p);
  ok(run(ents, 101.5, 1.3) === 0 && a.loveT > 0, 'a pat shows first as a pat');
  run(ents, 101.5, 0.3);
  ok(a.state === 'rear' && a.loveT === 0, 'then it stands up happily');
  const saved = JSON.stringify(A.saveAnimals(ents));
  ok(Object.keys(JSON.parse(saved)[0]).sort().join() === 'home,k,n,ready,x,y', 'nothing about it is saved');
  A.useAnimal(ents, world, a, calm, p);
  ok(a.state !== 'rear', 'petted while up, it comes down at once');
  Math.random = realRandom;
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
  for (const state of ['idle', 'walk', 'sit', 'munch', 'eat', 'nap', 'rear']) {
    const a = Object.assign(A.makeAnimal('redpanda', 0, 0), { state, moving: state === 'walk', tame: true, loveT: 1 });
    calls.length = 0;
    let err = null;
    try { for (const facing of [1, -1]) drawCreature(ctx, { ...a, facing }, 50, 50, 40); } catch (e) { err = e; }
    ok(!err && calls.length > 40, `${state} draws` + (err ? ': ' + err.message : ''));
  }
  ok(itemInfo({ id: BLOCK.BAMBOO }).includes('panda'), 'bamboo says who likes it');
}

console.log('\nthe painted sheet');
{
  const fs = await import('fs');
  const Art = await load('js/entities/redpandaArt.js');
  const R = await load('js/entities/redpandaDraw.js');
  const [W0, H0] = Art.SHEET;
  const file = fs.readFileSync(path.join(root, 'art/redpanda.webp'));
  const at = file.indexOf('VP8X');
  ok(at > 0 && file.readUIntLE(at + 12, 3) + 1 === W0 && file.readUIntLE(at + 15, 3) + 1 === H0 && file.length < 420 * 1024,
    `the sheet is ${W0}x${H0} and ${Math.round(file.length / 1024)} KB`);
  const boxes = Object.entries(Art.BOXES);
  ok(boxes.every(([, [x, y, w, h]]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= W0 && y + h <= H0),
    'every box is inside the picture and not empty');
  ok(Object.keys(R.POSES).every(n => Art.BOXES[n]), 'every pose has its box');
  ok([0.05, 0.2, 0.33, 0.7, 1.4].every(r => Art.copyScale(r) >= Math.min(1, r) && Art.copyScale(r) <= Math.min(1, r * 1.13)),
    'shrunk copies are never smaller than the screen needs, nor much bigger');

  const base = (o) => ({ moving: false, state: 'idle', loveT: 0, tame: false, ...o });
  const table = [
    [base({ moving: true }), 5, false, 'walk'], [base({ state: 'eat', loveT: 1 }), 5, false, 'munch'],
    [base({ state: 'sit', loveT: 1 }), 5, false, 'petted'], [base({ state: 'sit' }), 5, false, 'sit'],
    [base({ state: 'munch' }), 5, false, 'munch'], [base({ state: 'nap' }), 5, false, 'nap'],
    [base({}), 5, false, 'stand'], [base({}), 11, false, 'back'], [base({ state: 'rear' }), 5, false, 'rear'],
    [base({ state: 'rear', loveT: 1 }), 5, false, 'petted'], [base({ tame: true }), 1, false, 'stand'],
    [base({}), 1, false, 'stand'], [base({ moving: true }), 5, true, 'leap'],
  ];
  ok(table.every(([m, t, air, want]) => R.pickPose(m, t, air) === want), 'every state picks its picture');

  // A canvas that only keeps the sums, to see where the sheet lands.
  const fake = { complete: true, naturalWidth: W0 };
  let drawn = [];
  const stack = [];
  let M0 = [1, 0, 0, 1, 0, 0];
  const mul = (a, b, c, d, e, f) => {
    const [A0, B, C, D, E0, F] = M0;
    M0 = [A0 * a + C * b, B * a + D * b, A0 * c + C * d, B * c + D * d, A0 * e + C * f + E0, B * e + D * f + F];
  };
  const pt = (x, y) => [M0[0] * x + M0[2] * y + M0[4], M0[1] * x + M0[3] * y + M0[5]];
  const own = {
    save: () => stack.push(M0), restore: () => { M0 = stack.pop(); },
    translate: (x, y) => mul(1, 0, 0, 1, x, y), scale: (x, y) => mul(x, 0, 0, y, 0, 0),
    rotate: (a) => mul(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0), transform: mul,
    getTransform: () => ({ a: M0[0], b: M0[1], c: M0[2], d: M0[3], e: M0[4], f: M0[5] }),
    drawImage: (img, ...r) => {
      if (img !== fake) return;
      const [sx, sy, , sh, x, y, w, h] = r;
      const name = boxes.find(([, b]) => b[0] === sx && sy >= b[1] && sy < b[1] + b[3])[0];
      drawn.push({ name, rows: sh, origin: pt(0, 0), pts: [pt(x, y), pt(x + w, y), pt(x, y + h), pt(x + w, y + h)] });
    },
  };
  const ctx = new Proxy(own, {
    get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  let clock = 5000;
  const realNow = performance.now.bind(performance);
  const realRandom = Math.random;
  performance.now = () => clock;
  Math.random = () => 0;
  Art.useSheet(fake);
  const TS = 100;
  const shot = (m) => { drawn = []; M0 = [1, 0, 0, 1, 0, 0]; R.drawRedPanda(ctx, m, TS); return drawn; };

  let footed = true, sized = true, clean = true;
  const heights = [];
  for (const o of [{}, { moving: true, state: 'walk' }, { state: 'sit' }, { state: 'munch' }, { state: 'eat' },
    { state: 'nap' }, { loveT: 1 }, { hopT: 1e-6 }]) {
    for (const tame of [true, false]) {
      clock = 5000;
      const m = Object.assign(A.makeAnimal('redpanda', 10, 20), { state: 'idle', tame }, o);
      const before = JSON.stringify(m);
      const pts = shot(m).flatMap(d => (d.name.includes('leg') ? [d.origin] : d.pts));
      const unit = m.h * TS / 100;
      const low = Math.max(...pts.map(p => p[1])) / unit;
      const tall = -Math.min(...pts.map(p => p[1])) / unit;
      if (Math.abs(low) > 4) { footed = false; console.log('    feet', JSON.stringify(o), low); }
      if (tall < 90 || tall > 135) { sized = false; console.log('    tall', JSON.stringify(o), tall); }
      heights.push(Math.round(tall));
      if (JSON.stringify(m) !== before) clean = false;
    }
  }
  ok(footed, 'all poses stand on the same foot line');
  ok(sized, `one size for all (${Math.min(...heights)} to ${Math.max(...heights)} units tall)`);
  ok(clean, 'drawing writes nothing to the animal, so no timing is saved');

  // Seen twice, a moment apart, so it is past the halfway picture.
  const settled = (o) => {
    const m = Object.assign(A.makeAnimal('redpanda', 10, 20), { state: 'idle' }, o);
    clock = 5000; shot(m); clock = 6000;
    return { m, d: shot(m)[0] };
  };
  const height = (d) => -Math.min(...d.pts.map(p => p[1]));
  const foot = (d) => Math.max(...d.pts.map(p => p[1]));
  const sit = settled({ state: 'sit' }).d;
  const tall = settled({ state: 'rear' }).d;
  ok(tall.name === 'rear' && height(tall) > 1.25 * height(sit) && Math.abs(foot(tall) - foot(sit)) < 4,
    `standing is taller than sitting (${(height(tall) / TS).toFixed(2)} tiles), feet on the same line`);
  ok(settled({ state: 'rear', tame: true }).d.name === 'rearHappy', 'a friend stands up happily');
  const three = ['rear', 'rearShut', 'rearHappy'];
  ok(new Set(three.map(n => Art.BOXES[n].slice(2) + ' ' + R.POSES[n].ax)).size === 1, 'the three tall pictures share a size and a foot place');
  const way = (() => {
    const m = Object.assign(A.makeAnimal('redpanda', 10, 20), { state: 'sit' });
    const seq = [];
    clock = 5000; shot(m);
    for (const [state, wait] of [['rear', 10], ['rear', 100], ['rear', 100], ['sit', 10], ['sit', 200]]) {
      m.state = state; clock += wait; seq.push(shot(m)[0].name);
    }
    return seq.join();
  })();
  ok(way === 'rise,rise,rear,rise,sit', 'it goes up and comes down by way of halfway (' + way + ')');

  for (const speed of [0.9, 1.53]) {
    clock = 20000;
    const m = Object.assign(A.makeAnimal('redpanda', 10, 20), { state: 'walk', moving: true, facing: 1 });
    const unit = m.h * TS / 100;
    let slid = 0, lifted = 0, last = null;
    for (let i = 0; i < 200; i++) {
      const hind = shot(m).filter(d => d.name === 'hindleg')[1].origin;   // the near one
      const dist = R.toSheet(speed * i / 60, m.h);
      const down = ((dist / R.CYCLE) % 1) < R.DUTY;
      if (-hind[1] / unit > 3) lifted++;
      const world = m.x * TS + hind[0];
      if (down && last != null) slid = Math.max(slid, Math.abs(world - last));
      last = down ? world : null;
      m.x += speed / 60;
      clock += 1000 / 60;
    }
    ok(slid < 0.05 * TS * speed / 60 && lifted > 30, `at ${speed} tiles a second a planted paw stays put (${slid.toFixed(3)} px) and lifts to step`);
  }
  const order = R.LEGS.map(l => l.off).sort();
  ok(order.join() === '0,0.25,0.5,0.75', 'four beats, a leg at a time');

  Art.useSheet(null);
  ok(!Art.pandaArtReady() && shot(A.makeAnimal('redpanda', 0, 0)).length === 0, 'without the picture it is drawn in code');
  performance.now = realNow;
  Math.random = realRandom;
}

process.exit(failed ? 1 : 0);

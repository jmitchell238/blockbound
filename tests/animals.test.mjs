/** Sheep, chickens, cows and the fence: taming, gifts, saving, and staying put. */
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
const { BLOCK, isWalkThrough } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { blocksWay, bodySolid } = await load('js/world/trees.js');
const E = await load('js/entities/state.js');
const A = await load('js/entities/animals.js');
const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/use.js');
const { itemName } = await load('js/content/items.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { hasItemArt } = await load('js/render/items.js');
const { drawCreature } = await load('js/entities/draw.js');

const NOON = 0.5;
S.applyWorldSize(1024);
const FLOOR = 60;

/** A flat grass floor with open sky. */
function flat() {
  const w = S.WORLD_W;
  const world = W.generateWorld(1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < FLOOR + 6; y++) W.setTile(world, x, y, y < FLOOR ? BLOCK.AIR : y === FLOOR ? BLOCK.GRASS : BLOCK.DIRT);
    world.surface[x] = FLOOR;
  }
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}
const player = (x) => ({ x, y: FLOOR, w: 0.6, h: 1.55, godMode: false, facing: 1, attackCd: 0, invuln: 0, hp: 100, maxHp: 100, hunger: 10, maxHunger: 100, energy: 10, maxEnergy: 100 });
function bag(...slots) {
  const inv = I.makeInventory();
  slots.forEach(([id, count], i) => { inv.hotbar[i] = { id, count }; });
  return inv;
}
const still = () => { const e = E.makeEntityState(); e.animalsSeeded = true; e.animalT = 1e9; return e; };

console.log('\nitems');
{
  ok(BLOCK.FENCE === 61 && isWalkThrough(BLOCK.FENCE), 'fence is block 61, walked past like furniture');
  ok(RECIPES.some(r => r.out[0] === BLOCK.FENCE) && RECIPES.some(r => r.out[0] === 'cooked_egg' && r.station === 'cook'), 'recipes');
  const cat = creativeCatalog();
  for (const id of [BLOCK.FENCE, 'wool', 'egg', 'cooked_egg', 'bucket_milk']) {
    ok(cat.includes(id) && itemName(id) !== String(id) && itemInfo({ id }).length < 45, `${itemName(id)}: catalogue (${creativeGroup(id)}), "${itemInfo({ id })}"`);
  }
  ok(['wool', 'egg', 'cooked_egg', 'bucket_milk'].every(hasItemArt), 'item pictures');
  const inv = bag(['bucket_milk', 1]);
  const p = player(0);
  const r = U.tryEat(inv, p);
  ok(r.ok && p.hunger === 50 && I.countItem(inv, 'bucket') === 1 && I.countItem(inv, 'bucket_milk') === 0, 'milk fills hunger and returns the bucket');
}

console.log('\ntaming, gifts and the cap');
{
  const world = flat();
  for (const [kind, food, gift, n] of [['sheep', 'wheat', 'wool', 2], ['chicken', 'seed_carrot', 'egg', 1], ['cow', 'wheat', 'bucket_milk', 1]]) {
    const ents = still();
    const a = A.makeAnimal(kind, 100.5, FLOOR);
    ents.animals.push(a);
    const p = player(101.5);
    const inv = bag([food, 10], ['bucket', 1]);
    let feeds = 0;
    while (!a.tame && feeds < 5) { a.eatT = 0; A.useAnimal(ents, world, a, inv, p); feeds++; }
    ok(a.tame && feeds >= 1 && feeds <= 3 && I.countItem(inv, food) === 10 - feeds, `${kind} tame after ${feeds} feeds, ${feeds} eaten`);
    inv.selected = 3;
    world.meta.clock = 50;
    const got = A.useAnimal(ents, world, a, inv, p);
    ok(got.ok && I.countItem(inv, gift) === n, `${kind} gives ${n} ${gift}`);
    if (kind === 'cow') ok(I.countItem(inv, 'bucket') === 0, 'the bucket was used');
    ok(!A.useAnimal(ents, world, a, inv, p).ok && I.countItem(inv, gift) === n, 'not twice in a row');
    A.updateAnimals(ents, world, p, inv, 0.02, NOON);
    ok(a.shorn === (kind === 'sheep'), 'shorn only for the sheep');
    world.meta.clock += A.ANIMALS[kind].wait;   // sleeping and time both move the clock
    if (kind === 'cow') I.addItem(inv, 'bucket', 1);
    ok(A.useAnimal(ents, world, a, inv, p).ok && I.countItem(inv, gift) === n * 2, `${kind} gives again later`);
    // full bag
    world.meta.clock += 1000;
    const full = I.makeInventory();
    for (const list of [full.hotbar, full.bag]) list.forEach((_, i) => { list[i] = { id: BLOCK.DIRT, count: 99 }; });
    if (kind === 'cow') full.bag[0] = { id: 'bucket', count: 2 };
    const no = A.useAnimal(ents, world, a, full, p);
    ok(!no.ok && /full/.test(no.msg) && a.ready <= world.meta.clock && I.countItem(full, gift) === 0, 'a full bag gets nothing and says so');
    if (kind === 'cow') ok(!A.useAnimal(ents, world, a, I.makeInventory(), p).ok, 'no bucket, no milk');
  }
  const ents = still();
  for (let i = 0; i < A.MAX_TAME; i++) ents.animals.push(Object.assign(A.makeAnimal('cow', 90, FLOOR), { tame: true }));
  const extra = A.makeAnimal('sheep', 100, FLOOR);
  extra.need = 1;
  ents.animals.push(extra);
  const inv = bag(['wheat', 5]);
  const r = A.useAnimal(ents, world, extra, inv, player(100));
  ok(!r.ok && !extra.tame && I.countItem(inv, 'wheat') === 5 && r.msg.includes('24'), `cap: "${r.msg}"`);
}

console.log('\nhitting');
{
  const world = flat();
  const ents = still();
  const tame = Object.assign(A.makeAnimal('sheep', 100.9, FLOOR), { tame: true });
  const wild = A.makeAnimal('cow', 101.1, FLOOR);
  ents.animals.push(tame, wild);
  const p = player(100.3);
  for (let i = 0; i < 5; i++) { p.attackCd = 0; E.tryMeleeAttack(p, bag(['iron_sword', 1]), ents, world); }
  ok(tame.hp === 8 && ents.animals.includes(tame), 'a tame animal cannot be hurt');
  ok(!ents.animals.includes(wild) && ents.drops.some(d => d.id === 'apple'), 'a wild one is hunted like a rabbit');
  ok(A.findAnimalAtTile(ents, 100, FLOOR - 1) === tame && !A.findAnimalAtTile(ents, 102, FLOOR - 1)
    && !A.findAnimalAtTile(ents, 100, FLOOR), 'a tap beside or below it reaches the block');
}

console.log('\ncrowding');
{
  const ents = still();
  const cow = Object.assign(A.makeAnimal('cow', 100.5, FLOOR), { tame: true });
  const hen = A.makeAnimal('chicken', 100.9, FLOOR);
  ents.animals.push(cow, hen);
  const inv = bag(['seed_wheat', 3], ['bucket', 1]);
  ok(A.findAnimalAtTile(ents, 100, FLOOR - 1, inv, 0) === hen && A.nearAnimal(ents, player(100.5), inv, 0) === hen,
    'with seeds in hand the hen wins over the cow standing on her');
}

console.log('\nsaving');
{
  const old = { drops: [], critters: [{ x: 5, y: 60, vx: 1, kind: 'rabbit', hp: 8, facing: 1 }], hostiles: [] };
  const back = E.serializeEntities(E.deserializeEntities(old));
  ok(!('pets' in back) && !('animals' in back) && Object.keys(back).join() === 'drops,critters,hostiles', 'an old save is written back without new fields');
  const ents = still();
  ents.animals.push(A.makeAnimal('cow', 7, 60), Object.assign(A.makeAnimal('chicken', 9.5, 58), { tame: true, homeX: 11, ready: 321 }));
  const data = JSON.parse(JSON.stringify(E.serializeEntities(ents)));
  const again = E.deserializeEntities(data).animals;
  ok(again.length === 1 && again[0].tame && again[0].kind === 'chicken' && again[0].x === 9.5 && again[0].y === 58
    && again[0].homeX === 11 && again[0].ready === 321, 'only the tame one comes back, as it was');
  ok(E.deserializeEntities({ pets: Array(40).fill(data.pets[0]) }).animals.length === A.MAX_TAME, 'the cap holds on load');
}

console.log('\nfence');
{
  const world = flat();
  for (const x of [95, 106]) W.setTile(world, x, FLOOR - 1, BLOCK.FENCE);
  ok(bodySolid(world, 95, FLOOR - 1) && !blocksWay(world, 95, FLOOR - 1), 'he walks in front of it; tap-to-walk sees it open');
  const ents = still();
  for (const [k, x] of [['sheep', 98], ['chicken', 100], ['cow', 103]]) ents.animals.push(A.makeAnimal(k, x, FLOOR));
  let out = 0;
  const p = player(130);
  for (let i = 0; i < 12000; i++) {
    A.updateAnimals(ents, world, p, bag(), 0.05, NOON);
    for (const a of ents.animals) if (a.x < 96 || a.x > 106 || a.y !== FLOOR) out++;
  }
  ok(out === 0, 'ten minutes in a pen: nobody got out');
  // led by food, still not through
  ents.animals.forEach(a => { a.tame = true; });
  p.x = 108.5;
  for (let i = 0; i < 400; i++) A.updateAnimals(ents, world, p, bag(['wheat', 1]), 0.05, NOON);
  ok(ents.animals.every(a => a.x < 106), 'following food does not take them over it');
  const z = E.makeEntityState();
  const zed = E.makeMob('zombie', 111, FLOOR);
  z.hostiles.push(zed);
  p.x = 104.5;
  let bites = 0;
  for (let i = 0; i < 600; i++) { bites += E.updateHostiles(z, world, p, 0.05, 0, {}).length; z.hostiles.length > 1 && (z.hostiles.length = 1); }
  ok(z.hostiles[0] === zed && zed.x > 107 && bites === 0, `a zombie is stopped at the fence (x ${zed.x.toFixed(2)})`);
}

console.log('\nfollowing');
{
  const world = flat();
  for (let x = 104; x < 130; x++) W.setTile(world, x, FLOOR - 1, BLOCK.DIRT);   // a step up
  const ents = still();
  const a = Object.assign(A.makeAnimal('cow', 100.5, FLOOR), { tame: true });
  ents.animals.push(a);
  const p = player(110.5);
  p.y = FLOOR - 1;
  for (let i = 0; i < 300; i++) A.updateAnimals(ents, world, p, bag(['wheat', 1]), 0.05, NOON);
  ok(Math.abs(a.x - p.x) < 2 && a.y === FLOOR - 1, 'follows the wheat up a step');
  for (let i = 0; i < 2000; i++) A.updateAnimals(ents, world, p, bag(), 0.05, NOON);
  ok(Math.abs(a.homeX - 110) < 3 && Math.abs(a.x - a.homeX) < 6, 'then stays about where it was led');
  p.x = 100.5; p.y = FLOOR;
  for (let i = 0; i < 100; i++) A.updateAnimals(ents, world, p, bag(), 0.05, NOON);
  ok(a.x > 104, 'and does not follow without the wheat');
}

console.log('\nlong runs on real worlds');
for (const seed of [1, 123, 777, 4242, 99999]) {
  const world = W.generateWorld(seed);
  world.meta = world.meta || { clock: 0 };
  const ents = E.makeEntityState();
  let x = 200;
  while (!A.grassSpot(world, x)) x++;
  const p = player(x + 0.5);
  p.y = A.grassSpot(world, x).y;
  let stuck = 0;
  let fell = 0;
  let seen = 0;
  const turns = new Map();
  for (let i = 0; i < 24000; i++) {
    A.updateAnimals(ents, world, p, bag(), 0.05, NOON);
    seen = Math.max(seen, ents.animals.length);
    if (i % 20) continue;
    for (const a of ents.animals) {
      if (blocksWay(world, Math.floor(a.x), Math.floor(a.y - 0.01))) stuck++;
      if (a.y >= world.surface[Math.floor(a.x)] + 12) fell++;
      const t = turns.get(a) || { f: a.facing, n: 0 };
      if (t.f !== a.facing) { t.n++; t.f = a.facing; }
      turns.set(a, t);
    }
  }
  const worst = Math.max(0, ...[...turns.values()].map(t => t.n));
  ok(seen > 0 && seen <= A.WILD_CAP && !stuck && !fell && worst < 700, `seed ${seed}: 20 minutes, up to ${seen} animals, stuck ${stuck}, fell ${fell}, most turns ${worst}`);
}

console.log('\nsafe once fed');
{
  const world = flat();
  const ents = still();
  ents.animals.push(Object.assign(A.makeAnimal('sheep', 100.6, FLOOR), { fed: 1 }), A.makeAnimal('sheep', 100.6, FLOOR));
  const p = player(100);
  for (let i = 0; i < 5; i++) { p.attackCd = 0; E.tryMeleeAttack(p, bag(['iron_sword', 1]), ents, world); }
  ok(ents.animals.length === 1 && ents.animals[0].fed === 1, 'one he has begun to feed cannot be hurt; a wild one can');
}

console.log('\ncost');
{
  const world = flat();
  for (const x of [80, 121]) W.setTile(world, x, FLOOR - 1, BLOCK.FENCE);
  const ents = still();
  for (let i = 0; i < A.MAX_TAME; i++) ents.animals.push(Object.assign(A.makeAnimal(A.ANIMAL_KINDS[i % 3], 82 + i * 1.5, FLOOR), { tame: true, loveT: 1 }));
  const p = player(100);
  const t0 = performance.now();
  for (let i = 0; i < 5000; i++) A.updateAnimals(ents, world, p, bag(), 0.016, NOON);
  const sim = (performance.now() - t0) / 5000;
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
  const t1 = performance.now();
  for (let i = 0; i < 200; i++) for (const a of ents.animals) drawCreature(ctx, a, 100, 100, 32);
  const draw = (performance.now() - t1) / 200;
  ok(sim < 1, `24 animals: ${sim.toFixed(3)} ms to move, ${draw.toFixed(3)} ms of drawing calls (stub canvas) a frame`);
}

process.exit(failed ? 1 : 0);

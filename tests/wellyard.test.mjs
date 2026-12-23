/** The wishing well, the Well Bucket and Well Post, the background fence, the Fence Gate, and the animal yards. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

globalThis.window = globalThis;
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
// Animals choose at random: a fixed list of choices, the same every run.
let seed = 20;
Math.random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const { BLOCK, BLOCK_META, WOODS, TIMBER, oakOf, inWood, isGate } = await load('js/content/blocks.js');
const { WALL, WALL_TYPES, isFenceWall } = await load('js/content/walls.js');
const { RECIPES } = await load('js/content/recipes.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { familyOfItem } = await load('js/content/families.js');
const { itemName } = await load('js/content/items.js');
const { DAY_LEN } = await load('js/core/constants.js');
const S = await load('js/core/worldSize.js');
const W = await load('js/world/index.js');
(await load('js/world/villages.js')).villageSwitch.on = false;
const P = await load('js/world/prefab.js');
const Shp = await load('js/world/shapes.js');
const Sh = await load('js/world/shelter.js');
const D = await load('js/interact/decor.js');
const Player = await load('js/player/index.js');
const A = await load('js/entities/animals.js');
const Mobs = await load('js/entities/mobs.js');
const M = await load('js/interact/meta.js');
const I = await load('js/input/input.js');
const Nav = await load('js/systems/nav.js');
const Use = await load('js/interact/use.js');
const { getPrefab } = await load('js/content/prefabs.js');

const FOOD = { sheep: 'wheat', cow: 'wheat', donkey: 'carrot', chicken: 'seed_wheat', redpanda: BLOCK.BAMBOO };
S.applyWorldSize(1024);
const G = 60;
/** Flat grass, or land that climbs and falls a tile every few columns. */
function land(hill = false) {
  const w = W.makeWorld(1);
  for (let x = 0; x < w.w; x++) {
    const top = hill ? G - Math.max(-6, Math.min(6, Math.floor((x - 500) / 3))) : G;
    w.surface[x] = top - 1;
    for (let y = top; y < w.h; y++) w.tiles[x + y * w.w] = y === top ? BLOCK.GRASS : y < top + 6 ? BLOCK.DIRT : BLOCK.STONE;
  }
  W.recomputeSkyLight(w);
  return w;
}
function build(id, { hill = false, grow = 1 } = {}) {
  const world = land(hill);
  const pf = getPrefab(id);
  const res = P.placePrefab(world, pf, 500, world.surface[500] + 1, { growDir: grow });
  if (!res.ok) throw new Error(res.reason);
  const b = res.bounds;
  return { world, pf, b, ground: b.y0 + pf.grid.ground };
}

await section('Background fences', () => {
  const kinds = WOODS.map(w => (w === 'oak' ? WALL.FENCE : WALL['FENCE_' + w.toUpperCase()]));
  ok(new Set(kinds).size === WOODS.length && kinds.every(k => k > 0 && k < 256 && isFenceWall(k)), 'one for every wood, each with a number a world can hold');
  ok(Object.keys(WALL_TYPES).every(k => Number(k) < 256) && W.makeWorld(1).walls.BYTES_PER_ELEMENT === 1, 'walls stay one byte');
  const cat = creativeCatalog();
  for (const [i, wood] of WOODS.entries()) {
    const t = WALL_TYPES[kinds[i]];
    const r = RECIPES.find(q => q.out[0] === t.item);
    ok(r && r.station === 'hand' && r.in.length === 1 && r.in[0][0] === inWood(BLOCK.FENCE, wood) && r.out[1] === 4 && r.in[0][2],
      `${t.name}: one ${wood} fence makes four`);
    ok(cat.includes(t.item) && itemName(t.item) === t.name && familyOfItem(t.item).id === 'backfences', `${t.name}: in Creative, named, folded with the others`);
  }
});

await section('A background fence joins up, and its ends are finished', () => {
  const world = land();
  const put = (x, y, k) => W.setWall(world, x, y, k);
  for (let x = 10; x <= 13; x++) put(x, G - 1, WALL.FENCE);
  const m = (x, y = G - 1) => Shp.backFenceMask(world, x, y);
  ok((m(10) & 3) === 2 && (m(13) & 3) === 1, 'an end has no rail on its open side');
  ok((m(11) & 3) === 3 && (m(12) & 3) === 3, 'the middle joins both ways');
  put(20, G - 1, WALL.FENCE_PINE);
  ok((m(20) & 3) === 0, 'one alone is only a post');
  put(14, G - 1, WALL.FENCE_SPRUCE);
  ok((m(13) & 2) && (m(14) & 3) === 1, 'woods join one another');
  W.setTile(world, 9, G - 1, BLOCK.FENCE);
  ok((m(10) & 1) === 1, 'and it reaches to a front fence');
  put(15, G - 1, WALL.WOOD);
  ok((m(14) & 2) === 0, 'but not to a plain back wall');
});

await section('It is only scenery: walked past, and no room is made of it', () => {
  const world = land();
  for (let x = 20; x <= 30; x++) W.setWall(world, x, G - 1, WALL.FENCE);
  const p = Player.makePlayer(18, G);
  const press = { left: false, right: true, up: false, down: false, jump: false, stickX: 0, stickY: 0 };
  for (let i = 0; i < 360; i++) Player.updatePlayer(p, world, { ...press }, 1 / 60, 1);
  ok(p.x > 31 && Math.abs(p.y - G) < 0.05, 'he walks along in front of it');
  const a = A.makeAnimal('cow', 25.5, G);
  a.tame = true;
  const ents = { animals: [a], animalsSeeded: true, animalT: 1e9 };
  const inv = { selected: 0, hotbar: [{ id: 'wheat', count: 1 }], bag: [] };
  for (let i = 0; i < 600; i++) A.updateAnimals(ents, world, { x: 34, y: G }, inv, 1 / 30, 0.5);
  ok(a.x > 31, 'and so does an animal');
  for (let x = 40; x <= 44; x++) W.setTile(world, x, G - 4, BLOCK.PLANKS);
  W.setWall(world, 42, G - 1, WALL.FENCE);
  ok(!Sh.isShelteredAir(world, 42, G - 1), 'under a roof it is still outdoors');
  W.setWall(world, 42, G - 1, WALL.WOOD);
  ok(Sh.isShelteredAir(world, 42, G - 1), 'where a board wall would make a room');
});

await section('Saved and opened again', () => {
  const world = land();
  W.setWall(world, 5, G - 1, WALL.FENCE_CHERRY);
  W.setTile(world, 6, G - 1, BLOCK.WELL_POST);
  W.setTile(world, 7, G - 1, BLOCK.WELL_BUCKET);
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  ok(W.getWall(back, 5, G - 1) === WALL.FENCE_CHERRY && W.getTile(back, 6, G - 1) === BLOCK.WELL_POST
    && W.getTile(back, 7, G - 1) === BLOCK.WELL_BUCKET, 'the fence, post and bucket are all still there');
});

await section('The Well Bucket and Well Post are furniture', () => {
  const cat = creativeCatalog();
  for (const id of [BLOCK.WELL_BUCKET, BLOCK.WELL_POST]) {
    const m = BLOCK_META[id];
    const r = RECIPES.find(q => q.out[0] === id);
    ok(r && r.station === 'hand' && cat.includes(id) && m.drops === id && !m.solid, `${m.name}: made by hand, in Creative, picked up again`);
  }
  const world = land();
  ok(D.decorSupported(world, BLOCK.WELL_POST, 8, G - 1) && !D.decorSupported(world, BLOCK.WELL_POST, 8, G - 3), 'a post stands on the ground, not in the air');
  W.setTile(world, 8, G - 1, BLOCK.WELL_POST);
  W.setTile(world, 8, G - 2, BLOCK.WELL_POST);
  ok(D.stillHeld(world, BLOCK.WELL_POST, 8, G - 2), 'posts stack');
  ok(D.decorSupported(world, BLOCK.WELL_BUCKET, 9, G - 2) && !D.decorSupported(world, BLOCK.WELL_BUCKET, 12, G - 3), 'a bucket hangs from a post, not from nothing');
});

// ── The real player, with keys held or tap-to-walk ──
const press = (o) => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0, ...o });
/** Hold some buttons until `done`, at most ten seconds of game. */
function hold(p, world, keys, done) {
  for (let i = 0; i < 600 && !done(); i++) Player.updatePlayer(p, world, press(keys), 1 / 60, 1);
  return done();
}

/** Tap a spot and let the real tap-to-walk steer him, at most fifteen seconds of game. */
function tap(p, world, tx, ty, done) {
  const input = I.makeInput();
  Nav.setMoveTarget(input, tx, ty);
  for (let i = 0; i < 900 && !done(); i++) {
    I.pollInput(input, 'kids', { x: 0, y: 0, zoom: 1 });
    Nav.applyKidsNav(p, world, input, 1 / 60);
    Player.updatePlayer(p, world, input, 1 / 60, 1);
  }
  return done();
}

// ── Fence Gates ──
const walking = (dir) => ({ left: dir < 0, right: dir > 0, up: false, down: false, jump: false, stickX: 0, stickY: 0 });

/** A fence post at 26, a gate at 30, open ground either side of the gate, and a fed animal between them. */
function gateway(kind, open) {
  const world = land();
  W.setTile(world, 26, G - 1, BLOCK.FENCE);
  W.setTile(world, 30, G - 1, BLOCK.FENCE_GATE);
  if (open) M.toggleDoor(world.meta, 30, G - 1);
  const a = A.makeAnimal(kind, 28.5, G);
  a.tame = true;
  return { world, a };
}

await section('The Fence Gate', () => {
  const cat = creativeCatalog();
  const ids = WOODS.map(w => inWood(BLOCK.FENCE_GATE, w));
  ok(new Set(ids).size === WOODS.length && ids.every((id, i) => id === TIMBER[WOODS[i]].gate && isGate(id)), 'one for every wood');
  for (const [i, wood] of WOODS.entries()) {
    const id = ids[i];
    const r = RECIPES.find(q => q.out[0] === id);
    ok(r && r.station === 'hand' && r.in[0][0] === inWood(BLOCK.PLANKS, wood) && r.in[0][2] && cat.includes(id)
      && BLOCK_META[id].drops === id && familyOfItem(id).id === 'gates' && itemName(id).endsWith('Fence Gate'),
    `${itemName(id)}: made from its own wood, in Creative, folded, picked up as itself`);
  }
  const world = land();
  W.setTile(world, 20, G - 1, BLOCK.PINE_FENCE_GATE);
  const hit = Use.nearInteract(world, world.meta, 19.5, G);
  ok(hit && hit.kind === 'door' && hit.x === 20 && hit.y === G - 1, 'it is worked like a door');
  ok(P.isBuilt(world, 20, G - 1), 'and a tap never digs it');
  ok(W.isSolid(world, 20, G - 1), 'shut, it is solid');
  M.toggleDoor(world.meta, 20, G - 1);
  ok(!W.isSolid(world, 20, G - 1) && !Use.isSolidWorld(world, world.meta, 20, G - 1), 'open, it is not');
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  back.meta = M.deserializeMeta(JSON.parse(JSON.stringify(M.serializeMeta(world.meta))));
  ok(M.isDoorOpen(back.meta, 20, G - 1) && W.getTile(back, 20, G - 1) === BLOCK.PINE_FENCE_GATE, 'it is still open after saving and loading');
  M.toggleDoor(world.meta, 20, G - 1);
  ok(W.isSolid(world, 20, G - 1), 'and shuts again');
  W.setTile(world, 19, G - 1, BLOCK.FENCE);
  ok((Shp.fenceMask(world, 19, G - 1) & 2) === 2, 'the fence beside it joins up');
  W.setWall(world, 21, G - 1, WALL.FENCE);
  ok((Shp.backFenceMask(world, 21, G - 1) & 1) === 1, 'so does a background fence');
});

await section('A shut gate holds, an open one lets through', () => {
  for (const open of [false, true]) {
    const out = [], stuck = [];
    for (const kind of A.ANIMAL_KINDS) {
      const { world, a } = gateway(kind, open);
      const ents = { animals: [a], animalsSeeded: true, animalT: 1e9 };
      const inv = { selected: 0, hotbar: [{ id: FOOD[kind], count: 1 }], bag: [] };
      for (let i = 0; i < 900; i++) A.updateAnimals(ents, world, { x: 36, y: G }, inv, 1 / 30, 0.5);
      (a.x > 31 ? out : stuck).push(kind);
    }
    if (open) ok(!stuck.length, `every animal follows him through an open gate ${stuck.join()}`);
    else ok(!out.length, `no animal gets past a shut one ${out.join()}`);
    const { world } = gateway('cow', open);
    const p = Player.makePlayer(28.5, G);
    for (let i = 0; i < 240; i++) Player.updatePlayer(p, world, walking(1), 1 / 60, 1);
    ok(open ? p.x > 32 : p.x < 30.1, open ? 'he walks through it' : 'it stops him walking');
    const { world: again } = gateway('cow', open);
    const q = Player.makePlayer(28.5, G);
    tap(q, again, 34, G - 1, () => q.x > 33.5);
    ok(open ? q.x > 33.5 : q.x < 30.1, open ? 'tap-to-walk takes him through' : 'and tap-to-walk does not hop it');
    if (!open) {
      const jumper = Player.makePlayer(28.5, G);
      ok(hold(jumper, again, { right: true, jump: true }, () => jumper.x > 32), 'though he can jump it on purpose');
    }
    const rabbit = Mobs.makeMob('rabbit', 28, G);
    rabbit.vx = 1;
    let far = 0;
    for (let i = 0; i < 600; i++) { Mobs.stepMobWalk(rabbit, world, 1 / 30, Math.abs(rabbit.vx) * (rabbit.facing || 1)); far = Math.max(far, rabbit.x); }
    ok(open || far < 30, open ? 'and a rabbit is free to' : 'a rabbit cannot pass it');
  }
});

// ── The well, with the real player ──
await section('A child who falls down the well climbs out', () => {
  for (const hill of [false, true]) {
    const { world, pf, b, ground } = build('wishing-well', { hill });
    const at = (id) => pf.grid.cells.filter(c => c.id === id).map(c => ({ x: b.x0 + c.c, y: b.y0 + c.r }));
    const water = at(BLOCK.WATER);
    const shaft = water[0].x;
    const bottom = Math.max(...water.map(c => c.y)) + 1;
    const where = hill ? 'on a hill' : 'on flat ground';
    ok(water.every(c => c.y > ground) && water.every(c => c.x === shaft), `${where}: the water is down a narrow shaft, below the ground`);
    const out = (p) => () => p.onGround && p.y <= ground + 0.01 && Math.abs(p.x - (shaft + 0.5)) > 1.9;
    for (const dir of ['left', 'right']) {
      const side = dir === 'left' ? -1 : 1;
      const ways = [
        ['keys', { up: true, [dir]: true }],
        ['keys with jump held', { up: true, jump: true, [dir]: true }],
        ['the touch stick with jump', { jump: true, stickX: 0.7 * side, stickY: -0.7 }],
      ];
      for (const [name, keys] of ways) {
        const p = Player.makePlayer(shaft + 0.5, bottom);
        ok(hold(p, world, keys, out(p)), `${where}: from the bottom he gets out to the ${dir} with ${name}`);
      }
      // Tap to walk: tap over the rim, and once up there tap the path.
      const p = Player.makePlayer(shaft + 0.5, bottom);
      const onRim = () => p.onGround && p.y <= ground - 1.9;
      ok(tap(p, world, shaft + side * 2, ground - 3, () => onRim() || out(p)()), `${where}: tapping above the rim on the ${dir} brings him up`);
      ok(tap(p, world, shaft + side * 4, ground - 1, out(p)), `${where}: and tapping the path walks him off`);
    }
    // From the path: hop up on the rim, step over the hole and drop in.
    const p = Player.makePlayer(shaft - 3.5, ground);
    const rim = () => p.onGround && Math.abs(p.y - (ground - 2)) < 0.05;
    ok(hold(p, world, { right: true, jump: true }, rim), `${where}: he can hop up onto the two high wall`);
    ok(hold(p, world, { right: true }, () => p.x >= shaft + 0.4), `${where}: and walk out over the hole`);
    ok(hold(p, world, { down: true }, () => p.y > ground + 1), `${where}: and go down inside`);
  }
});

await section('The wishing well has its parts', () => {
  const { pf, b, ground } = build('wishing-well');
  const cells = pf.grid.cells;
  const of = (id) => cells.filter(c => c.id === id);
  ok(of(BLOCK.WELL_BUCKET).length === 1 && of(BLOCK.WELL_POST).length === 4, 'a bucket between two posts');
  ok(of(BLOCK.WELL_POST).every(c => [BLOCK.STONE, BLOCK.WELL_POST].includes(cells.find(o => o.c === c.c && o.r === c.r + 1)?.id)), 'the posts stand on the wall');
  const top = Math.min(...of(BLOCK.WELL_POST).map(c => c.r));
  ok(of(BLOCK.WELL_POST).filter(c => c.r === top).every(c => cells.some(o => o.c === c.c && o.r === top - 1 && BLOCK_META[o.id].solid)), 'and reach the roof');
  ok(!of(BLOCK.PLATFORM).length && !of(BLOCK.YELLOW_WOOL).length, 'no lid and nothing stuck on top');
  ok(ground - b.y0 <= 7, 'it is a small thing');
});

// ── Pens ──

await section('No animal leaves a shut pen, day after day', () => {
  const kinds = A.ANIMAL_KINDS;
  ok(kinds.every(k => FOOD[k] !== undefined), 'every animal the game keeps is tried');
  const out = [];
  let tries = 0;
  const DT = 1 / 20;
  for (const id of ['chicken-coop', 'stable', 'crop-field']) {
    for (const [hill, grow] of [[false, 1], [true, -1]]) {
      const { world, pf, b } = build(id, { hill, grow });
      world.meta.openDoors = Object.create(null);
      for (const [n, q] of pf.grid.pens.entries()) {
        const lo = b.x0 + q.x0, hi = b.x0 + q.x1 + 1, floor = b.y0 + q.floor;
        const animals = kinds.map((k, i) => {
          const a = A.makeAnimal(k, lo + 0.7 + (hi - lo - 1.4) * (i / (kinds.length - 1)), floor);
          a.tame = true;
          return a;
        });
        const rabbit = Mobs.makeMob('rabbit', Math.floor((lo + hi) / 2), floor);
        const ents = { animals, animalsSeeded: true, animalT: 1e9 };
        const critters = { critters: [rabbit] };
        const inv = { selected: 0, hotbar: [null], bag: [] };
        tries += kinds.length + 1;
        const gone = new Set();
        const days = 3;
        for (let t = 0; t < days * DAY_LEN && !gone.size; t += DT) {
          // Every so often he stands outside, one side or the other, holding some animal's food.
          const turn = Math.floor(t / 40);
          const food = turn % 2 ? FOOD[kinds[(turn >> 1) % kinds.length]] : null;
          inv.hotbar[0] = food === null ? null : { id: food, count: 1 };
          const player = { x: turn % 4 < 2 ? lo - 4 : hi + 4, y: floor };
          A.updateAnimals(ents, world, player, inv, DT, (t / DAY_LEN + 0.3) % 1);
          Mobs.updateCritters(critters, world, DT);
          for (const a of [...animals, rabbit]) if (a.x < lo - 0.01 || a.x > hi + 0.01) gone.add(`${a.kind} at ${(a.x - b.x0).toFixed(1)}`);
        }
        if (gone.size) out.push(`${id}${hill ? ' on a hill' : ''} pen ${n}: ${[...gone].join(', ')}`);
      }
    }
  }
  ok(!out.length, out.length ? out.join('; ') : `${tries} animals stayed in for three days each`);
});

await section('The yards', () => {
  for (const id of ['chicken-coop', 'stable', 'crop-field']) {
    const cells = getPrefab(id).grid.cells;
    ok(cells.some(c => isGate(c.id)) && !cells.some(c => oakOf(c.id) === BLOCK.DOOR && !cells.some(o => o.c === c.c && o.r === c.r - 2 && o.id !== BLOCK.AIR)),
      `${id}: the pen has a Fence Gate, not a house door out on the grass`);
  }
  for (const id of ['chicken-coop', 'stable']) {
    const pf = getPrefab(id);
    const cells = pf.grid.cells;
    const floor = pf.grid.ground;
    const behind = cells.filter(c => isFenceWall(c.wall));
    ok(behind.length >= 8 && behind.every(c => c.r === floor - 1), `${id}: a background fence along the ground, and only there`);
    const fences = cells.filter(c => oakOf(c.id) === BLOCK.FENCE);
    const held = (c) => c.r === floor - 1 || fences.some(o => o.c === c.c && o.r === c.r + 1);
    ok(fences.every(held), `${id}: no rail up in the air`);
    const at = (c, r) => cells.find(o => o.c === c && o.r === r);
    const gates = cells.filter(c => isGate(c.id));
    ok(gates.length === 1 && gates.every(g => [-1, 1].every(d => oakOf(at(g.c + d, g.r)?.id) === BLOCK.FENCE && oakOf(at(g.c + d, g.r - 1)?.id) === BLOCK.FENCE)),
      `${id}: a Fence Gate with a two high post each side`);
    ok(gates.every(g => !g.wall), `${id}: nothing behind the gate, so open looks open`);
  }
});

console.log(failed ? `\n${failed} well and yard checks failed` : '\nAll well and yard tests passed');
process.exit(failed ? 1 : 0);

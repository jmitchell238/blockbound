/** Spawn eggs: names and pictures, hatching somewhere sound, staying, saving, limits, mobs. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = {};
globalThis.localStorage = {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK, isFence } = await load('js/content/blocks.js');
const { blocksWay } = await load('js/world/trees.js');
const { SPAWN_EGGS, SPAWN_EGG_IDS } = await load('js/content/spawneggs.js');
const { itemName } = await load('js/content/items.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { hasItemArt, ITEM_ART_IDS } = await load('js/render/items.js');
const { creativeCatalog, creativeGiveCount, DIFFICULTIES } = await load('js/core/difficulty.js');
const { filterCatalog, creativeGroup, CREATIVE_TABS } = await load('js/content/catalog.js');
const { RECIPES, SMELTS } = await load('js/content/recipes.js');
const E = await load('js/entities/state.js');
const M = await load('js/entities/mobs.js');
const A = await load('js/entities/animals.js');
const F = await load('js/entities/fish.js');
const H = await load('js/entities/spawn.js');
const I = await load('js/inventory/inventory.js');
const L = await load('js/render/menuLayout.js');

const ANIMAL_EGGS = SPAWN_EGG_IDS.filter(id => SPAWN_EGGS[id].family !== 'mob');
const MOB_EGGS = SPAWN_EGG_IDS.filter(id => SPAWN_EGGS[id].family === 'mob');
const LAND_EGGS = SPAWN_EGG_IDS.filter(id => SPAWN_EGGS[id].family !== 'fish');
const listOf = (ents, egg) => ({
  animal: ents.animals, rabbit: ents.critters, mob: ents.hostiles, fish: ents.fish || [],
}[egg.family]);
const still = () => { const e = E.makeEntityState(); e.animalsSeeded = true; e.animalT = 1e9; e.fish = []; return e; };
const roundTrip = (ents) => E.deserializeEntities(JSON.parse(JSON.stringify(E.serializeEntities(ents))));

console.log('\nan egg for every creature');
{
  const kinds = SPAWN_EGG_IDS.map(id => SPAWN_EGGS[id].kind);
  const all = [...Object.keys(A.ANIMALS), ...Object.keys(M.MOB), ...Object.keys(F.FISH)];
  ok(all.every(k => kinds.includes(k)) && kinds.length === all.length,
    `every animal, fish and mob has one egg (${kinds.length})`);
  const names = SPAWN_EGG_IDS.map(itemName);
  ok(names.every(n => n.endsWith(' Spawn Egg')) && new Set(names).size === names.length && itemName('egg') === 'Egg',
    'each is a "... Spawn Egg"; the food is still just "Egg"');
  ok(SPAWN_EGG_IDS.every(id => hasItemArt(id) && ITEM_ART_IDS.includes(id)), 'each has a picture');
  ok(itemInfo({ id: 'spawn_wolf', count: 1 }) === 'Wolves bite!', 'the wolf egg says wolves bite');
  ok(SPAWN_EGG_IDS.every(id => itemInfo({ id, count: 1 }).length <= 28), 'the words are short');
  ok(SPAWN_EGG_IDS.every(id => I.canStack(id) && creativeGiveCount(id) === 64), 'they stack like other items');
}

console.log('\nonly in the Creative window');
{
  const cat = creativeCatalog();
  const tab = filterCatalog(cat, 'eggs', '');
  ok(JSON.stringify(tab) === JSON.stringify(SPAWN_EGG_IDS), 'the Eggs tab lists them all, animals first then mobs');
  ok(SPAWN_EGG_IDS.every(id => creativeGroup(id) === 'eggs') && CREATIVE_TABS.some(t => t.id === 'eggs'), 'in a group of their own');
  const egg = filterCatalog(cat, 'all', 'egg');
  ok(SPAWN_EGG_IDS.every(id => egg.includes(id)) && egg.includes('egg'), 'searching "egg" finds them');
  ok(SPAWN_EGG_IDS.every(id => filterCatalog(cat, 'all', SPAWN_EGGS[id].called).includes(id)), 'and each by the creature\'s name');
  ok(filterCatalog(cat, 'all', 'mob').join() === MOB_EGGS.join(), '"mob" finds the mob eggs');
  const made = [...RECIPES.flatMap(r => [r.out[0], ...r.in.map(i => i[0])]), ...JSON.stringify(SMELTS).match(/spawn_\w+/g) || []];
  ok(!made.some(id => SPAWN_EGG_IDS.includes(id)), 'none can be made');
  for (const [w, h] of [[640, 400], [1100, 400], [390, 600], [390, 920]]) {
    const l = L.creativeLayout(w, h);
    const fits = l.chips.length === CREATIVE_TABS.length
      && l.chips.every(c => c.w >= 34 && c.h >= 34 && c.x >= l.win.x && c.x + c.w <= l.win.x + l.win.w);
    ok(fits && l.rows >= 1 && l.area.y + l.area.h <= l.invLabel.y, `the tabs fit at ${w}x${h} (${l.rows} rows of items)`);
  }
}

/** Is a w by h body at (x, y) standing somewhere sound? Checked on the tiles themselves. */
function sound(world, x, y, w, h) {
  for (let ty = Math.floor(y - h + 0.01); ty <= Math.floor(y - 0.002); ty++) {
    for (let tx = Math.floor(x - w / 2 + 0.01); tx <= Math.floor(x + w / 2 - 0.01); tx++) {
      const t = W.getTile(world, tx, ty);
      if (t === BLOCK.WATER || t === BLOCK.LAVA || isFence(t)) return 'in ' + t;
      if (t >= 0 && blocksWay(world, tx, ty)) {
        const meta = t;
        // A half block or slope may hold the feet inside its cell.
        if (!(ty === Math.floor(y - 0.002) && y % 1 !== 0)) return 'inside block ' + meta;
      }
    }
  }
  const under = W.getTile(world, Math.floor(x), Math.floor(y + 0.001));
  if (isFence(under) || !(blocksWay(world, Math.floor(x), Math.floor(y + 0.001)) || under === BLOCK.PLATFORM)) return 'on nothing ' + under;
  return null;
}

S.applyWorldSize(1024);
const FLOOR = 60;
function flat(deep = 14) {
  const world = W.generateWorld(1);
  for (let x = 0; x < S.WORLD_W; x++) {
    for (let y = 0; y < FLOOR + deep; y++) W.setTile(world, x, y, y < FLOOR ? BLOCK.AIR : y === FLOOR ? BLOCK.GRASS : BLOCK.DIRT);
    world.surface[x] = FLOOR;
  }
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}

let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (n) => Math.floor(rand() * n);

console.log('\neach egg makes its creature, standing somewhere sound, over random ground');
{
  const world = flat();
  // Rubble, walls, fences, pools, lava and platforms.
  const stuff = [BLOCK.STONE, BLOCK.STONE, BLOCK.DIRT, BLOCK.PLANKS, BLOCK.FENCE, BLOCK.WATER, BLOCK.LAVA, BLOCK.PLATFORM];
  for (let i = 0; i < 2600; i++) W.setTile(world, 60 + pick(400), FLOOR - pick(8), stuff[pick(stuff.length)]);
  for (const id of LAND_EGGS) {
    const egg = SPAWN_EGGS[id];
    const { w, h } = H.sizeOf(egg);
    let made = 0, bad = null, far = 0, tries = 0;
    for (let i = 0; i < 150; i++) {
      const ents = still();
      const tx = 70 + pick(380), ty = FLOOR - 7 + pick(9);
      const r = H.hatch(ents, world, id, tx, ty);
      tries++;
      if (!r.ok) { if (listOf(ents, egg).length) bad = 'left one behind'; continue; }
      const list = listOf(ents, egg);
      made++;
      const m = list[0];
      if (list.length !== 1 || m.kind !== egg.kind || !m.egg) bad = 'wrong creature';
      bad ||= sound(world, m.x, m.y, w, h);
      if (Math.abs(W.wrapDeltaX(tx + 0.5, m.x)) > 3 || m.y - ty > 8 || ty - m.y > 4) far++;
    }
    ok(!bad && !far && made > tries / 3, `${egg.called}: ${made} of ${tries} hatched, all sound and near the tap${bad ? ' (' + bad + ')' : ''}`);
  }
}

console.log('\nnever through a wall, and a friendly word when there is no room');
{
  const world = flat();
  for (let y = FLOOR - 9; y < FLOOR; y++) W.setTile(world, 101, y, BLOCK.STONE);
  let through = 0;
  for (let i = 0; i < 40; i++) {
    const ents = still();
    const r = H.hatch(ents, world, 'spawn_chicken', 100, FLOOR - 1 - (i % 4));
    if (!r.ok || ents.animals[0].x > 101) through++;
  }
  ok(!through, 'tapped beside a wall, it stays on that side');
  const tight = flat();
  for (let y = FLOOR - 4; y < FLOOR; y++) for (const x of [99, 101]) W.setTile(tight, x, y, BLOCK.STONE);
  const ents = still();
  const r = H.hatch(ents, tight, 'spawn_cow', 100, FLOOR - 1);
  ok(!r.ok && r.msg === 'No room for a cow there' && !ents.animals.length, 'a cow does not fit a one-wide hole');
  ok(H.hatch(ents, tight, 'spawn_chicken', 100, FLOOR - 1).ok, 'a chicken does');
  ok(H.hatch(ents, flat(), 'spawn_sheep', 100, FLOOR).ok && ents.animals[1].y === FLOOR, 'tapping the ground puts it on top');
  const one = still();
  H.hatch(one, flat(), 'spawn_sheep', 100, FLOOR - 1);
  H.hatch(one, flat(), 'spawn_sheep', 100, FLOOR - 1);
  ok(Math.abs(one.animals[0].x - one.animals[1].x) >= 0.7, 'a second on the same spot goes beside the first');
}

console.log('\nfish hatch in water only');
{
  const world = flat();
  for (let x = 200; x < 212; x++) for (let y = FLOOR; y < FLOOR + 4; y++) W.setTile(world, x, y, BLOCK.WATER);
  for (let x = 300; x < 312; x++) W.setTile(world, x, FLOOR, BLOCK.WATER);
  for (const id of ['spawn_fish_silver', 'spawn_fish_orange', 'spawn_fish_blue']) {
    const ents = still();
    let good = 0;
    for (let i = 0; i < 40; i++) {
      const r = H.hatch(ents, world, id, 201 + pick(10), FLOOR - 1 + pick(5));
      const f = ents.fish[ents.fish.length - 1];
      if (r.ok && f.egg && f.kind === SPAWN_EGGS[id].kind && F.fits(world, f.kind, f.x, f.y)) good++;
    }
    ok(good === 40 && ents.fish.length === 40, `${itemName(id)}: 40 tries, ${good} swimming soundly`);
  }
  const ents = still();
  const dry = H.hatch(ents, world, 'spawn_fish_blue', 100, FLOOR - 1);
  const thin = H.hatch(ents, world, 'spawn_fish_blue', 305, FLOOR);
  ok(!dry.ok && /need water/.test(dry.msg) && !thin.ok && /deeper/.test(thin.msg) && !ents.fish.length,
    'on dry land or in a puddle: a word, and nothing made');
}

console.log('\nsaved and loaded exactly; old saves unchanged');
{
  const world = flat();
  for (let x = 200; x < 212; x++) for (let y = FLOOR; y < FLOOR + 4; y++) W.setTile(world, x, y, BLOCK.WATER);
  const ents = still();
  for (const id of ANIMAL_EGGS) H.hatch(ents, world, id, SPAWN_EGGS[id].family === 'fish' ? 205 : 90 + pick(30), FLOOR - 1 + (SPAWN_EGGS[id].family === 'fish' ? 2 : 0));
  for (const id of MOB_EGGS) H.hatch(ents, world, id, 130, FLOOR - 1);
  const sheep = ents.animals[0];
  sheep.fed = 1; sheep.need = 3;
  const back = roundTrip(ents);
  const what = (e) => JSON.stringify([
    e.animals.map(a => [a.kind, a.x, a.y, a.tame, !!a.egg, a.fed, a.need]).sort(),
    e.critters.map(c => [c.kind, c.x, c.y, !!c.egg]),
    (e.fish || []).map(f => [f.kind, f.x, f.y, !!f.egg]).sort(),
  ]);
  ok(what(back) === what(ents) && back.animals.length === 5 && back.critters.length === 1 && back.fish.length === 3,
    'animals, rabbit and fish come back as they were');
  ok(back.animals.every(a => !a.tame), 'not tame until fed');
  ok(!back.hostiles.length && ents.hostiles.length === 3, 'mobs from eggs are not saved');
  const plain = still();
  plain.critters.push(M.makeMob('rabbit', 10, FLOOR));
  plain.hostiles.push(M.makeMob('wolf', 20, FLOOR));
  plain.animals.push(Object.assign(A.makeAnimal('cow', 30, FLOOR), { tame: true }), A.makeAnimal('cow', 31, FLOOR));
  const data = E.serializeEntities(plain);
  ok(!('hatched' in data) && !('hfish' in data) && !('e' in data.critters[0]) && data.hostiles.length === 1 && data.pets.length === 1,
    'a save with no eggs is written as before');
  const old = E.deserializeEntities({ pets: data.pets, drops: [], critters: data.critters, hostiles: data.hostiles });
  ok(old.animals.length === 1 && old.animals[0].tame && old.critters.length === 1 && old.hostiles.length === 1 && !old.fish,
    'an old save loads');
  E.deserializeEntities({ hatched: [null, { k: 'dragon' }, { k: 'cow' }], hfish: [{ k: 'shark', x: 1, y: 1 }] });
  ok(true, 'and a damaged one does not throw');
}

console.log('\nbefriending, and the limits');
{
  const world = flat();
  const ents = still();
  H.hatch(ents, world, 'spawn_cow', 100, FLOOR - 1);
  const cow = ents.animals[0];
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'wheat', count: 9 };
  for (let i = 0; i < 4 && !cow.tame; i++) { cow.eatT = 0; A.useAnimal(ents, world, cow, inv, { x: 101, y: FLOOR }); }
  ok(cow.tame && !cow.egg && H.hatchedAnimals(ents) === 0 && A.tameCount(ents) === 1, 'fed, it is a friend like any other');
  let n = 0;
  for (let i = 0; i < 60; i++) if (H.hatch(ents, world, 'spawn_' + ['sheep', 'rabbit', 'chicken'][i % 3], 150 + i, FLOOR - 1).ok) n++;
  const full = H.hatch(ents, world, 'spawn_donkey', 300, FLOOR - 1);
  ok(n === H.HATCH_LIMIT && !full.ok && full.msg.includes(String(H.HATCH_LIMIT)), `no more than ${H.HATCH_LIMIT} hatched animals`);
  ok(H.hatch(ents, world, 'spawn_wolf', 300, FLOOR - 1).ok, 'mobs are counted apart');
  let mobs = 1;
  for (let i = 0; i < 20; i++) if (H.hatch(ents, world, 'spawn_zombie', 310 + i, FLOOR - 1).ok) mobs++;
  ok(mobs === H.MOB_EGG_LIMIT && H.hatch(ents, world, 'spawn_skeleton', 300, FLOOR - 1).msg.includes('plenty'),
    `no more than ${H.MOB_EGG_LIMIT} hatched mobs at once`);
}

console.log('\nthey stay; wild ones come and go as before');
{
  const world = flat();
  for (let x = 108; x < 116; x++) for (let y = FLOOR; y < FLOOR + 4; y++) W.setTile(world, x, y, BLOCK.WATER);
  const ents = still();
  for (const id of ANIMAL_EGGS) H.hatch(ents, world, id, SPAWN_EGGS[id].family === 'fish' ? 111 : 100, FLOOR - 1 + (SPAWN_EGGS[id].family === 'fish' ? 2 : 0));
  const p = { x: 600, y: FLOOR, w: 0.6, h: 1.55, godMode: false };
  const inv = I.makeInventory();
  for (let i = 0; i < 400; i++) {
    A.updateAnimals(ents, world, p, inv, 0.1, 0.5);
    F.updateFish(ents, world, p, 0.1);
  }
  const mine = () => [ents.animals.filter(a => a.egg).length, ents.critters.filter(c => c.egg).length, ents.fish.filter(f => f.egg).length];
  ok(mine().join() === '5,1,3', `far away for a long while, all there (${mine()})`);
  p.x = 100;
  for (let i = 0; i < 600; i++) {
    A.updateAnimals(ents, world, p, inv, 0.05, 0.5);
    M.updateCritters(ents, world, 0.05);
    F.updateFish(ents, world, p, 0.05);
  }
  ok(mine().join() === '5,1,3' && ents.animals.filter(a => a.egg).every(a => Math.abs(a.x - 100) < 14),
    'back again: still there, and not strayed far');
  ok(ents.critters.filter(c => c.egg).every(c => Math.abs(c.x - 100) < 14), 'the rabbit too');

  const crowd = still();
  for (let i = 0; i < 20; i++) H.hatch(crowd, world, 'spawn_sheep', 130 + i, FLOOR - 1);
  delete crowd.animalsSeeded;
  A.updateAnimals(crowd, world, { x: 100, y: FLOOR }, inv, 0.01, 0.5);
  ok(crowd.animals.filter(a => !a.egg).length === A.WILD_CAP, `${A.WILD_CAP} wild ones still come, whatever he has hatched`);
  A.updateAnimals(crowd, world, { x: 600, y: FLOOR }, inv, 0.01, 0.5);
  ok(!crowd.animals.some(a => !a.egg && Math.abs(a.x - 100) < 60) && crowd.animals.filter(a => a.egg).length === 20, 'and wild ones still wander off');
  const rabbits = still();
  for (let i = 0; i < 20; i++) H.hatch(rabbits, world, 'spawn_rabbit', 100 + i, FLOOR - 1);
  M.seedCritters(rabbits, W.generateWorld(1), 12);
  ok(rabbits.critters.filter(c => !c.egg).length === 12, 'wild rabbits are not crowded out');
  const pool = still();
  for (let i = 0; i < 9; i++) H.hatch(pool, world, 'spawn_fish_silver', 111, FLOOR + 1);
  for (let i = 0; i < 300; i++) F.updateFish(pool, world, { x: 104, y: FLOOR }, 0.1);
  ok(pool.fish.filter(f => f.egg).length === 9 && pool.fish.some(f => !f.egg), 'nor wild fish');
}

console.log('\nmobs from eggs, against ordinary mobs');
{
  const world = flat();
  const NOON = 0.5;
  const NIGHT = 0;
  const player = (x, god) => ({ x, y: FLOOR, w: 0.6, h: 1.55, invuln: 0, attackT: 0, godMode: god });
  for (const [mode, diff] of Object.entries(DIFFICULTIES)) {
    const god = diff.invincible;
    const opts = { hostiles: diff.hostiles && !god, damageMul: diff.mobDamageMul };
    for (const [when, t] of [['day', NOON], ['night', NIGHT]]) {
      const ents = still();
      for (const id of MOB_EGGS) H.hatch(ents, world, id, 106, FLOOR - 1);
      const before = ents.hostiles.map(h => h.x);
      let hits = 0;
      const p = player(100, god);
      for (let i = 0; i < 200; i++) hits += M.updateHostiles(ents, world, p, 0.05, t, {}, opts).length;
      const eggs = ents.hostiles.filter(h => h.egg);
      const came = eggs.every((h, i) => Math.abs(h.x - 100) < Math.abs(before[i] - 100));
      ok(eggs.length === 3 && came && (god ? hits === 0 : hits > 0),
        `${mode} by ${when}: all three stay, come after him, and ${god ? 'never hurt him' : 'bite (' + hits + ')'}`);
    }
  }
  const creative = { hostiles: false, damageMul: 0 };
  const ents = still();
  ents.hostiles.push(M.makeMob('wolf', 103, FLOOR));
  H.hatch(ents, world, 'spawn_zombie', 104, FLOOR - 1);
  M.updateHostiles(ents, world, player(100, true), 0.05, NIGHT, {}, creative);
  ok(ents.hostiles.length === 1 && ents.hostiles[0].egg, 'Creative still clears every mob that was not hatched');
  for (let i = 0; i < 4000; i++) M.updateHostiles(ents, world, player(100, true), 0.05, NIGHT, {}, creative);
  ok(ents.hostiles.length === 1, 'and none ever comes by itself there');
  const sword = I.makeInventory();
  sword.hotbar[0] = { id: 'iron_sword', count: 1 };
  const z = ents.hostiles[0];
  const p = Object.assign(player(z.x - 1, true), { facing: 1 });
  for (let i = 0; i < 9 && ents.hostiles.length; i++) { p.attackCd = 0; M.tryMeleeAttack(p, sword, ents, world, 1); }
  ok(!ents.hostiles.length, 'and it can be fought there');

  const away = still();
  H.hatch(away, world, 'spawn_skeleton', 100, FLOOR - 1);
  M.updateHostiles(away, world, player(400, false), 0.05, NOON, {}, { damageMul: 1 });
  ok(!away.hostiles.length, 'far off, a mob goes as ordinary ones do');

  const normal = still();
  for (const id of MOB_EGGS) H.hatch(normal, world, id, 130, FLOOR - 1);
  const real = Math.random;
  Math.random = () => 0.001;   // every chance to spawn comes off
  for (let i = 0; i < 20; i++) M.updateHostiles(normal, world, player(100, false), 0.05, NIGHT, {}, { damageMul: 1 });
  Math.random = real;
  ok(normal.hostiles.filter(h => !h.egg).length === 6 && normal.hostiles.filter(h => h.egg).length === 3,
    'hatched ones do not use up the ordinary six');
  const changed = [];
  for (let x = 80; x < 150; x++) for (let y = FLOOR - 6; y <= FLOOR; y++) if (W.getTile(world, x, y) !== (y === FLOOR ? BLOCK.GRASS : BLOCK.AIR)) changed.push(x);
  ok(!changed.length, 'and they break nothing');
}

const Save = await load('js/save/save.js');
const GC = await load('js/session/GameController.js');
const In = await load('js/input/input.js');
const input = In.makeInput();

/** A world with a flat meadow round him, nothing else about, and `id` in hand. */
async function enter(difficultyId, mode) {
  GC.enterMenu();
  Save.save.controlMode = mode;
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed: 123, input });
  s.world.meta.villages = [];
  const x0 = Math.floor(s.player.x), g = 50;
  for (let x = x0 - 30; x <= x0 + 30; x++) {
    for (let y = g - 20; y < g + 4; y++) W.setTile(s.world, x, y, y < g ? BLOCK.AIR : BLOCK.DIRT);
  }
  Object.assign(s.player, { x: x0 + 0.5, y: g, vx: 0, vy: 0, facing: 1, flying: false });
  s.cam.x = s.player.x; s.cam.y = g - 1;
  s.ents.animalsSeeded = true; s.ents.animalT = 1e9;
  clear(s);
  GC.gameUpdate(1 / 30);
  clear(s);
  return { s, x0, g };
}
const clear = (s) => { s.ents.animals.length = 0; s.ents.critters.length = 0; s.ents.hostiles.length = 0; s.ents.fish = []; };
const hold = (s, id, count) => { s.inv.hotbar[0] = { id, count }; s.inv.selected = 0; };
const steps = (n) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
const tap = (s, tx, ty) => { s.input.tapPlace = { tx, ty }; GC.gameUpdate(1 / 30); };
const made = (s, id) => listOf(s.ents, SPAWN_EGGS[id]).filter(m => m.egg && m.kind === SPAWN_EGGS[id].kind).length;
const held = (s) => (s.inv.hotbar[0] ? s.inv.hotbar[0].count : 0);

console.log('\nin the game: tap, the use button, and Kids walking over');
for (const mode of ['kids', 'classic']) {
  for (const difficulty of ['creative', 'easy', 'normal', 'hard']) {
    const { s, x0, g } = await enter(difficulty, mode);
    const creative = difficulty === 'creative';
    let good = 0;
    for (const id of LAND_EGGS) {
      clear(s);
      hold(s, id, 5);
      tap(s, x0 + 2, g - 1);
      if (made(s, id) === 1 && held(s) === (creative ? 5 : 4)) good++;
    }
    ok(good === LAND_EGGS.length, `${mode} ${difficulty}: a tap hatches each kind; ${creative ? 'never runs out' : 'one egg used'} (${good})`);
    if (difficulty !== 'normal') continue;

    clear(s);
    hold(s, 'spawn_sheep', 1);
    tap(s, x0 + 2, g - 1);
    ok(made(s, 'spawn_sheep') === 1 && !s.inv.hotbar[0], `${mode}: the last egg empties the hand`);
    hold(s, 'spawn_sheep', 3);
    tap(s, Math.floor(s.ents.animals[0].x), g - 1);
    ok(made(s, 'spawn_sheep') === 2 && held(s) === 2, `${mode}: tapping an animal with an egg puts another beside it`);
    clear(s);
    Object.assign(s.ents.animals, []);
    s.ents.animals.push(Object.assign(A.makeAnimal('donkey', x0 + 2.5, g), { tame: true }));
    tap(s, x0 + 2, g - 1);
    ok(!s.player.ride && made(s, 'spawn_sheep') === 1, `${mode}: even on a friendly donkey`);
    clear(s);
    s.input.usePressed = true;
    GC.gameUpdate(1 / 30);
    ok(made(s, 'spawn_sheep') === 1 && s.ents.animals[0].x > s.player.x, `${mode}: the use key hatches just ahead`);
    hold(s, 'spawn_sheep', 3);
    s.ui.showTouch = true;
    steps(1);
    ok(s.ui.touchAct && s.ui.touchAct.label === 'Hatch', `${mode}: the round button says Hatch`);
    clear(s);
    s.ents.hostiles.push(M.makeMob('wolf', x0 + 2, g));
    const n = held(s);
    tap(s, x0 + 2, g - 1);
    ok(held(s) === n && !s.ents.animals.length, `${mode}: a tap on a mob is still a tap on a mob`);
    clear(s);
    hold(s, 'spawn_cow', 3);
    tap(s, x0 + 14, g - 1);
    if (mode === 'kids') {
      ok(!s.ents.animals.length && s.input.kidsQueue.length === 1, 'kids: a far tap is queued');
      for (let i = 0; i < 300 && !s.ents.animals.length; i++) { s.ents.critters.length = 0; GC.gameUpdate(1 / 30); }
      ok(made(s, 'spawn_cow') === 1 && held(s) === 2 && Math.abs(s.ents.animals[0].x - (x0 + 14.5)) < 4,
        'kids: he walks over and it hatches there');
    } else {
      ok(!s.ents.animals.length && held(s) === 3 && s.ui.toast === 'Too far away', 'classic: too far says so, egg kept');
    }
  }
}

console.log('\nin the game: a Creative world, and sleeping');
{
  const { s, x0, g } = await enter('creative', 'classic');
  // Apart, so that no tap lands on the one before.
  MOB_EGGS.forEach((id, i) => { hold(s, id, 1); tap(s, x0 + [3, -3, 0][i], g - 1); });
  const hp = s.player.hp;
  const from = s.ents.hostiles.map(h => h.x);
  s.player.x = x0 - 3.5;
  // Watched all along: one may be pausing at the very end.
  const about = s.ents.hostiles.slice();
  const moved = new Set();
  for (let i = 0; i < 60; i++) {
    steps(1);
    about.forEach((h, n) => { if (h.x !== from[n]) moved.add(h); });
  }
  ok(about.length === 3 && about.every(h => s.ents.hostiles.includes(h)) && moved.size === 3,
    `three mobs about and moving (${s.ents.hostiles.length} there, ${moved.size} moved)`);
  ok(s.player.hp === hp && !s.player.dead, 'and he is not hurt (Creative cannot be hurt)');
  W.setTile(s.world, Math.floor(s.player.x) + 1, g - 1, BLOCK.BED);
  s.timeOfDay = 0;
  s.input.usePressed = true;
  GC.gameUpdate(1 / 30);
  ok(!s.ents.hostiles.length, 'after a sleep they are gone');
}

console.log('\nin the game: saved with the world');
{
  GC.enterMenu();
  Save.save.controlMode = 'kids';
  const meta = Save.createWorldEntry({ name: 'Eggs', seedInput: 'eggs', worldSizeId: 'tour', difficultyId: 'creative' });
  let s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'creative', seed: meta.seed, input });
  clear(s);
  const x = Math.floor(s.player.x), y = Math.floor(s.player.y);
  for (const id of ANIMAL_EGGS) {
    if (SPAWN_EGGS[id].family !== 'fish') H.hatch(s.ents, s.world, id, x + 2, y - 1);
  }
  const count = () => `${s.ents.animals.filter(a => a.egg).length},${s.ents.critters.filter(c => c.egg).length}`;
  hold(s, 'spawn_wolf', 7);
  const before = count();
  GC.enterMenu();
  S.applyWorldSize(meta.worldSize);
  Save.loadWorldData(meta.id);
  s = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'creative', seed: meta.seed, input });
  ok(before === '5,1' && count() === before, `leaving and coming back keeps them (${count()})`);
  ok(s.inv.hotbar[0].id === 'spawn_wolf' && s.inv.hotbar[0].count === 7, 'and the eggs in the bag');
  GC.enterMenu();
}

console.log(failed ? `\n${failed} FAILED` : '\nall spawn egg tests passed');
process.exit(failed ? 1 : 0);

/** Farming: seeds, planting, growth, water, harvest, saplings, saving and the recipes. */
import { isTreeTrunk } from '../js/world/trees.js';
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
globalThis.performance = globalThis.performance || { now: () => Date.now() };
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { BLOCK, WOODS, BLOCK_META, isCrop } = await load('js/content/blocks.js');
const { CROPS, SEED_ITEMS } = await load('js/content/crops.js');
const { RECIPES } = await load('js/content/recipes.js');
const { FOOD, ITEM_NAMES } = await load('js/content/tools.js');
const F = await load('js/interact/farming.js');
const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/unlocks.js');
const M = await load('js/interact/meta.js');
const St = await load('js/interact/stations.js');
const Cr = await load('js/interact/crafting.js');
const W = await load('js/world/index.js');
const Sh = await load('js/world/shelter.js');
const Fe = await load('js/world/felling.js');
const In = await load('js/input/input.js');
const Size = await load('js/core/worldSize.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { hasItemArt } = await load('js/render/items.js');
const { FURNITURE_IDS } = await load('js/render/furniture.js');

const slot = (id, count = 1) => ({ id, count });
/** Everything called `id`: carried and lying on the ground. */
const count = (inv, id, ents) => inv.hotbar.concat(inv.bag).reduce((n, s) => n + (s && s.id === id ? s.count : 0), 0)
  + (ents ? ents.drops.reduce((n, d) => n + (d.id === id ? d.count : 0), 0) : 0);

/** Grass at y = 80, open air above. */
function field(seed = 1) {
  Size.applyWorldSize(1024);
  const world = W.makeWorld(seed);
  world.surface.fill(79);
  for (let x = 0; x < 1024; x++) W.setTile(world, x, 80, BLOCK.GRASS);
  return world;
}

await section('Things', () => {
  const ids = Object.keys(CROPS).map(Number);
  ok(ids.length === 4 + WOODS.length && ids.every(id => id >= 50 && isCrop(id) && !BLOCK_META[id].solid && W.isLightTransparent(id)), 'four crops and a sapling for each wood, ids 50 up, walk-through and see-through');
  ok(ids.every(id => FURNITURE_IDS.includes(id)), 'each has pictures');
  const items = [...SEED_ITEMS, 'carrot', 'wheat', 'berries', 'pumpkin', 'soup', 'pie'];
  ok(items.every(id => ITEM_NAMES[id] && hasItemArt(id)), 'every item has a name and an icon');
  const cat = creativeCatalog();
  ok(items.every(id => cat.includes(id)) && !cat.some(id => isCrop(id)), 'creative lists seeds and food, not crop blocks');
  ok(['carrot', 'berries', 'soup', 'pie'].every(id => FOOD[id]) && !FOOD.wheat && !FOOD.pumpkin, 'which are food');
});

await section('Recipes', () => {
  const by = (id) => RECIPES.find(r => r.id === id);
  ok(by('bread').station === 'hand' && by('bread').in[0][0] === 'apple', 'the old bread recipe is as it was');
  for (const id of ['bread_wheat', 'soup', 'pie']) {
    const r = by(id);
    ok(r.station === 'cook' && St.recipeTabId(r) === 'food' && U.recipeUnlocked(r, { [r.in[0][0]]: 1 }) && !U.recipeUnlocked(r, {}),
      `${r.name}: cooked, in Food, unlocked by ${r.in[0][0]}`);
  }
  const world = field();
  ok(!St.stationAvailable(world, 10.5, 80, 'cook'), 'no fire, no cooking');
  W.setTile(world, 11, 79, BLOCK.CAMPFIRE);
  ok(St.stationAvailable(world, 10.5, 80, 'cook'), 'a campfire cooks');
  W.setTile(world, 11, 79, BLOCK.FURNACE);
  ok(St.stationAvailable(world, 10.5, 80, 'cook'), 'so does a furnace');
  const inv = I.makeInventory();
  inv.hotbar[0] = slot('wheat', 3);
  ok(Cr.craftBatches(inv, [], by('bread_wheat')) && count(inv, 'bread') === 1 && count(inv, 'wheat') === 0, 'three wheat make one bread');
});

await section('Planting', () => {
  const world = field();
  ok(F.plantSpot(world, 10, 80).y === 79 && F.plantSpot(world, 10, 79).y === 79, 'tap the grass or the air above it');
  ok(!F.plantSpot(world, 10, 78), 'not in mid air');
  W.setTile(world, 11, 80, BLOCK.STONE);
  ok(!F.plantSpot(world, 11, 80) && !F.plantSpot(world, 11, 79), 'not on stone');
  W.setTile(world, 12, 80, BLOCK.DIRT);
  ok(F.plant(world, 12, 80, 'seed_carrot') && W.getTile(world, 12, 79) === BLOCK.CARROT_CROP, 'dirt will do');
  ok(!F.plant(world, 12, 80, 'seed_wheat'), 'one plant to a place');
});

await section('Growing', () => {
  const world = field();
  F.plant(world, 10, 79, 'seed_carrot');
  F.plant(world, 30, 79, 'seed_carrot');
  W.setTile(world, 33, 80, BLOCK.WATER);
  F.tendCrops(world, 30);
  const secs = CROPS[BLOCK.CARROT_CROP].secs;
  ok(F.cropStage(world, 10, 79) === 0, 'starts at the first picture');
  const seen = new Set([0]);
  for (let t = 0; t < secs; t += 10) { F.advanceClock(world, 10); seen.add(F.cropStage(world, 10, 79)); }
  ok(seen.size === 4 && F.isRipe(world, 10, 79), 'four pictures, then ripe');
  F.advanceClock(world, 1e7);
  ok(F.isRipe(world, 10, 79) && W.getTile(world, 10, 79) === BLOCK.CARROT_CROP, 'left for ages, it is still there');

  const a = field();
  F.plant(a, 10, 79, 'seed_carrot');
  F.plant(a, 30, 79, 'seed_carrot');
  W.setTile(a, 33, 80, BLOCK.WATER);
  W.setTile(a, 14, 80, BLOCK.WATER);
  F.tendCrops(a, 20);
  F.advanceClock(a, secs * 0.7);
  ok(F.isRipe(a, 30, 79) && !F.isRipe(a, 10, 79), 'water 3 tiles away hurries it; 4 does not');
  // Taking the water away must not shrink it.
  const b = field();
  F.plant(b, 10, 79, 'seed_wheat');
  W.setTile(b, 11, 80, BLOCK.WATER);
  F.tendCrops(b, 10);
  F.advanceClock(b, 200);
  const was = F.cropStage(b, 10, 79);
  W.setTile(b, 11, 80, BLOCK.GRASS);
  F.tendCrops(b, 10);
  ok(was > 0 && F.cropStage(b, 10, 79) === was, 'taking the water away keeps what has grown');
});

await section('Harvest', () => {
  for (const id of Object.keys(CROPS).map(Number).filter(i => CROPS[i].gives)) {
    const crop = CROPS[id];
    const world = field();
    const inv = I.makeInventory();
    F.plant(world, 10, 79, crop.seed);
    ok(!F.harvest(inv, world, 10, 79).ok && inv.hotbar.concat(inv.bag).every(s => !s), `${BLOCK_META[id].name}: unripe gives nothing`);
    F.advanceClock(world, crop.secs);
    const r = F.harvest(inv, world, 10, 79);
    ok(r.ok && crop.gives.every(([it, n]) => count(inv, it) === n), `${BLOCK_META[id].name}: exact pickings`);
    ok(W.getTile(world, 10, 79) === id && F.cropStage(world, 10, 79) === 0, `${BLOCK_META[id].name}: planted again`);
  }
  const world = field();
  const inv = I.makeInventory();
  for (const a of [inv.hotbar, inv.bag]) for (let i = 0; i < a.length; i++) a[i] = slot(BLOCK.STONE, 99);
  inv.bag[0] = slot('carrot', 98);
  F.plant(world, 10, 79, 'seed_carrot');
  F.advanceClock(world, 1000);
  const before = JSON.stringify([inv.hotbar, inv.bag]);
  ok(!F.harvest(inv, world, 10, 79).ok && JSON.stringify([inv.hotbar, inv.bag]) === before && F.isRipe(world, 10, 79),
    'a full bag picks nothing and keeps the crop ripe');
});

await section('Digging up', () => {
  const world = field();
  F.plant(world, 10, 79, 'seed_pumpkin');
  ok(JSON.stringify(F.uproot(world, 10, 79)) === '[["seed_pumpkin",1]]' && W.getTile(world, 10, 79) === BLOCK.AIR, 'a young one gives its seed back');
  F.plant(world, 10, 79, 'seed_pumpkin');
  F.advanceClock(world, 1000);
  ok(JSON.stringify(F.uproot(world, 10, 79)) === '[["pumpkin",1],["seed_pumpkin",2]]', 'a ripe one gives its pickings too');
  F.plant(world, 10, 79, 'seed_wheat');
  W.setTile(world, 10, 80, BLOCK.AIR);
  const popped = F.tendCrops(world, 10);
  ok(popped.length === 1 && popped[0].drops[0][0] === 'seed_wheat' && W.getTile(world, 10, 79) === BLOCK.AIR
    && !Object.keys(world.meta.crops).length, 'one whose soil has gone pops out');
});

await section('Saplings', () => {
  const world = field();
  F.plant(world, 10, 79, 'sapling');
  F.advanceClock(world, CROPS[BLOCK.SAPLING].secs);
  W.setTile(world, 10, 77, BLOCK.STONE);
  F.tendCrops(world, 10);
  ok(W.getTile(world, 10, 79) === BLOCK.SAPLING, 'waits under a roof');
  W.setTile(world, 10, 77, BLOCK.AIR);
  F.tendCrops(world, 10);
  ok(W.getTile(world, 10, 79) === BLOCK.WOOD && !Object.keys(world.meta.crops).length, 'grows into a tree');
  ok(isTreeTrunk(world, 10, 79), 'whose trunk he walks in front of, even one grown round him');
  W.setTile(world, 10, 79, BLOCK.AIR);
  ok(Fe.fellTree(world, 10, 79).some(t => t.id === BLOCK.LEAVES), 'which chops down like any tree');
});

await section('Seeds from grass and leaves', () => {
  const world = field(123);
  let tall = 0;
  for (let x = 0; x < 1000; x++) if (F.hasTuft(world, x, 80)) tall++;
  ok(tall > 150 && tall < 350, `about a quarter of grass is tall (${tall}/1000)`);
  W.setTile(world, 10, 79, BLOCK.PLANKS);
  ok(!F.hasTuft(world, 10, 80), 'not under a block');
  ok(F.seedDrops(BLOCK.GRASS, true, () => 0.5)[0].startsWith('seed_'), 'tall grass always gives a seed');
  ok(F.seedDrops(BLOCK.GRASS, false, () => 0.5).length === 0, 'plain grass mostly does not');
  ok(F.seedDrops(BLOCK.LEAVES, false, () => 0.05)[0] === 'sapling' && F.seedDrops(BLOCK.STONE, false, () => 0).length === 0, 'leaves give saplings; stone nothing');
});

await section('Shelter and walls', () => {
  ok(Sh.isCaveOpenTile(BLOCK.WHEAT_CROP) && !Sh.isRoofSolidId(BLOCK.WHEAT_CROP), 'a crop is not a roof');
});

await section('Saving', () => {
  const world = field();
  world.meta.clock = 1234.6;
  F.plant(world, 10, 79, 'seed_wheat');
  F.advanceClock(world, 200);
  const stage = F.cropStage(world, 10, 79);
  const data = JSON.parse(JSON.stringify(W.serializeWorld(world)));
  ok(JSON.stringify(data.meta.crops) === '{"10,79":[0,1235,0]}', 'three whole numbers a crop');
  const back = W.deserializeWorld(data);
  ok(W.getTile(back, 10, 79) === BLOCK.WHEAT_CROP && F.cropStage(back, 10, 79) === stage && stage > 0, 'a crop comes back as far grown');
  delete data.meta.crops;
  delete data.meta.clock;
  const old = W.deserializeWorld(data);
  ok(old && old.meta.clock === 0 && Object.keys(old.meta.crops).length === 0, 'an old save loads with no crops and a fresh clock');
  ok(M.deserializeMeta(null).clock === 0, 'and so does a save with no meta');
});

await section('In the game', async () => {
  const GC = await load('js/session/GameController.js');
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
  const { world, inv, input, ui, player, ents } = s;
  const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
  s.ents.hostiles.length = 0;
  // A clear flat garden well away from spawn.
  const x0 = 300, y = 30;
  const garden = () => {
    for (let x = x0 - 8; x < x0 + 12; x++) {
      for (let j = y - 12; j <= y; j++) W.setTile(world, x, j, BLOCK.AIR);
      W.setTile(world, x, y + 1, BLOCK.GRASS);
      W.setTile(world, x, y + 2, BLOCK.STONE);
    }
  };
  garden();
  const stand = () => { player.x = x0 + 0.5; player.y = y + 0.99; player.vx = player.vy = 0; };
  inv.hotbar.fill(null); inv.bag.fill(null);
  inv.hotbar[0] = slot('seed_carrot', 3);
  I.selectHotbar(inv, 0); I.syncEquippedTool(inv);
  stand();
  frame();
  const tap = (tx, ty) => { input.tapPlace = { tx, ty }; frame(); };

  for (const mode of ['classic', 'kids']) {
    const sv = await load('js/save/save.js');
    sv.save.controlMode = mode;
    stand(); frame();
    const x = mode === 'kids' ? x0 + 2 : x0 + 1;
    const had = count(inv, 'seed_carrot');
    tap(x, y + 1);
    ok(W.getTile(world, x, y) === BLOCK.CARROT_CROP && count(inv, 'seed_carrot') === had - 1, `${mode}: tapping grass plants one seed`);
    tap(x, y);
    ok(W.getTile(world, x, y) === BLOCK.CARROT_CROP && /growing/.test(ui.toast), `${mode}: tapping a young one says so and leaves it`);
    input.kidsQueue = []; input.moveTarget = null;
    world.meta.clock += 1000;
    stand(); frame();
    const carrots = count(inv, 'carrot');
    const seeds = count(inv, 'seed_carrot');
    tap(x, y);
    ok(count(inv, 'carrot') === carrots + 2 && count(inv, 'seed_carrot') === seeds + 1 && F.cropStage(world, x, y) === 0,
      `${mode}: tapping a ripe one picks it and replants`);
  }

  // Kids: a tap out of reach is queued, he walks there and plants.
  stand(); frame();
  const far = x0 + 8;
  const had = count(inv, 'seed_carrot');
  tap(far, y + 1);
  ok(W.getTile(world, far, y) === BLOCK.AIR && count(inv, 'seed_carrot') === had, 'out of reach: nothing yet');
  frame(150);
  ok(W.getTile(world, far, y) === BLOCK.CARROT_CROP && count(inv, 'seed_carrot') === had - 1, 'he walks over and plants it');
  world.meta.clock += 1000;
  stand(); frame();
  const before = count(inv, 'carrot');
  tap(far, y);
  frame(150);
  ok(count(inv, 'carrot') === before + 2, 'and walks over to pick it');

  // The use key picks a ripe crop beside him.
  world.meta.clock += 1000;
  player.x = far + 0.5; player.y = y + 0.99; player.vy = 0;
  frame();
  ok(ui.prompt && /Pick/.test(ui.prompt) || (ui.touchAct && ui.touchAct.label === 'Pick'), 'says it can be picked');
  const c2 = count(inv, 'carrot');
  input.usePressed = true; frame();
  ok(count(inv, 'carrot') === c2 + 2, 'F picks it');

  // Digging the soil out from under a young crop gives the seed back, once.
  const sv = await load('js/save/save.js');
  sv.save.controlMode = 'classic';
  ents.drops.length = 0;
  stand(); frame();
  const n = count(inv, 'seed_carrot', ents);
  const bx = x0 + 1;
  input.holdMining = true; input.pointerDown = true;
  input.mineTx = input.placeTx = bx; input.mineTy = input.placeTy = y + 1;
  frame(45);
  input.holdMining = input.pointerDown = false; input.mineTx = input.placeTx = null;
  frame(30);
  ok(W.getTile(world, bx, y) === BLOCK.AIR && W.getTile(world, bx, y + 1) === BLOCK.AIR, 'the crop goes with its soil');
  ok(count(inv, 'seed_carrot', ents) >= n + 1 && !world.meta.crops[bx + ',' + y], `and the seed comes back (${n} then ${count(inv, 'seed_carrot', ents)})`);

  // Sleeping moves the world clock on by the night.
  const clock = world.meta.clock;
  s.timeOfDay = 0.9; frame();
  const mid = world.meta.clock;
  s.timeOfDay = 0.28; frame();
  ok(mid > clock && world.meta.clock - mid > 150, `sleeping counts as time (${Math.round(world.meta.clock - mid)} s)`);
});

console.log(failed ? `\n${failed} failed` : '\nAll farming tests passed');
process.exit(failed ? 1 : 0);

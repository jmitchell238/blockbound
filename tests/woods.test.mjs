// Everything made of wood comes in every wood, and each behaves alike.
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
const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, BLOCK_TABLE_SIZE, TIMBER, LOG_OF, WOODS, WOODEN, inWood, oakOf, woodOf } = B;
const { RECIPES } = await load('js/content/recipes.js');
const { WALL } = await load('js/content/walls.js');
const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/unlocks.js');
const Cr = await load('js/interact/crafting.js');
const M = await load('js/interact/meta.js');
const Use = await load('js/interact/use.js');
const V = await load('js/interact/villagers.js');
const { VILLAGERS, everyTrade } = await load('js/content/villagers.js');
const { itemName } = await load('js/content/items.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { creativeGroup } = await load('js/content/catalog.js');
const T = await load('js/content/tools.js');
const Ops = await load('js/interact/bagOps.js');
const Wld = await load('js/world/index.js');
(await load('js/world/villages.js')).villageSwitch.on = false;
const House = await load('js/world/house.js');
const Sh = await load('js/world/shelter.js');
const P = await load('js/player/index.js');
const Queue = await load('js/interact/craftQueue.js');
const Size = await load('js/core/worldSize.js');

const slot = (id, count = 1) => ({ id, count });
const inv = (hot = [], bag = []) => {
  const v = I.makeInventory();
  hot.forEach((s, i) => { v.hotbar[i] = s; });
  bag.forEach((s, i) => { v.bag[i] = s; });
  return v;
};
/** A flat stone floor at y = 80 in open air. */
function flat() {
  Size.applyWorldSize(1024);
  const world = Wld.makeWorld(1);
  world.surface.fill(79);
  for (let x = 0; x < 1024; x++) Wld.setTile(world, x, 80, BLOCK.STONE);
  return world;
}
const recipe = (id) => RECIPES.find(r => r.id === id);
const EXTRA = WOODS.slice(1);
const LOG = LOG_OF;
const planks = (w) => inWood(BLOCK.PLANKS, w);
/** The things a child carries: not the door's top or the left-facing slope. */
const ITEMS = WOODEN.filter(id => id !== BLOCK.DOOR_TOP && id !== BLOCK.SLOPE_WOOD_L && id !== BLOCK.STEPS_L);
const FAMILIES = ['planks', 'ladder', 'platform', 'chest', 'door', 'sign', 'house_sign', 'fence', 'table', 'chair',
  'shelf', 'bed', 'wood_half', 'wood_slope', 'wall_wood'];

await section('Every wooden thing is there in all seven woods', () => {
  const ids = WOODS.flatMap(w => WOODEN.map(id => inWood(id, w)));
  ok(new Set(ids).size === ids.length && ids.every(id => BLOCK_META[id] && id < BLOCK_TABLE_SIZE), 'every one has its own block');
  ok(WOODS.join() === 'oak,birch,pine,spruce,palm,maple,cherry', 'oak, birch, pine, spruce, palm, maple, cherry');
  for (const w of EXTRA) {
    ok(WOODEN.every(oak => {
      const a = BLOCK_META[oak];
      const b = BLOCK_META[inWood(oak, w)];
      return ['solid', 'walkThrough', 'platform', 'climb', 'shape', 'mine', 'decor', 'thin', 'mount', 'interact', 'light']
        .every(k => a[k] === b[k]) && oakOf(inWood(oak, w)) === oak && woodOf(inWood(oak, w)) === w;
    }), `${w}: behaves like oak in every way the block table says`);
    ok(WOODEN.every(oak => {
      const n = inWood(oak, w);
      return BLOCK_META[oak].drops == null ? BLOCK_META[n].drops == null : BLOCK_META[n].drops === inWood(BLOCK_META[oak].drops, w);
    }), `${w}: digs up as itself`);
    ok(WOODEN.every(oak => BLOCK_META[inWood(oak, w)].color !== BLOCK_META[oak].color), `${w}: its own color`);
    ok(ITEMS.every(oak => new RegExp('^' + TIMBER[w].name, 'i').test(itemName(inWood(oak, w)))), `${w}: named for its wood`);
    ok(ITEMS.every(oak => creativeCatalog().includes(inWood(oak, w))) && creativeCatalog().includes('wall_' + w), `${w}: in Creative`);
    ok(ITEMS.every(oak => creativeGroup(inWood(oak, w)) === creativeGroup(oak)), `${w}: under the same Creative tab`);
    ok(ITEMS.every(oak => Ops.itemInfo(slot(inWood(oak, w))) === Ops.itemInfo(slot(oak))), `${w}: says the same thing`);
    ok(ITEMS.every(oak => T.TOOL_BLOCKS.axe.includes(oak) === T.TOOL_BLOCKS.axe.includes(inWood(oak, w))
      && I.toolPowerFor('wood_axe', oak) === I.toolPowerFor('wood_axe', inWood(oak, w))), `${w}: an axe is as quick through it`);
  }
});

await section('Recipes', () => {
  ok(FAMILIES.every(of => EXTRA.every(w => recipe(of + '_' + w)?.of === of)), 'each wooden thing has a recipe in each wood');
  for (const w of WOODS) {
    const v = inv([slot(LOG[w], 1)]);
    const r = recipe(w === 'oak' ? 'planks' : 'planks_' + w);
    ok(I.craft(v, r) && I.countItem(v, planks(w)) === 4 && !I.countItem(v, LOG[w]), `a ${w} log makes 4 of its planks`);
    ok(WOODS.filter(o => o !== w).every(o => !I.canCraft(inv([slot(LOG[o], 9)]), r)), `and no other log does`);
  }
  for (const of of FAMILIES.slice(1)) {
    for (const w of WOODS) {
      const r = recipe(w === 'oak' ? of : of + '_' + w);
      const stock = () => inv(r.in.map(([id, n]) => slot(id, n)));
      const v = stock();
      const made = I.craft(v, r) && I.countItem(v, r.out[0]) === r.out[1]
        && r.in.every(([id]) => !I.countItem(v, id));
      const others = WOODS.filter(o => o !== w).every(o => !I.canCraft(inv(r.in.map(([id, n]) => slot(inWood(id, o), 99)))
        , r) || !r.in.some(([id]) => woodOf(id)));
      if (!made || !others) ok(false, `${r.name} takes its own wood and nothing else`);
    }
  }
  ok(true, 'every wooden thing is made from its own wood');

  // Anything that only needs wood takes a mix, the ordinary kind first.
  const table = recipe('workbench');
  const v = inv([slot(planks('pine'), 2), slot(BLOCK.PLANKS, 1), slot(planks('spruce'), 5)]);
  ok(I.craft(v, table), 'mixed planks make a Workbench');
  ok(!I.countItem(v, BLOCK.PLANKS) && !I.countItem(v, planks('pine')) && I.countItem(v, planks('spruce')) === 4,
    'ordinary first, then pine, then spruce: exactly four taken');
  const chest = [slot(planks('spruce'), 4)];
  const mixed = inv([slot(planks('pine'), 2)]);
  ok(Cr.craftBatches(mixed, [chest], recipe('stick'), 5) && I.countItem(mixed, 'stick') === 20
    && !I.countItem(mixed, planks('pine')) && chest[0].count === 1, 'from pockets and a chest: five taken, one left');
  const everything = RECIPES.filter(r => r.in.some(([id, , own]) => id === BLOCK.PLANKS && !own));
  ok(everything.length > 5 && everything.every(r => EXTRA.every(w =>
    I.canCraft(inv(r.in.map(([id, n]) => slot(id === BLOCK.PLANKS ? planks(w) : id, n))), r))),
  `tools and the like take pine or spruce planks (${everything.length} recipes)`);

  for (const trade of VILLAGERS.flatMap(x => everyTrade(x.trades)).filter(t => t.give[0] === BLOCK.PLANKS)) {
    const t = inv([slot(planks('spruce'), trade.give[1] - 1), slot(planks('pine'), 2)]);
    ok(V.doTrade(t, trade, itemName) === '' && I.countFor(t, BLOCK.PLANKS) === 1
      && I.countItem(t, trade.get[0]) === trade.get[1], 'a trade for planks takes any, the exact amount');
  }
});

await section('Stopping the queue gives back exactly what was taken', () => {
  const world = flat();
  const v = inv([slot(planks('pine'), 1), slot(BLOCK.PLANKS, 1), slot(planks('spruce'), 3)]);
  const before = JSON.stringify([v.hotbar, v.bag]);
  const q = Queue.makeQueue();
  const player = { x: 5, y: 80, vx: 0, onGround: true };
  Queue.addJob(q, { inv: v, world, player }, recipe('workbench'), 1);
  const ctx = { world, player, inv: v, busy: false, drop: () => {} };
  for (let i = 0; i < 50 && !q.held; i++) Queue.stepQueue(q, 0.1, ctx);
  ok(!!q.held, 'he starts on it');
  Queue.endQueue(q, ctx);
  ok(JSON.stringify([v.hotbar, v.bag]) === before, 'every plank back where it was');
});

await section('The craft list', () => {
  const world = flat();
  const player = { x: 5, y: 80 };
  const view = (v, known, ui = {}) => { world.meta.known = known; return Cr.craftView(v, world, player, ui, false); };
  const all = Cr.craftView(inv(), world, player, {}, true);
  ok(all.list.filter(r => U.familyOf(r.recipe) === 'door').length === 1 && all.list.every(r => !r.recipe.of || r.kinds > 1),
    'one tile for each thing');
  ok(FAMILIES.every(of => all.list.some(r => U.familyOf(r.recipe) === of && r.kinds === WOODS.length)), 'with every wood behind it');
  const door = Cr.craftView(inv(), world, player, { craftSelected: 'door' }, true);
  ok(door.woods.map(r => r.recipe.wood || 'oak').join() === WOODS.join(), 'in the order of the woods');

  for (const w of WOODS) {
    const known = { [LOG[w]]: 1, [BLOCK.WOOD]: 1, [BLOCK.PLANKS]: 1, [planks(w)]: 1 };
    const got = view(inv([slot(planks(w), 6)]), known);
    const tile = got.list.find(r => U.familyOf(r.recipe) === 'door');
    ok(tile && tile.can && (tile.recipe.wood || 'oak') === w, `with only ${w} planks the Door tile offers a ${w} door`);
  }
  const known = { [BLOCK.PLANKS]: 1, [planks('pine')]: 1, [planks('spruce')]: 1 };
  const both = inv([slot(planks('pine'), 6), slot(planks('spruce'), 6)]);
  const pick = view(both, known, { craftWood: 'spruce' }).list.find(r => U.familyOf(r.recipe) === 'door');
  ok(pick.recipe.id === 'door_spruce', 'the wood he last picked is offered first');
  const plain = view(inv([slot(BLOCK.PLANKS, 6)]), { [BLOCK.PLANKS]: 1 }, { craftSelected: 'door' });
  ok(!plain.woods.length, 'no choice to show until another wood is found');
  ok(Cr.anyWoodRecipe(inv([slot(LOG.pine, 1)]), world, player, {}, true, 'planks') === 'planks_pine', 'a hint picks the log he has');
});

await section('Finding recipes', () => {
  const meta = { known: {}, fresh: {} };
  const v = inv([slot(planks('spruce'), 1)]);
  const first = U.learnFromInventory(meta, v);
  ok(first.length && new Set(first.map(U.familyOf)).size === first.length, 'news counts things, not woods');
  ok(U.recipeUnlocked(recipe('stick'), meta.known) && U.recipeUnlocked(recipe('door_spruce'), meta.known),
    'spruce planks count as Planks');
  v.hotbar[1] = slot(planks('pine'), 1);
  ok(!U.learnFromInventory(meta, v).some(r => r.of), 'another wood of a known thing is not announced');
  const old = { [BLOCK.PLANKS]: 1, [BLOCK.WOOD]: 1 };
  ok(['planks', 'door', 'chest', 'stick', 'bed'].every(id => U.recipeUnlocked(recipe(id), old)), 'what was open stays open');
});

await section('Saplings can be had', () => {
  for (const id of ['pine', 'spruce', 'birch', 'maple', 'palm', 'cherry'].map(B.saplingItem)) {
    const trade = VILLAGERS.flatMap(v => everyTrade(v.trades)).find(t => t.get[0] === id);
    const v = trade && inv([slot(trade.give[0], trade.give[1])]);
    ok(trade && V.doTrade(v, trade, itemName) === '' && I.countItem(v, id) === 1, `a villager trades a ${itemName(id)}`);
  }
});

await section('Placing and using, wood by wood', () => {
  for (const w of WOODS) {
    const world = flat();
    const p = P.makePlayer(23, 80);
    p.x = 23; p.y = 80;
    const put = (id, x, y) => { p.placeCooldown = 0; return P.tryPlace(p, world, x, y, inWood(id, w)); };
    const door = put(BLOCK.DOOR, 25, 79);
    ok(door && Wld.getTile(world, 25, 78) === inWood(BLOCK.DOOR_TOP, w), `${w} door stands two tall`);
    ok(Wld.isSolid(world, 25, 79) && Wld.isSolid(world, 25, 78), `${w} door is shut`);
    const at = Use.nearInteract(world, world.meta, 24.5, 80);
    ok(at && at.kind === 'door' && at.y === 79, `${w} door has a handle`);
    M.toggleDoor(world.meta, 25, 79);
    ok(!Wld.isSolid(world, 25, 79) && !Use.isSolidWorld(world, world.meta, 25, 78), `${w} door opens`);
    p.facing = -1; // the foot goes the way he faces, clear of the slope below
    ok(put(BLOCK.BED, 19, 79) && B.isBed(Wld.getTile(world, 19, 79)), `${w} bed is a bed`);
    const sleeper = { hp: 1, maxHp: 100, energy: 0, maxEnergy: 100, hunger: 10, maxHunger: 100 };
    const night = Use.trySleep(sleeper, world, 0.9, { x: 19, y: 79 }, inWood(BLOCK.BED, w));
    ok(night.ok && sleeper.hunger === 25 && sleeper.spawnX === 19, `${w} bed: sleep, food and wake-up place`);
    ok(put(BLOCK.LADDER, 21, 79) && put(BLOCK.LADDER, 21, 78) && BLOCK_META[Wld.getTile(world, 21, 78)].climb, `${w} ladder stacks and climbs`);
    ok(put(BLOCK.FENCE, 26, 79) && B.isFence(Wld.getTile(world, 26, 79)), `${w} fence holds animals`);
    ok(put(BLOCK.PLATFORM, 24, 77) && B.isPlatform(Wld.getTile(world, 24, 77)), `${w} platform`);
    p.facing = -1;
    p.placeCooldown = 0;
    ok(P.tryPlace(p, world, 20, 79, inWood(BLOCK.SLOPE_WOOD, w)) && Wld.getTile(world, 20, 79) === inWood(BLOCK.SLOPE_WOOD_L, w),
      `${w} slope faces the way he does`);
    ok(BLOCK_META[Wld.getTile(world, 20, 79)].drops === inWood(BLOCK.SLOPE_WOOD, w), 'and is one item either way');
    Wld.setTile(world, 27, 79, inWood(BLOCK.CHEST, w));
    M.getChest(world.meta, 27, 79)[0] = slot('apple', 3);
    ok(Cr.nearbyChests(world, 24, 80).some(c => c[0]?.id === 'apple'), `crafting reaches into a ${w} chest`);
  }
});

/** A small closed room in one wood, sign in the middle. */
function room(world, x0, w) {
  const id = (oak) => inWood(oak, w);
  for (let x = x0; x <= x0 + 7; x++) {
    Wld.setTile(world, x, 74, id(BLOCK.PLANKS));
    Wld.setTile(world, x, 80, id(BLOCK.PLANKS));
  }
  for (let y = 75; y < 80; y++) {
    Wld.setTile(world, x0, y, id(BLOCK.PLANKS));
    Wld.setTile(world, x0 + 7, y, id(BLOCK.PLANKS));
    for (let x = x0 + 1; x < x0 + 7; x++) Wld.setWall(world, x, y, w === 'oak' ? WALL.WOOD : WALL[w.toUpperCase()]);
  }
  Wld.setTile(world, x0 + 7, 79, id(BLOCK.DOOR));
  Wld.setTile(world, x0 + 7, 78, id(BLOCK.DOOR_TOP));
  Wld.setTile(world, x0 + 2, 79, id(BLOCK.TABLE));
  Wld.setTile(world, x0 + 3, 79, id(BLOCK.CHAIR));
  Wld.setTile(world, x0 + 4, 76, BLOCK.LANTERN);
  Wld.setTile(world, x0 + 3, 77, id(BLOCK.HOUSE_SIGN));
}

await section('Houses', () => {
  for (const w of WOODS) {
    const world = flat();
    room(world, 30, w);
    const report = House.checkHouse(world, 33, 77);
    ok(report.ok, `a ${w} house is a house (${House.firstNeed(report) || 'all there'})`);
    ok(Sh.isShelteredAir(world, 33, 77), `${w}: indoors`);
  }
});

await section('Saving', () => {
  const world = flat();
  const where = [];
  let x = 10;
  for (const w of WOODS) {
    for (const oak of WOODEN) {
      Wld.setTile(world, x, 79, inWood(oak, w));
      where.push([x, inWood(oak, w)]);
      x++;
    }
    Wld.setTile(world, x, 79, inWood(BLOCK.CHEST, w));
    M.getChest(world.meta, x, 79)[0] = slot(planks(w), 7);
    Wld.setTile(world, x + 1, 79, inWood(BLOCK.SIGN, w));
    M.setSignText(world.meta, x + 1, 79, 'My ' + w);
    Wld.setTile(world, x + 2, 79, inWood(BLOCK.DOOR, w));
    Wld.setTile(world, x + 2, 78, inWood(BLOCK.DOOR_TOP, w));
    M.toggleDoor(world.meta, x + 2, 79);
    x += 4;
  }
  Wld.setWall(world, 5, 70, WALL.PINE);
  Wld.setWall(world, 6, 70, WALL.SPRUCE);
  EXTRA.forEach((w, i) => Wld.setWall(world, 8 + i, 70, WALL[w.toUpperCase()]));
  const back = Wld.deserializeWorld(JSON.parse(JSON.stringify(Wld.serializeWorld(world))));
  ok(where.every(([at, id]) => Wld.getTile(back, at, 79) === id), 'every block comes back');
  ok(Wld.getWall(back, 5, 70) === WALL.PINE && Wld.getWall(back, 6, 70) === WALL.SPRUCE, 'and the back walls');
  ok(EXTRA.every((w, i) => Wld.getWall(back, 8 + i, 70) === WALL[w.toUpperCase()]), 'in every wood');
  x = 10;
  for (const w of WOODS) {
    x += WOODEN.length;
    ok(M.getChest(back.meta, x, 79)[0]?.id === planks(w) && M.getChest(back.meta, x, 79)[0].count === 7, `${w} chest keeps its things`);
    ok(M.getSignText(back.meta, x + 1, 79) === 'My ' + w, `${w} sign keeps its words`);
    ok(M.isDoorOpen(back.meta, x + 2, 79) && !Wld.isSolid(back, x + 2, 78), `${w} door stays open`);
    x += 4;
  }
  const items = WOODS.flatMap((w, i) => ITEMS.slice(i * 2, i * 2 + 4).map(oak => slot(inWood(oak, w), 5))).concat(slot('wall_pine', 2), slot('wall_cherry', 3));
  const v = inv(items.slice(0, 8), items.slice(8));
  const again = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(v))));
  ok(JSON.stringify(I.serializeInv(again)) === JSON.stringify(I.serializeInv(v)), 'the bag too');
});

await section('In the running game', async () => {
  const GC = await load('js/session/GameController.js');
  const { save } = await load('js/save/save.js');
  const { makeInput } = await load('js/input/input.js');
  save.controlMode = 'classic';
  const input = makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { world, player, inv: v, ui, ents } = s;
  for (let i = 0; i < 90; i++) GC.gameUpdate(1 / 60);
  const px = Math.floor(player.x);
  const feet = Math.floor(player.y - 0.01);
  const calm = () => { for (const k of ['hostiles', 'critters', 'animals']) if (ents[k]) ents[k].length = 0; };
  const clear = () => {
    for (let x = px - 8; x <= px + 8; x++) {
      for (let y = feet - 5; y <= feet; y++) Wld.setTile(world, x, y, BLOCK.AIR);
      Wld.setTile(world, x, feet + 1, BLOCK.STONE);
    }
    ents.drops.length = 0;
  };
  const dig = (x, y, what) => {
    for (let i = 0; i < 400 && Wld.getTile(world, x, y) === what; i++) {
      calm();
      input.mineTx = x; input.mineTy = y; input.holdMining = true; input.pointerDown = true;
      GC.gameUpdate(1 / 60);
    }
    input.holdMining = false; input.pointerDown = false; input.mineTx = null;
  };
  /** Carried plus lying about. */
  const count = (id) => I.countItem(v, id) + ents.drops.filter(d => d.id === id).reduce((n, d) => n + (d.count || 1), 0);

  for (const w of WOODS) {
    clear();
    v.hotbar.fill(null); v.bag.fill(null);
    const door = inWood(BLOCK.DOOR, w);
    Wld.setTile(world, px + 2, feet, door);
    Wld.setTile(world, px + 2, feet - 1, inWood(BLOCK.DOOR_TOP, w));
    dig(px + 2, feet - 1, inWood(BLOCK.DOOR_TOP, w));
    ok(Wld.getTile(world, px + 2, feet) === BLOCK.AIR && count(door) === 1, `digging a ${w} door's top gives one ${w} door`);

    clear();
    v.hotbar.fill(null); v.bag.fill(null);
    const chest = inWood(BLOCK.CHEST, w);
    Wld.setTile(world, px + 2, feet, chest);
    M.getChest(world.meta, px + 2, feet)[0] = slot('apple', 4);
    player.x = px + 0.5;
    calm();
    GC.handleUse(s, true);
    ok(ui.chestOpen && ui.chestOpen.slots[0]?.id === 'apple', `a ${w} chest opens`);
    ui.chestOpen = null;
    dig(px + 2, feet, chest);
    ok(count(chest) === 1 && count('apple') === 4, `breaking it spills everything, nothing lost or doubled`);

    clear();
    Wld.setTile(world, px + 2, feet, inWood(BLOCK.SIGN, w));
    player.x = px + 0.5;
    calm();
    GC.handleUse(s, true);
    ok(ui.signEdit && ui.signEdit.x === px + 2, `a ${w} sign can be written on`);
    ui.signEdit = null;
  }
  clear();
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nAll wood checks passed');
process.exit(0);

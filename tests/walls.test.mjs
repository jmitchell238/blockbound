/** Back walls: saving, placing and taking down, counting, light, shelter, monsters and drawing. */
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

const { BLOCK } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const { WALL, WALL_TYPES, WALL_ITEMS } = await load('js/content/walls.js');
const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/unlocks.js');
const M = await load('js/interact/meta.js');
const St = await load('js/interact/stations.js');
const Cr = await load('js/interact/crafting.js');
const W = await load('js/interact/walls.js');
const Wld = await load('js/world/index.js');
// Its fixtures want open country: villages have their own test.
(await load('js/world/villages.js')).villageSwitch.on = false;
const Sh = await load('js/world/shelter.js');
const Size = await load('js/core/worldSize.js');
const { creativeCatalog } = await load('js/core/difficulty.js');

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
const walls = (world) => world.walls.reduce((n, v) => n + (v ? 1 : 0), 0);
/** Items carried plus walls standing: must never change in survival. */
const total = (v, world) => [v.hotbar, v.bag].flat()
  .reduce((n, s) => n + (s && WALL_ITEMS.includes(s.id) ? s.count : 0), 0) + walls(world);

await section('Items and recipes', () => {
  ok(WALL_ITEMS.length === 23 && new Set(WALL_ITEMS).size === 23, 'sixteen back walls and seven background fences');
  for (const t of Object.values(WALL_TYPES)) {
    const r = RECIPES.find(x => x.out[0] === t.item);
    ok(r && r.station === 'hand' && r.in.length === 1 && r.in[0][0] === t.from && r.in[0][1] === 1 && r.out[1] === 4,
      `${t.name}: one block by hand makes four`);
    ok(St.recipeTabId(r) === 'blocks' && !U.recipeUnlocked(r, {}) && U.recipeUnlocked(r, { [t.from]: 1 }),
      `${t.name}: in Blocks, unlocked by the block`);
  }
  const v = inv([slot(BLOCK.PLANKS, 2)]);
  ok(Cr.craftBatches(v, [], RECIPES.find(x => x.id === 'wall_wood'), 2) && I.countItem(v, 'wall_wood') === 8,
    'crafting two batches gives eight');
});

await section('Placing, taking down and swapping', () => {
  const world = flat();
  const v = inv([slot('wall_wood', 8), slot('wall_stone', 1)]);
  const tap = (x, y, id = 'wall_wood', free) => W.applyWall(v, world, x, y, id, free);
  ok(!tap(10, 60).ok && total(v, world) === 9, 'nothing floats in mid air');
  ok(tap(10, 79).action === 'place' && Wld.getWall(world, 10, 79) === WALL.WOOD, 'a wall goes beside the floor');
  ok(tap(10, 78).action === 'place', 'and then beside that wall');
  ok(total(v, world) === 9, 'nothing made or lost by placing');
  ok(W.planWallTap(world, 10, 80, 'wall_wood') === null, 'a solid block is not about walls');
  v.selected = 1;
  const r = tap(10, 78, 'wall_stone');
  ok(r.action === 'swap' && Wld.getWall(world, 10, 78) === WALL.STONE && I.countItem(v, 'wall_wood') === 7
    && I.countItem(v, 'wall_stone') === 0, 'another kind swaps and gives the old one back');
  ok(tap(10, 78, 'wall_wood').action === 'swap' && I.countItem(v, 'wall_stone') === 1, 'and back again');
  ok(tap(10, 78).action === 'take' && !Wld.getWall(world, 10, 78), 'the same kind takes it down');
  ok(total(v, world) === 9, 'the count never moved');
  Wld.setTile(world, 10, 79, BLOCK.TORCH);
  ok(W.planWallTap(world, 10, 79, 'wall_wood') === null, 'a wall with a torch in front stays put');
  ok(W.planWallTap(world, 10, 79, 'wall_stone').action === 'swap', 'but can still be changed');
  Wld.setTile(world, 11, 79, BLOCK.CHEST);
  ok(tap(11, 79).action === 'place', 'a wall goes behind a chest');
  ok(W.planWallTap(world, 11, 79, 'wall_wood') === null && W.planWallTap(world, 11, 79, 'wall_stone') === null,
    'after that, tapping the chest opens it');
  ok(!W.applyWall(inv(), world, 12, 79, 'wall_wood').ok && !Wld.getWall(world, 12, 79), 'none left, none placed');
});

await section('A full bag', () => {
  const world = flat();
  const full = () => {
    const v = inv([slot('wall_stone', 5)]);
    for (let i = 1; i < v.hotbar.length; i++) v.hotbar[i] = slot(BLOCK.DIRT, 99);
    v.bag.fill(null).forEach((_, i) => { v.bag[i] = slot(BLOCK.SAND, 99); });
    return v;
  };
  world.walls[79 * 1024 + 5] = WALL.WOOD;
  let v = full();
  const before = JSON.stringify(v);
  ok(W.applyWall(v, world, 5, 79, 'wall_stone').why === 'Your bag is full' && JSON.stringify(v) === before
    && Wld.getWall(world, 5, 79) === WALL.WOOD, 'swapping with no room changes nothing');
  v.hotbar[0] = slot('wall_wood', 99);
  ok(!W.applyWall(v, world, 5, 79, 'wall_wood').ok && Wld.getWall(world, 5, 79) === WALL.WOOD,
    'taking down with no room leaves the wall up');
  v = full();
  v.hotbar[0] = slot('wall_stone', 1);
  ok(W.applyWall(v, world, 5, 79, 'wall_stone').ok && v.hotbar[0].id === 'wall_wood' && total(v, world) === 2,
    'swapping your last one puts the old one in that slot');
});

await section('Creative', () => {
  const world = flat();
  const v = inv([slot('wall_brick', 1)]);
  W.applyWall(v, world, 3, 79, 'wall_brick', true);
  W.applyWall(v, world, 3, 79, 'wall_brick', true);
  ok(v.hotbar[0].count === 1 && walls(world) === 0, 'nothing is used up or handed out');
  ok(WALL_ITEMS.every(id => creativeCatalog().includes(id)), 'the creative list has every wall');
});

await section('Saving', () => {
  const world = flat();
  const plain = Wld.serializeWorld(world);
  ok(!('walls' in JSON.parse(JSON.stringify(plain))), 'a world with no walls saves as before');
  const old = Wld.deserializeWorld(JSON.parse(JSON.stringify(plain)));
  ok(old && walls(old) === 0, 'an old save loads with no walls');
  for (let x = 0; x < 200; x++) Wld.setWall(world, x, 79, 1 + (x % 6));
  Wld.setWall(world, 1023, 127, WALL.DIRT);
  const data = JSON.parse(JSON.stringify(Wld.serializeWorld(world)));
  const back = Wld.deserializeWorld(data);
  ok(Buffer.from(back.walls).equals(Buffer.from(world.walls)), 'walls come back exactly');
  ok(Buffer.from(back.tiles).equals(Buffer.from(world.tiles)), 'and so do the blocks');
  data.walls = [200, 10, 1, 5];
  const odd = Wld.deserializeWorld(data);
  ok(odd && walls(odd) === 5 && odd.walls[10] === 1, 'unknown numbers are dropped');

  Size.applyWorldSize(16384);
  const big = Wld.makeWorld(2);
  const bare = JSON.stringify(Wld.serializeWorld(big)).length;
  // Forty rooms, 20 wide and 8 tall.
  for (let room = 0; room < 40; room++) {
    for (let y = 60; y < 68; y++) for (let x = 0; x < 20; x++) Wld.setWall(big, room * 400 + x, y, WALL.BRICK);
  }
  const added = JSON.stringify(Wld.serializeWorld(big)).length - bare;
  ok(added < 10000, `forty walled rooms on the biggest world add ${added} characters`);
});

await section('Indoors, hanging things and monsters', async () => {
  const world = flat();
  for (let x = 20; x <= 30; x++) Wld.setTile(world, x, 72, BLOCK.PLANKS);
  ok(!Sh.isShelteredAir(world, 25, 76), 'an open-sided roof is outdoors');
  Wld.setWall(world, 25, 76, WALL.WOOD);
  ok(Sh.isShelteredAir(world, 25, 76), 'with a back wall it is a room');
  Wld.setWall(world, 50, 76, WALL.WOOD);
  ok(!Sh.isShelteredAir(world, 50, 76), 'a wall with no roof is still outdoors');

  const P = await load('js/player/index.js');
  const p = P.makePlayer ? P.makePlayer(23, 80) : null;
  p.x = 23; p.y = 80; p.placeCooldown = 0;
  Wld.setWall(world, 25, 77, WALL.WOOD);
  const torch = P.tryPlace(p, world, 25, 77, BLOCK.TORCH);
  ok(torch && torch.attach === 'wall', 'a torch hangs on the wall');
  for (const id of [BLOCK.LADDER, BLOCK.SIGN]) {
    p.placeCooldown = 0;
    Wld.setWall(world, 24, 76, WALL.STONE);
    Wld.setTile(world, 24, 76, BLOCK.AIR);
    ok(P.tryPlace(p, world, 24, 76, id), `so does a ${id === BLOCK.LADDER ? 'ladder' : 'sign'}`);
  }
  p.placeCooldown = 0;
  ok(!P.tryPlace(p, world, 21, 76, BLOCK.TORCH), 'but not on thin air');

  const Mob = await load('js/entities/mobs.js');
  const State = await load('js/entities/state.js');
  const spawned = (withWalls) => {
    const w = flat();
    if (withWalls) for (let x = 0; x < 1024; x++) for (let y = 70; y < 80; y++) Wld.setWall(w, x, y, WALL.STONE);
    const ents = State.makeEntityState();
    const who = P.makePlayer(100, 80);
    const random = Math.random;
    let n = 0;
    Math.random = () => [0, 0.9, 0.5, 0.2][n++ % 4];
    try {
      for (let i = 0; i < 20; i++) Mob.updateHostiles(ents, w, who, 1 / 60 * 60, 0, { toast: '' }, {});
    } finally { Math.random = random; }
    return ents.hostiles.length;
  };
  ok(spawned(false) > 0, 'monsters appear at night in the open');
  ok(spawned(true) === 0, 'and not in front of a wall');
});

await section('Taps in a session', async () => {
  const store = {};
  globalThis.localStorage ||= {
    getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
  };
  const GC = await load('js/session/GameController.js');
  const { save } = await load('js/save/save.js');
  const { makeInput } = await load('js/input/input.js');
  save.controlMode = 'classic';
  const input = makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { world, player, inv: v, ui } = s;
  s.ents.hostiles.length = 0;
  for (let i = 0; i < 90; i++) GC.gameUpdate(1 / 60);
  const px = Math.floor(player.x);
  const feet = Math.floor(player.y - 0.01);
  for (let x = px - 8; x <= px + 8; x++) {
    for (let y = feet - 5; y <= feet; y++) Wld.setTile(world, x, y, BLOCK.AIR);
    Wld.setTile(world, x, feet + 1, BLOCK.STONE);
  }
  v.hotbar.fill(null); v.bag.fill(null);
  v.hotbar[0] = slot('wall_wood', 6);
  v.selected = 0;
  // A passing animal would take the tap for itself.
  const calm = () => { for (const k of ['hostiles', 'critters', 'animals']) if (s.ents[k]) s.ents[k].length = 0; };
  const tap = (tx, ty) => { calm(); input.tapPlace = { tx, ty }; GC.gameUpdate(1 / 60); };
  tap(px + 1, feet);
  ok(Wld.getWall(world, px + 1, feet) === WALL.WOOD && v.hotbar[0].count === 5, 'a tap puts up a wall');
  GC.gameUpdate(1 / 60);
  ok(/wall/.test(ui.prompt), `the prompt explains (${ui.prompt})`);
  tap(px + 1, feet);
  ok(Wld.getWall(world, px + 1, feet) === WALL.WOOD && v.hotbar[0].count === 5, 'a second tap leaves it up');
  Object.assign(input, { pointerDown: true, holdMining: true, placeTx: px + 1, placeTy: feet });
  GC.gameUpdate(1 / 60);
  Object.assign(input, { pointerDown: false, holdMining: false, placeTx: null, placeTy: null, mineTx: null, mineTy: null });
  ok(!Wld.getWall(world, px + 1, feet) && v.hotbar[0].count === 6, 'holding it takes it back');
  tap(px + 1, feet);
  input.tapPlace = null;
  input.mineTx = px + 1; input.mineTy = feet; input.holdMining = true; input.pointerDown = true;
  for (let i = 0; i < 120; i++) GC.gameUpdate(1 / 60);
  input.holdMining = false; input.pointerDown = false; input.mineTx = null;
  ok(Wld.getWall(world, px + 1, feet) === WALL.WOOD, 'digging leaves walls alone');

  save.controlMode = 'kids';
  GC.gameUpdate(1 / 60);
  tap(px + 6, feet);
  tap(px + 6, feet - 1);
  ok(input.kidsQueue.length === 2 && !Wld.getWall(world, px + 6, feet), 'kids mode queues far walls');
  for (let i = 0; i < 600 && input.kidsQueue.length; i++) { calm(); GC.gameUpdate(1 / 60); }
  ok(Wld.getWall(world, px + 6, feet) === WALL.WOOD && Wld.getWall(world, px + 6, feet - 1) === WALL.WOOD
    && v.hotbar[0].count === 3, 'and builds them on arrival');
  ok(total(v, world) === 6, 'six walls in, six walls accounted for');
  calm();
  player.x = px + 0.5;
  const far = { tx: px - 7, ty: feet };
  tap(far.tx, far.ty);
  // Nearer, but not yet close enough to build it.
  player.x = px - 1.5;
  tap(far.tx, far.ty);
  ok(!input.kidsQueue.length && !Wld.getWall(world, far.tx, far.ty), 'a second tap cancels a queued wall');
  save.controlMode = 'classic';
});

await section('Drawing and art', async () => {
  const Items = await load('js/render/items.js');
  ok(WALL_ITEMS.every(id => Items.hasItemArt(id)), 'every wall item has its own picture');
  const Ops = await load('js/interact/bagOps.js');
  ok(WALL_ITEMS.every(id => Ops.itemInfo(slot(id)) === 'Goes behind things'), 'and says what it does');
});

console.log(failed ? `\n${failed} failed` : '\nAll wall checks passed');
process.exit(failed ? 1 : 0);

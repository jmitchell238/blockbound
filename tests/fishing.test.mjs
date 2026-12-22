/** Fish and fishing: casting rules, the bite window, every way the line ends, totals, fish staying wet, cost. */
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
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const W = await load('js/world/index.js');
// Its fixtures want open country: villages have their own test.
(await load('js/world/villages.js')).villageSwitch.on = false;
const S = await load('js/core/worldSize.js');
const { BLOCK } = await load('js/content/blocks.js');
const { TOOLS, FOOD } = await load('js/content/tools.js');
const { RECIPES } = await load('js/content/recipes.js');
const { itemName } = await load('js/content/items.js');
const { ACHIEVEMENTS } = await load('js/content/milestones.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { recipeUnlocked } = await load('js/interact/unlocks.js');
const { recipeTabId } = await load('js/interact/stations.js');
const { chooseTool } = await load('js/interact/autoTool.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { hasItemArt } = await load('js/render/items.js');
const I = await load('js/inventory/inventory.js');
const F = await load('js/interact/fishing.js');
const Fish = await load('js/entities/fish.js');
const M = await load('js/entities/mobs.js');
const In = await load('js/input/input.js');

const count = (inv, id) => inv.hotbar.concat(inv.bag).reduce((n, s) => n + (s && s.id === id ? s.count : 0), 0);
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

await section('Items and recipes', () => {
  const rod = RECIPES.find(r => r.id === 'fishing_rod');
  ok(rod.station === 'workbench' && JSON.stringify(rod.in) === '[["wool",2],["stick",3]]' && recipeTabId(rod) === 'tools', 'rod: wool and sticks at the workbench, under Tools');
  ok(recipeUnlocked(rod, { wool: 1 }) && !recipeUnlocked(rod, { stick: 1 }), 'finding wool reveals it');
  const cook = RECIPES.find(r => r.id === 'cooked_fish');
  ok(cook.station === 'cook' && recipeTabId(cook) === 'food' && recipeUnlocked(cook, { fish: 1 }), 'cooked fish by campfire or furnace');
  ok(FOOD.fish.hunger < 20 && FOOD.cooked_fish.hunger > FOOD.fish.hunger * 2, 'raw is little food, cooked is more');
  for (const id of ['fishing_rod', 'fish', 'cooked_fish']) {
    ok(hasItemArt(id) && itemName(id) !== id && creativeCatalog().includes(id) && itemInfo({ id, count: 1 }).length < 40, `${id}: picture, name, line, in Creative`);
  }
  ok(creativeGroup('fishing_rod') === 'tools' && creativeGroup('fish') === 'food', 'Creative groups');
  ok(['first_catch', 'big_blue'].every(id => ACHIEVEMENTS.some(a => a.id === id && a.line.length <= 36)), 'two achievements');
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'fishing_rod', count: 1, durability: 60 };
  ok([BLOCK.STONE, BLOCK.DIRT, BLOCK.WOOD].every(b => !chooseTool(inv, b)), 'Auto tool ignores the rod');
  I.selectHotbar(inv, 0);
  ok(I.wearSelectedTool(inv) === null && inv.hotbar[0].durability === 60, 'knocking on blocks does not wear it');
});

S.applyWorldSize(1024);
const FLOOR = 60;
/** Flat stone ground with `dig(set)` cut into it. */
function land(dig) {
  const world = W.makeWorld(7);
  world.surface.fill(FLOOR);
  const set = (x, y, id) => W.setTile(world, x, y, id, { silent: true });
  for (let x = 0; x < 1024; x++) for (let y = 1; y < FLOOR + 12; y++) set(x, y, y >= FLOOR ? BLOCK.STONE : BLOCK.AIR);
  if (dig) dig(set);
  return world;
}
const pool = (set, x0, w, d) => { for (let x = x0; x < x0 + w; x++) for (let y = 0; y < d; y++) set(x, FLOOR + y, BLOCK.WATER); };
const stand = (x) => ({ x, y: FLOOR - 0.01, facing: 1, hp: 100 });

await section('Casting rules', () => {
  const world = land(set => {
    pool(set, 103, 8, 3);
    pool(set, 203, 1, 2);             // a puddle
    pool(set, 303, 8, 3); for (let y = FLOOR - 8; y < FLOOR; y++) set(302, y, BLOCK.STONE);   // a wall
  });
  const p = stand(101.5);
  const plan = F.planCast(world, p, 105, FLOOR);
  ok(plan.ok && plan.ty === FLOOR && plan.depth === 3 && plan.size === 24, 'water in reach: the float lands on top');
  ok(F.planCast(world, p, 105, FLOOR + 2).ty === FLOOR && F.planCast(world, p, 105, FLOOR - 1).ty === FLOOR, 'deep in it or just above it is the same cast');
  ok(F.planCast(world, p, 99, FLOOR) === null && F.planCast(world, p, 105, FLOOR - 3) === null, 'no water there: the tap means something else');
  ok(/far/.test(F.planCast(world, p, 110, FLOOR).why), 'past about 7 tiles is too far');
  ok(/puddle/.test(F.planCast(world, stand(201.5), 203, FLOOR).why), 'a tiny puddle gives nothing and says so');
  ok(/way/.test(F.planCast(world, stand(300.5), 305, FLOOR).why), 'no casting through a wall');
  const spot = F.castSpot(world, p);
  ok(spot && spot.tx === 104, 'facing water finds a spot a few tiles out');
  ok(F.castSpot(world, { ...p, facing: -1 }) === null, 'facing dry land finds none');
});

await section('The bite', () => {
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'fishing_rod', count: 1, durability: 60 };
  I.selectHotbar(inv, 0);
  const waits = [0, 0.999].map(r => F.startFishing({ tx: 1, ty: 1 }, inv, stand(1), () => r).wait);
  ok(waits[0] >= 2 && waits[1] <= 6 && waits[1] > 5.9, 'the wait is 2 to 6 seconds');
  for (const kids of [false, true]) {
    const f = F.startFishing({ tx: 1, ty: 1 }, inv, stand(1), () => 0);
    ok(F.pull(f) === null, 'the same tap twice does not reel in');
    F.stepFishing(f, 1, kids);
    ok(F.pull(f) === 'early', 'too early');
    ok(F.stepFishing(f, 1.1, kids) === 'bite' && F.pull(f) === 'catch', 'the float dips, a pull catches');
    const window = kids ? F.KIDS_WINDOW : F.BITE_WINDOW;
    ok(F.stepFishing(f, window - 0.05, kids) === null && F.stepFishing(f, 0.1, kids) === 'missed', `the moment lasts ${window} s${kids ? ' in Kids mode' : ''}`);
  }
  ok(F.KIDS_WINDOW > F.BITE_WINDOW && F.BITE_WINDOW >= 1.5, 'Kids get longer');
});

await section('What comes up, and how much', () => {
  const tally = (f) => {
    const rand = seeded(5); const out = { fish: 0, scrap: 0, treasure: 0, blue: 0 };
    for (let i = 0; i < 40000; i++) { const g = F.rollCatch(f, { n: 1 }, rand); out[g.type]++; if (g.kind === 'blue') out.blue++; }
    return out;
  };
  const small = tally({ size: 4, depth: 1 });
  const lake = tally({ size: 40, depth: 4 });
  ok(small.fish > 30000 && small.scrap > 5000 && small.treasure > 300 && small.treasure < 900, 'mostly fish, some scraps, rare treasure');
  ok(small.blue === 0 && lake.blue > 2000 && lake.fish > small.fish && lake.treasure > small.treasure, 'deeper, bigger water is a bit better');
  const stock = F.makeStock();
  for (let i = 0; i < F.STOCK_MAX; i++) F.rollCatch({ size: 40, depth: 4 }, stock);
  const bare = F.rollCatch({ size: 40, depth: 4 }, stock);
  ok(bare.type === 'scrap' && bare.shy && (bare.id === 'stick' || bare.id === BLOCK.LEAVES), 'fished out: only scraps for a while');
  F.refillStock(stock, F.REFILL + 1);
  ok(stock.n === 1, 'one more comes back');

  // An hour of perfect fishing from deep water, a cast every 5 seconds.
  const rand = seeded(9); const st = F.makeStock(); let raw = 0;
  for (let t = 0; t < 3600; t += 5) {
    const g = F.rollCatch({ size: 40, depth: 4 }, st, rand);
    if (g.id === 'fish') raw += g.count;
    F.refillStock(st, 5);
  }
  const perMin = raw / 60;
  console.log(`    ${perMin.toFixed(2)} fish a minute = ${(perMin * FOOD.fish.hunger).toFixed(0)} food raw, ${(perMin * FOOD.cooked_fish.hunger).toFixed(0)} cooked (cow 16, chicken 10, one wheat plot 4; hunger uses 10)`);
  ok(perMin * FOOD.cooked_fish.hunger < 40, 'no more than about two or three cows');
});

await section('Fish stay in water', () => {
  const shapes = {
    lake: set => pool(set, 96, 20, 4),
    well: set => { pool(set, 100, 1, 6); pool(set, 106, 2, 2); },
    stairs: set => { for (let i = 0; i < 12; i++) for (let d = 0; d <= i % 5; d++) set(96 + i, FLOOR + d, BLOCK.WATER); },
    shallow: set => pool(set, 90, 30, 1),
  };
  for (const [name, dig] of Object.entries(shapes)) {
    for (const seed of [1, 2, 3]) {
      const world = land(dig);
      const ents = M.makeEntities ? M.makeEntities() : { drops: [] };
      const rand = seeded(seed);
      let bad = 0, most = 0;
      for (let i = 0; i < 6000; i++) {
        if (i % 700 === 0) Fish.scareFish(ents, 102, FLOOR, 12);
        Fish.updateFish(ents, world, stand(101.5), 1 / 30, rand);
        most = Math.max(most, ents.fish.length);
        for (const f of ents.fish) if (!Fish.fits(world, f.kind, f.x, f.y)) bad++;
      }
      ok(bad === 0 && most <= Fish.FISH_CAP && (name === 'shallow' ? most === 0 : most > 0), `${name} seed ${seed}: ${most} fish, always in deep water`);
    }
  }
  const world = land(set => pool(set, 96, 20, 4));
  const ents = { drops: [] }; const rand = seeded(4);
  for (let i = 0; i < 600; i++) Fish.updateFish(ents, world, stand(101.5), 1 / 30, rand);
  const f = ents.fish[0]; const at = f.x;
  Fish.scareFish(ents, f.x - 1, f.y);
  ok(f.scared > 0 && f.dir === 1, 'a splash sends them away');
  Fish.updateFish(ents, world, stand(101.5), 0.1, rand);
  ok(f.x !== at, 'and fast');
  for (let x = 96; x < 116; x++) for (let y = FLOOR; y < FLOOR + 4; y++) W.setTile(world, x, y, BLOCK.DIRT);
  Fish.updateFish(ents, world, stand(101.5), 0.1, rand);
  ok(ents.fish.length === 0, 'filled in: no fish left flapping in the ground');
  Fish.updateFish(ents, land(set => pool(set, 96, 20, 4)), stand(500), 0.1, rand);
  ok(ents.fish.length === 0, 'none far from the player');

  const t0 = process.hrtime.bigint();
  const big = land(set => pool(set, 80, 60, 6)); const many = { drops: [] };
  for (let i = 0; i < 10000; i++) Fish.updateFish(many, big, stand(101.5), 1 / 60, rand);
  const each = Number(process.hrtime.bigint() - t0) / 1e6 / 10000;
  ok(each < 0.1, `cost: ${(each * 1000).toFixed(1)} microseconds a frame`);
});

await section('Fish in old worlds, never saved', () => {
  let found = 0;
  for (const seed of [123, 777, 424242]) {
    const world = W.generateWorld ? W.generateWorld(seed) : null;
    if (!world) return;
    let at = null;
    for (let x = 0; x < world.w && !at; x++) for (let y = 1; y < world.h - 1; y++) if (Fish.deep(world, x, y)) { at = { x: x + 0.5, y }; break; }
    if (!at) continue;
    const ents = { drops: [] }; const rand = seeded(seed);
    for (let i = 0; i < 600; i++) Fish.updateFish(ents, world, at, 1 / 30, rand);
    if (ents.fish.length) found++;
  }
  ok(found > 0, 'ordinary generated water gets fish');
  const ents = M.deserializeEntities(null);
  ents.fish = [{ kind: 'blue', x: 1, y: 1 }];
  ok(!JSON.stringify(M.serializeEntities(ents)).includes('blue') && M.deserializeEntities(M.serializeEntities(ents)).fish === undefined, 'fish are not in the save');
});

await section('In the game', async () => {
  const GC = await load('js/session/GameController.js');
  const sv = await load('js/save/save.js');
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
  const { world, inv, input, ui, player, ents } = s;
  const frame = (n = 1) => { for (let i = 0; i < n; i++) { s.ents.hostiles.length = 0; GC.gameUpdate(1 / 30); } };
  const x0 = 300, y = 40;
  for (let x = x0 - 10; x < x0 + 16; x++) {
    for (let j = y - 14; j <= y + 8; j++) W.setTile(world, x, j, j <= y ? BLOCK.AIR : BLOCK.STONE);
  }
  for (let x = x0 + 2; x < x0 + 11; x++) for (let j = y + 1; j < y + 5; j++) W.setTile(world, x, j, BLOCK.WATER);
  const rod = () => ({ id: 'fishing_rod', count: 1, durability: TOOLS.fishing_rod.durability });
  const reset = (mode = 'classic') => {
    sv.save.controlMode = mode;
    input.kidsQueue = []; input.moveTarget = null; input.tapPlace = null; input.mineTx = null;
    inv.hotbar.fill(null); inv.bag.fill(null); ents.drops.length = 0;
    inv.hotbar[0] = rod(); I.selectHotbar(inv, 0); I.syncEquippedTool(inv);
    s.fishing = ui.fishing = null; s.paused = false; ui.bagOpen = false; ui.travel = null;
    player.x = x0 + 0.5; player.y = y + 0.99; player.vx = player.vy = 0; player.hp = player.maxHp; player.invuln = 0;
    player.inBoat = false; s._hadBoat = false; player.facing = 1; s.fishStock = F.makeStock();
    frame(2);
  };
  const tap = (tx, ty) => { input.tapPlace = { tx, ty }; frame(); };
  const press = () => { input.usePressed = true; frame(); };
  const cast = () => { tap(x0 + 5, y + 1); return s.fishing; };
  const toBite = () => { for (let i = 0; i < 220 && s.fishing && s.fishing.state !== 'bite'; i++) frame(); };
  const real = Math.random;

  for (const mode of ['classic', 'kids']) {
    reset(mode);
    ok(cast() && ui.fishing === s.fishing && !input.mineTx && !input.moveTarget, `${mode}: tapping water casts, nothing else`);
    frame(); toBite();
    ok(s.fishing && s.fishing.state === 'bite', `${mode}: the float dips`);
    Math.random = () => 0.5;
    tap(x0 + 5, y + 1);
    Math.random = real;
    ok(!s.fishing && count(inv, 'fish') === 1 && inv.hotbar[0].durability === 59 && /Fish/.test(ui.toast), `${mode}: a tap catches; the rod wears once`);
    reset(mode);
    press();
    ok(s.fishing, `${mode}: F casts when facing water`);
    frame(20); press();
    ok(!s.fishing && /Not yet/.test(ui.toast) && count(inv, 'fish') === 0 && inv.hotbar[0].durability === 60, `${mode}: too early: a kind word, nothing lost`);
    cast(); toBite(); frame(90);
    ok(!s.fishing && /got away/.test(ui.toast) && inv.hotbar[0].durability === 60, `${mode}: too late: a kind word`);
    reset(mode);
    const before = W.getTile(world, x0 - 1, y + 1);
    tap(x0 - 1, y + 1); frame(90);
    ok(W.getTile(world, x0 - 1, y + 1) === before && !(input.kidsQueue || []).some(a => a.kind === 'mine'), `${mode}: tapping ground with the rod digs nothing`);
  }

  ui.showTouch = true;
  reset('kids'); frame();
  ok(ui.touchAct && ui.touchAct.label === 'Cast', 'the big button says Cast facing water');
  press();
  frame();
  ok(ui.touchAct.label === 'Reel in', 'then Reel in');
  toBite(); frame();
  ok(ui.touchAct.label === 'Pull!', 'then Pull!');

  const ends = {
    'walking away': () => { player.x -= 1.5; },
    'opening the backpack': () => { ui.bagOpen = true; },
    'pausing': () => { s.paused = true; },
    'being hit': () => { player.hp -= 10; },
    'changing slot': () => { input.hotbarTap = 1; },
    'riding': () => { player.ride = { kind: 'donkey', x: player.x, y: player.y, w: 1, h: 1, vx: 0, vy: 0, facing: 1 }; },
    'a portal': () => { ui.travel = { t: 0, dur: 1, to: { x: 0, y: 0 }, moved: true }; },
    'death': () => { player.hp = 0; },
    'the water going': () => { W.setTile(world, x0 + 5, y + 1, BLOCK.AIR); },
  };
  for (const [name, change] of Object.entries(ends)) {
    reset();
    cast(); frame(5);
    const had = !!s.fishing;
    change(); frame(2);
    ok(had && !s.fishing && !ui.fishing && inv.hotbar.some(t => t && t.id === 'fishing_rod'), `ends cleanly: ${name}`);
    player.ride = null; s.paused = false;
    W.setTile(world, x0 + 5, y + 1, BLOCK.WATER);
  }
  for (const mode of ['classic', 'kids']) {
    reset(mode);
    player.x = x0 + 4.5; player.y = y + 1.2; player.inBoat = true;
    frame(60);
    press();
    ok(player.inBoat && s.fishing && s.fishing.boat, `${mode}: F casts from the boat`);
    frame(1); toBite(); frame(1);
    ok(s.fishing && s.fishing.state === 'bite', `${mode}: the bobbing boat keeps the line`);
    press();
    ok(!s.fishing && player.inBoat && inv.hotbar[0].durability === 59, `${mode}: and catches from the boat`);
    cast(); frame(5); player.inBoat = false; player.x = x0 + 0.5; player.y = y + 0.99; frame();
    ok(!s.fishing, 'out of the boat ends it');
  }
  reset(); cast(); GC.enterMenu();
  ok(GC.session === null, 'leaving the world drops the line with the session');
  const t = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
  ok(!t.fishing, 'and a new session starts without one');
});

await section('Totals and a full bag', async () => {
  const inv = I.makeInventory();
  const rod = { id: 'fishing_rod', count: 1, durability: 1 };
  inv.hotbar[0] = rod; I.selectHotbar(inv, 0);
  inv.bag[0] = { id: 'fishing_rod', count: 1, durability: 60 };
  const r = F.landCatch(inv, { at: 0, rod }, { id: 'fish', count: 2 });
  ok(r.rest === 0 && r.worn === 'replaced' && count(inv, 'fish') === 2 && inv.hotbar[0].durability === 60, 'last use: the fish is kept and a spare rod comes over');
  for (let i = 0; i < inv.hotbar.length; i++) inv.hotbar[i] = inv.hotbar[i] || { id: BLOCK.DIRT, count: 99 };
  for (let i = 0; i < inv.bag.length; i++) inv.bag[i] = inv.bag[i] || { id: BLOCK.DIRT, count: 99 };
  const full = F.landCatch(inv, { at: 0, rod: inv.hotbar[0] }, { id: 'iron_ingot', count: 1 });
  ok(full.rest === 1 && count(inv, 'iron_ingot') === 0, 'a full bag reports what did not fit');

  const GC = await load('js/session/GameController.js');
  const s = GC.session;
  const { world, player, ents } = s;
  const y = 40;
  for (let x = 296; x < 314; x++) for (let j = y - 8; j <= y + 6; j++) W.setTile(world, x, j, j <= y ? BLOCK.AIR : BLOCK.STONE);
  for (let x = 302; x < 311; x++) for (let j = y + 1; j < y + 5; j++) W.setTile(world, x, j, BLOCK.WATER);
  player.x = 300.5; player.y = y + 0.99; player.vx = player.vy = 0;
  s.inv.hotbar.fill(null); s.inv.bag.fill(null); ents.drops.length = 0;
  s.inv.hotbar[0] = { id: 'fishing_rod', count: 1, durability: 60 };
  for (let i = 1; i < s.inv.hotbar.length; i++) s.inv.hotbar[i] = { id: BLOCK.DIRT, count: 99 };
  for (let i = 0; i < s.inv.bag.length; i++) s.inv.bag[i] = { id: BLOCK.DIRT, count: 99 };
  I.selectHotbar(s.inv, 0);
  const frame = () => { ents.hostiles.length = 0; GC.gameUpdate(1 / 30); };
  frame(); s.input.tapPlace = { tx: 305, ty: y + 1 }; frame();
  for (let i = 0; i < 220 && s.fishing && s.fishing.state !== 'bite'; i++) frame();
  const real = Math.random; Math.random = () => 0.5; s.input.usePressed = true; frame(); Math.random = real;
  const down = ents.drops.filter(d => d.id === 'fish');
  ok(down.length === 1 && down[0].count === 1 && /feet/.test(s.ui.toast), 'full bag in the game: the fish lies at his feet and he is told');
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);

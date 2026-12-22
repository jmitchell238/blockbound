/** Bench levels: upgrades only add. Old recipes, paying, moving benches, lamp posts, the trampoline, fireworks. */
import path from 'path';
import { execSync } from 'child_process';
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
const S = await load('js/core/worldSize.js');
const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, isBench, benchLevel } = B;
const R = await load('js/content/recipes.js');
const { RECIPES, BENCH_UPGRADES } = R;
const { TOOLS } = await load('js/content/tools.js');
const { itemName } = await load('js/content/items.js');
const { ACHIEVEMENTS } = await load('js/content/milestones.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { rarityOf } = await load('js/content/rarity.js');
const { VILLAGERS } = await load('js/content/villagers.js');
const U = await load('js/interact/unlocks.js');
const St = await load('js/interact/stations.js');
const Cr = await load('js/interact/crafting.js');
const { chooseTool } = await load('js/interact/autoTool.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { hasItemArt } = await load('js/render/items.js');
const { FURNITURE_IDS } = await load('js/render/furniture.js');
const I = await load('js/inventory/inventory.js');
const P = await load('js/player/index.js');
const Nav = await load('js/systems/nav.js');
const Fw = await load('js/render/fireworks.js');
const M = await load('js/interact/meta.js');

S.applyWorldSize(1024);
const FLOOR = 60;
/** Flat stone ground under open air. */
function land() {
  const world = W.makeWorld(7);
  world.meta = M.makeWorldMeta();
  world.surface.fill(FLOOR);
  for (let x = 60; x <= 140; x++) {
    for (let y = 1; y < FLOOR + 8; y++) {
      W.setTile(world, x, y, y >= FLOOR ? BLOCK.STONE : BLOCK.AIR, { silent: true });
      W.setWall(world, x, y, 0);
    }
  }
  return world;
}
const man = (x = 100) => { const p = P.makePlayer(x, FLOOR); p.godMode = false; return p; };
const idle = () => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 });
const total = (inv, boxes, id) => I.countItem(inv, id) + Cr.chestCount(boxes, id);
const near = (world, bench) => { W.setTile(world, 101, FLOOR - 1, bench); return { x: 100.5, y: FLOOR, h: 1.55 }; };

// ── recipes ────────────────────────────────────────────────────────────────
const OLD = await (async () => {
  const src = execSync('git show 540dac7:js/content/recipes.js', { cwd: root }).toString()
    .replace(/from '\.\/([a-z]+)\.js'/g, (_, n) => `from '${pathToFileURL(path.join(root, 'js/content', n + '.js')).href}'`);
  return (await import('data:text/javascript,' + encodeURIComponent(src))).RECIPES;
})();

await section('Nothing that existed is locked or dearer', () => {
  const now = new Map(RECIPES.map(r => [r.id, r]));
  ok(OLD.length > 80 && OLD.every(r => JSON.stringify(r) === JSON.stringify(now.get(r.id))), `all ${OLD.length} recipes of 1.9.116 are unchanged`);
  const world = land();
  const p = near(world, BLOCK.WORKBENCH);
  W.setTile(world, 99, FLOOR - 1, BLOCK.FURNACE);
  ok(OLD.every(r => St.stationAvailable(world, p.x, p.y, r.station)), 'all can be made at a level 1 bench (with a furnace)');
  const known = Object.fromEntries(OLD.flatMap(r => r.in.map(([id]) => [id, 1])));
  ok(OLD.filter(r => !r.hidden).every(r => U.recipeUnlocked(r, { [r.in[0][0]]: 1 })), 'and unlock by the same first thing');
  for (const b of B.BENCHES) {
    const q = near(world, b);
    ok(OLD.every(r => St.stationAvailable(world, q.x, q.y, r.station)), `level ${benchLevel(b)} does everything lower ones do`);
  }
});

await section('The new things', () => {
  const fresh = RECIPES.filter(r => !OLD.some(o => o.id === r.id));
  ok(fresh.length === 10 && fresh.every(r => r.station === 'bench2' || r.station === 'bench3'), 'ten, each at level 2 or 3');
  const world = land();
  const p1 = near(world, BLOCK.WORKBENCH);
  ok(fresh.every(r => !St.stationAvailable(world, p1.x, p1.y, r.station)), 'locked at level 1');
  ok(St.stationHint('bench2') === 'Needs a Level 2 Workbench close by', 'and says which bench');
  near(world, BLOCK.BENCH2);
  ok(fresh.every(r => St.stationAvailable(world, p1.x, p1.y, r.station) === (r.station === 'bench2')), 'level 2 opens its own');
  near(world, BLOCK.BENCH3);
  ok(fresh.every(r => St.stationAvailable(world, p1.x, p1.y, r.station)), 'level 3 opens all');
  ok(fresh.every(r => !U.recipeUnlocked(r, { [r.in[0][0]]: 1 }) && U.recipeUnlocked(r, Object.fromEntries(r.in.map(([id]) => [id, 1])))), 'shown once every ingredient is known');
  // Everything can be got from the world.
  const have = new Set([BLOCK.WOOD, BLOCK.STONE, BLOCK.CLAY, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.SAND, BLOCK.SNOW, BLOCK.LEAVES, 'apple', 'wool', 'egg', 'wheat']);
  for (let pass = 0; pass < 8; pass++) for (const r of RECIPES) if (r.in.every(([id]) => have.has(id))) have.add(r.out[0]);
  ok(fresh.every(r => have.has(r.out[0])) && BENCH_UPGRADES.every(u => u.in.every(([id]) => have.has(id))), 'all reachable');
  for (const r of fresh) {
    const id = r.out[0];
    ok(itemName(id) !== 'Item' && itemName(id) !== id && itemInfo({ id, count: 1 }).length > 5 && itemInfo({ id, count: 1 }).length < 40
      && creativeCatalog().includes(id) && (hasItemArt(id) || FURNITURE_IDS.includes(id)) && rarityOf(id) && creativeGroup(id) && St.recipeTabId(r), itemName(id) + ': name, line, picture, groups');
  }
  ok(!creativeCatalog().includes(BLOCK.LAMP_TOP) && ['bench_three', 'first_firework'].every(id => ACHIEVEMENTS.some(a => a.id === id)), 'no lamp top to carry; two achievements');
  ok(['gold_axe', 'gold_shovel', 'gold_sword'].every(id => {
    const iron = TOOLS[id.replace('gold', 'iron')];
    return TOOLS[id].power > iron.power && TOOLS[id].durability < iron.durability;
  }), 'gold tools: quicker than iron, wear sooner');
  const inv = I.makeInventory();
  inv.hotbar[1] = { id: 'gold_axe', count: 1, durability: 100 };
  ok(chooseTool(inv, BLOCK.BENCH2).slot.id === 'gold_axe', 'Auto tool takes an axe to a bench');
  const mine = new Set(fresh.map(r => r.out[0]).concat(B.BENCHES.slice(1)));
  ok(VILLAGERS.every(v => v.trades.every(t => !mine.has(t.give[0]) && !mine.has(t.get[0]))), 'no villager buys or sells them: no profit loop');
  ok(RECIPES.every(r => !r.in.some(([id]) => mine.has(id))), 'none goes back into another recipe');
});

await section('Upgrading', () => {
  const world = land();
  const p = near(world, BLOCK.WORKBENCH);
  const inv = I.makeInventory();
  I.addItem(inv, BLOCK.STONE, 8);
  const chest = [{ id: BLOCK.STONE, count: 6 }, { id: 'copper_ingot', count: 3 }, null];
  let up = Cr.benchUpgrade(world, p);
  ok(up && up.out[0] === BLOCK.BENCH2 && up.x === 101, 'offers level 2 for the bench in reach');
  const before = JSON.stringify([inv, chest]);
  ok(!Cr.upgradeBench(inv, [chest], world, up) && JSON.stringify([inv, chest]) === before && W.getTile(world, 101, FLOOR - 1) === BLOCK.WORKBENCH, 'one ingot short: nothing is taken');
  I.addItem(inv, 'copper_ingot', 1);
  ok(Cr.upgradeBench(inv, [chest], world, up) && W.getTile(world, 101, FLOOR - 1) === BLOCK.BENCH2, 'paid: the bench changes in place');
  ok(total(inv, [chest], BLOCK.STONE) === 2 && total(inv, [chest], 'copper_ingot') === 0, 'exactly 12 stone and 4 copper ingots, pockets and chests');
  ok(!Cr.upgradeBench(inv, [chest], world, up), 'the same upgrade cannot be paid twice');
  up = Cr.benchUpgrade(world, p, { x: 101, y: FLOOR - 1 });
  I.addItem(inv, 'iron_ingot', 6); I.addItem(inv, 'gold_ingot', 5);
  ok(up.out[0] === BLOCK.BENCH3 && Cr.upgradeBench(inv, [], world, up) && I.countItem(inv, 'gold_ingot') === 1 && I.countItem(inv, 'iron_ingot') === 0, 'level 3');
  ok(Cr.benchUpgrade(world, p) === null, 'nothing past level 3');
  ok(Cr.benchUpgrade(land(), p) === null, 'no bench, no button');
  ok(B.BENCHES.every(id => isBench(id) && BLOCK_META[id].drops === id && BLOCK_META[id].walkThrough && BLOCK_META[id].interact === 'craft'), 'each level drops itself, is walked past and opens Craft');
});

await section('The level survives moving and saving', () => {
  const world = land();
  near(world, BLOCK.BENCH3);
  const inv = I.makeInventory();
  I.addItem(inv, BLOCK.BENCH3, 1); I.addItem(inv, BLOCK.BENCH2, 1); I.addItem(inv, BLOCK.WORKBENCH, 1);
  ok(inv.hotbar.filter(Boolean).length === 3, 'levels do not stack together');
  const back = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(inv))));
  ok([BLOCK.BENCH3, BLOCK.BENCH2, BLOCK.WORKBENCH].every(id => I.countItem(back, id) === 1), 'saved in pockets (and chest slots are the same shape)');
  const data = JSON.parse(JSON.stringify(W.serializeWorld(world)));
  const loaded = W.deserializeWorld(data);
  ok(W.getTile(loaded, 101, FLOOR - 1) === BLOCK.BENCH3, 'saved in the world');
});

await section('Lamp post', () => {
  const world = land();
  const p = man();
  ok(P.tryPlace(p, world, 102, FLOOR - 1, BLOCK.LAMP_POST) && W.getTile(world, 102, FLOOR - 2) === BLOCK.LAMP_TOP, 'two tiles tall');
  ok(!W.isSolid(world, 102, FLOOR - 1) && BLOCK_META[BLOCK.LAMP_TOP].light >= 13, 'walked past, and lit');
  p.placeCooldown = 0;
  ok(!P.tryPlace(p, world, 98, FLOOR - 4, BLOCK.LAMP_POST), 'not in mid-air');
  W.setTile(world, 98, FLOOR - 2, BLOCK.STONE);
  ok(!P.tryPlace(p, world, 98, FLOOR - 1, BLOCK.LAMP_POST) && W.getTile(world, 98, FLOOR - 1) === BLOCK.AIR, 'needs headroom');
});

await section('Trampoline', () => {
  const step = (p, world, input, s = 1) => {
    let top = p.y, bounces = 0, hurt = 0;
    for (let t = 0; t < s; t += 1 / 60) {
      const r = P.updatePlayer(p, world, input, 1 / 60, 1);
      top = Math.min(top, p.y); if (r.bounce) bounces++; hurt += r.hurt;
    }
    return { top, bounces, hurt };
  };
  const world = land();
  W.setTile(world, 100, FLOOR - 1, BLOCK.TRAMPOLINE);
  const drop = (from) => { const p = man(); p.x = 100.5; p.y = FLOOR - from; return p; };
  let p = drop(2);
  let r = step(p, world, idle(), 3);
  ok(r.bounces >= 2 && r.hurt === 0, 'bounces again and again, no damage');
  ok(Math.abs((FLOOR - 1 - r.top) - 5) < 0.6, `about 5 tiles up (${(FLOOR - 1 - r.top).toFixed(2)})`);
  p = drop(30);
  r = step(p, world, idle(), 3);
  ok(r.bounces >= 1 && r.hurt === 0 && p.hp === p.maxHp, 'a long fall onto it does not hurt');
  p = drop(2); step(p, world, idle(), 0.6);
  r = step(p, world, { ...idle(), down: true }, 3);
  ok(Math.abs(p.y - FLOOR) < 0.1 && p.onGround && r.hurt === 0, 'holding down stops it');
  p = drop(2); step(p, world, idle(), 0.6);
  r = step(p, world, { ...idle(), right: true }, 0.5);
  step(p, world, idle(), 2);
  ok(p.x > 101.3 && Math.abs(p.y - FLOOR) < 0.05 && p.hp === p.maxHp, 'steer off: he lands on the ground unhurt');
  p = man(97.5);
  r = step(p, world, { ...idle(), right: true }, 1.5);
  ok(p.x > 103 && r.bounces === 0 && Math.abs(r.top - FLOOR) < 0.05, 'walking past neither climbs nor bounces');
  ok(!P.autoJumpStep(world, { x: 99.6, y: FLOOR }, 1), 'never a step to hop up');
  p = drop(2); p.ride = { kind: 'donkey' };
  ok(step(p, world, idle(), 2).bounces === 0, 'the donkey is not thrown');
  p = drop(2); p.inBoat = true;
  ok(step(p, world, idle(), 0.5).bounces === 0, 'nor a boat');
  p = drop(2); p.worn = [null, null, null, { id: 'cloud_boots' }];
  step(p, world, idle(), 0.8);
  const y0 = p.y; P.updatePlayer(p, world, { ...idle(), jump: true, jumpByHand: true }, 1 / 60, 1);
  r = step(p, world, idle(), 0.5);
  ok(r.top < y0 - 0.5, 'Cloud Boots still jump in the air after a bounce');
  // tap to walk past it and to it
  for (const goal of [106, 100]) {
    p = man(95.5);
    const input = { ...idle(), bindings: {} };
    Nav.setMoveTarget(input, goal, FLOOR - 1);
    for (let t = 0; t < 8; t += 1 / 60) {
      const i = { ...input, left: false, right: false, up: false, down: false, jump: false };
      i.kidsQueue = input.kidsQueue;
      Nav.applyKidsNav(p, world, i, 1 / 60);
      Object.assign(input, { _navStuckT: i._navStuckT, _navLastX: i._navLastX, _navLastY: i._navLastY, _navFor: i._navFor, _navBest: i._navBest, _navIdleT: i._navIdleT, kidsQueue: i.kidsQueue });
      P.updatePlayer(p, world, i, 1 / 60, 1);
    }
    ok(!input.kidsQueue.length && Math.abs(p.x - goal - 0.5) < 1.2, `tap to walk to ${goal} finishes (x ${p.x.toFixed(1)})`);
  }
  // long random run in a cramped room
  let seed = 5;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const room = land();
  for (let x = 90; x <= 110; x++) {
    if (x === 90 || x === 110) for (let y = FLOOR - 14; y < FLOOR; y++) W.setTile(room, x, y, BLOCK.STONE);
    else if (rand() < 0.45) W.setTile(room, x, FLOOR - 1, BLOCK.TRAMPOLINE);
    if (rand() < 0.35) W.setTile(room, x, FLOOR - 4 - Math.floor(rand() * 5), rand() < 0.5 ? BLOCK.STONE : BLOCK.PLATFORM);
  }
  p = man(100.5); p.godMode = true;
  let input = idle(), inside = 0, stuck = 0, still = 0, lx = p.x, ly = p.y;
  for (let f = 0; f < 30000; f++) {
    if (f % 30 === 0) input = { ...idle(), left: rand() < 0.35, right: rand() < 0.35, down: rand() < 0.15, jump: rand() < 0.3 };
    P.updatePlayer(p, room, input, rand() < 0.05 ? 0.05 : 1 / 60, 1);
    const box = P.playerAABB(p);
    for (let ty = Math.floor(box.top + 0.05); ty <= Math.floor(box.bottom - 0.05); ty++) {
      for (let tx = Math.floor(box.left + 0.05); tx <= Math.floor(box.right - 0.05); tx++) if (W.getTile(room, tx, ty) === BLOCK.STONE) inside++;
    }
    still = Math.hypot(p.x - lx, p.y - ly) < 0.001 && (input.left || input.right) && input.jump ? still + 1 : 0;
    stuck = Math.max(stuck, still); lx = p.x; ly = p.y;
  }
  ok(inside === 0, '30000 frames of bouncing: never inside a block');
  ok(stuck < 60, `never stuck (longest ${stuck} frames)`);
});

await section('Fireworks', () => {
  const world = land();
  const p = { x: 100.5, y: FLOOR, h: 1.55 };
  ok(Fw.outdoors(world, p), 'open sky is outdoors');
  W.setTile(world, 100, FLOOR - 6, BLOCK.STONE);
  ok(!Fw.outdoors(world, p), 'under a roof is not');
  const list = [];
  for (let i = 0; i < 6; i++) Fw.launchFirework(list, 100, FLOOR);
  ok(list.length === Fw.MAX_FIREWORKS, 'at most three at once');
  const tiles = () => world.tiles && world.tiles.join();
  const before = tiles();
  let burst = 0;
  for (let t = 0; t < 4; t += 1 / 60) burst += Fw.updateFireworks(list, 1 / 60);
  ok(burst === 3 && !list.length && tiles() === before, 'each bursts once, then is gone; blocks untouched');
});

console.log(failed ? `\n${failed} failed` : '\nAll bench tests passed');
process.exit(failed ? 1 : 0);

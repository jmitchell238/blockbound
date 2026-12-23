/** Villagers: the house check, moving in and out, trades, walking and saving. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK } = await load('js/content/blocks.js');
const M = await load('js/interact/meta.js');
const H = await load('js/world/house.js');
const V = await load('js/interact/villagers.js');
const { VILLAGERS, BUILDER_BLOCKS, everyTrade } = await load('js/content/villagers.js');
const { EAST_TRADES } = await load('js/content/eastFolk.js');
const { RECIPES } = await load('js/content/recipes.js');
const I = await load('js/inventory/inventory.js');
const { itemName } = await load('js/content/items.js');

S.applyWorldSize(1024);
const FLOOR = 60;

function flat() {
  const world = W.makeWorld(7);
  world.meta = M.makeWorldMeta();
  world.surface.fill(FLOOR);
  for (let x = 0; x < 1024; x++) {
    for (let y = 1; y < FLOOR + 6; y++) {
      W.setTile(world, x, y, y >= FLOOR ? BLOCK.STONE : BLOCK.AIR, { silent: true });
      W.setWall(world, x, y, 0);
    }
  }
  return world;
}

const set = (world, x, y, id) => W.setTile(world, x, y, id, { silent: true });

/** A planks room with its inside from x0, `w` by `h`, on the floor at `floor`. */
function build(world, x0, { w = 8, h = 4, floor = FLOOR, sign = true } = {}) {
  for (let x = x0 - 1; x <= x0 + w; x++) {
    for (let y = floor - h - 1; y <= floor; y++) {
      const edge = x === x0 - 1 || x === x0 + w || y === floor || y === floor - h - 1;
      set(world, x, y, edge ? BLOCK.PLANKS : BLOCK.AIR);
      if (!edge) W.setWall(world, x, y, 1);
    }
  }
  set(world, x0 - 1, floor - 1, BLOCK.DOOR);
  set(world, x0 - 1, floor - 2, BLOCK.DOOR_TOP);
  set(world, x0 + 1, floor - 1, BLOCK.TABLE);
  set(world, x0 + 2, floor - 1, BLOCK.CHAIR);
  set(world, x0 + Math.min(3, w - 1), floor - 2, BLOCK.TORCH);
  const at = { x: W.wrapX(x0 + w - 1), y: floor - h };
  if (sign) { set(world, at.x, at.y, BLOCK.HOUSE_SIGN); V.noteSign(world.meta, at.x, at.y); }
  return at;
}

const bad = (r) => r.checks.filter(c => c.ok === false).map(c => c.id).join();

console.log('The house check');
{
  let w = flat();
  let s = build(w, 100);
  let r = H.checkHouse(w, s.x, s.y);
  ok(r.ok && r.size === 32 && r.stand.length > 0, 'a plain room is a house (' + r.size + ' tiles)');
  set(w, 104, FLOOR - 5, BLOCK.AIR);
  r = H.checkHouse(w, s.x, s.y);
  ok(!r.ok && !r.closed, 'a hole in the roof');
  w = flat(); s = build(w, 100);
  for (let x = 100; x < 108; x++) set(w, x, FLOOR - 5, BLOCK.AIR);
  ok(!H.checkHouse(w, s.x, s.y).closed, 'no roof');
  w = flat(); s = build(w, 100);
  for (let x = 100; x < 108; x++) for (let y = FLOOR - 4; y < FLOOR; y++) W.setWall(w, x, y, 0);
  ok(bad(H.checkHouse(w, s.x, s.y)) === 'walls', 'no back wall');
  w = flat(); s = build(w, 100);
  W.setWall(w, 100, FLOOR - 4, 0); W.setWall(w, 101, FLOOR - 4, 0);
  ok(H.checkHouse(w, s.x, s.y).ok, 'two bare tiles are forgiven');
  w = flat(); s = build(w, 100);
  for (const [id, x, y] of [['table', 101, 1], ['chair', 102, 1], ['light', 103, 2]]) {
    const was = W.getTile(w, x, FLOOR - y);
    set(w, x, FLOOR - y, BLOCK.AIR);
    ok(bad(H.checkHouse(w, s.x, s.y)) === id, 'needs a ' + id);
    set(w, x, FLOOR - y, was);
  }
  set(w, 99, FLOOR - 1, BLOCK.PLANKS); set(w, 99, FLOOR - 2, BLOCK.PLANKS);
  ok(bad(H.checkHouse(w, s.x, s.y)) === 'door', 'needs a door');
  set(w, 99, FLOOR - 1, BLOCK.DOOR); set(w, 99, FLOOR - 2, BLOCK.DOOR_TOP);
  w.meta.openDoors['99,' + (FLOOR - 1)] = true;
  ok(H.checkHouse(w, s.x, s.y).ok, 'an open door counts as closed');
  for (let x = 100; x < 108; x++) set(w, x, FLOOR - 5, BLOCK.PLATFORM);
  ok(H.checkHouse(w, s.x, s.y).ok, 'platforms make a roof');

  w = flat(); s = build(w, 100, { w: 4, h: 3 });
  ok(H.checkHouse(w, s.x, s.y).size === 12 && H.checkHouse(w, s.x, s.y).ok, 'a tiny 4 by 3 house counts');
  w = flat(); s = build(w, 100, { w: 3, h: 3, sign: false });
  ok(bad(H.checkHouse(w, 102, FLOOR - 2)).includes('size'), '9 tiles is too small');

  w = flat(); s = build(w, 100, { w: 12 });
  for (let y = 1; y <= 4; y++) set(w, 105, FLOOR - y, BLOCK.PLANKS);
  set(w, 105, FLOOR - 1, BLOCK.DOOR); set(w, 105, FLOOR - 2, BLOCK.DOOR_TOP);
  const left = H.checkHouse(w, 101, FLOOR - 3);
  const right = H.checkHouse(w, s.x, s.y);
  ok(left.closed && right.closed && left.size === 20 && right.size === 24 && left.ok && bad(right).includes('table'),
    'two rooms with a door between are two rooms');

  w = flat(); s = build(w, 1020);
  r = H.checkHouse(w, s.x, s.y);
  ok(s.x === 3 && r.ok && r.size === 32, 'a house across the world seam');

  w = flat();
  for (let x = 200; x < 320; x++) for (let y = FLOOR + 1; y < FLOOR + 6; y++) set(w, x, y, BLOCK.AIR);
  r = H.checkHouse(w, 250, FLOOR + 3);
  ok(r.huge && !r.ok && r.checks[0].label.startsWith('Close every hole'), 'a huge cave gets a plain answer');
  ok(H.checkHouse(w, 250, 20).huge && H.checkHouse(w, 250, 2).huge, 'open sky too');
  // A busy computer can stall any one try, so the best of five is the true cost.
  let ms = Infinity;
  for (let k = 0; k < 5; k++) {
    const t = performance.now();
    for (const y of [FLOOR + 3, 20, 2]) H.checkHouse(w, 250, y);
    ms = Math.min(ms, performance.now() - t);
  }
  ok(ms < 40, 'and quickly (' + ms.toFixed(1) + ' ms for three)');
}

const ready = (world) => {
  world.meta.milestones.first_crop = true;
  world.meta.known = { [BLOCK.IRON]: 1 };
  V.noteCooked(world.meta, RECIPES.find(r => r.id === 'soup'));
  for (let i = 0; i < 130; i++) V.notePlaced(world.meta, BLOCK.DIRT, 0, 0);
};

console.log('Moving in and out');
{
  const w = flat();
  const a = build(w, 100);
  ok(V.moveIn(w) === null && V.residents(w.meta).length === 0, 'nobody is ready in a new world');
  for (let i = 0; i < BUILDER_BLOCKS - 1; i++) V.notePlaced(w.meta, BLOCK.DIRT, 0, 0);
  ok(V.moveIn(w) === null, '99 blocks are not enough');
  V.notePlaced(w.meta, BLOCK.DIRT, 0, 0);
  ok(V.moveIn(w).kind === 'builder', 'the Builder comes after ' + BUILDER_BLOCKS);
  w.meta.villagers.list.length = 0;
  ready(w);
  ok(w.meta.villagers.placed === 100, 'the count stops at 100');
  ok(V.moveIn(w).kind === 'farmer', 'the Farmer first');
  ok(V.moveIn(w) === null, 'one villager to a house');
  const extra = { x: a.x - 1, y: a.y };
  set(w, extra.x, extra.y, BLOCK.HOUSE_SIGN); V.noteSign(w.meta, extra.x, extra.y);
  ok(V.moveIn(w) === null, 'a second sign in the same room gives no second home');
  for (let i = 0; i < 5; i++) build(w, 140 + i * 20);
  const came = [V.moveIn(w), V.moveIn(w), V.moveIn(w)].map(v => v && v.kind).join();
  ok(came === 'miner,baker,builder', 'then the others, one a morning (' + came + ')');
  ok(V.moveIn(w) === null && V.residents(w.meta).length === 4, 'only one of each');

  const farmer = V.residents(w.meta)[0];
  set(w, 102, FLOOR - 1, BLOCK.AIR);
  w.meta.clock = 1000;
  const first = V.checkResident(w, farmer);
  ok(first && /needs a chair/.test(first.text), 'they say what is missing: ' + (first && first.text));
  w.meta.clock = 1200;
  ok(V.checkResident(w, farmer) === null && V.residents(w.meta).length === 4, 'and only once, and wait');
  set(w, 102, FLOOR - 1, BLOCK.CHAIR);
  V.checkResident(w, farmer);
  ok(farmer.bad == null, 'mended in time');
  set(w, a.x, a.y, BLOCK.AIR);
  V.forgetSign(w.meta, a.x, a.y);
  ok(/House Sign/.test(V.checkResident(w, farmer).text), 'a dug up sign is noticed');
  w.meta.clock += V.PATIENCE;
  const gone = V.checkResident(w, farmer);
  ok(gone.left && V.residents(w.meta).length === 3, 'after a day they move away: ' + gone.text);
}

console.log('Trading');
{
  const inv = I.makeInventory();
  const trade = { give: ['wheat', 3], get: ['seed_carrot', 2] };
  I.addItem(inv, 'wheat', 2);
  ok(V.doTrade(inv, trade, itemName) === 'Need 1 more Wheat' && I.countItem(inv, 'wheat') === 2, 'too few: says so, takes nothing');
  I.addItem(inv, 'wheat', 5);
  ok(V.doTrade(inv, trade, itemName) === '' && I.countItem(inv, 'wheat') === 4 && I.countItem(inv, 'seed_carrot') === 2, 'exact totals');
  inv.hotbar[0].fav = true;
  ok(V.doTrade(inv, trade, itemName) === 'Need 3 more Wheat' && I.countItem(inv, 'wheat') === 4, 'starred things stay');
  const full = I.makeInventory();
  full.hotbar.forEach((_, i) => { full.hotbar[i] = { id: BLOCK.DIRT, count: 99 }; });
  full.bag.forEach((_, i) => { full.bag[i] = { id: BLOCK.DIRT, count: 99 }; });
  full.bag[0] = { id: 'wheat', count: 9 };
  const before = JSON.stringify(full);
  ok(V.doTrade(full, trade, itemName) === 'Your bag is full!' && JSON.stringify(full) === before, 'a full bag is refused, nothing lost');
  full.bag[0] = { id: 'wheat', count: 3 };
  ok(V.doTrade(full, trade, itemName) === '' && I.countItem(full, 'seed_carrot') === 2, 'the emptied slot is used');
  ok(VILLAGERS.every(v => v.trades.length >= 2 && v.trades.length <= 4
    && everyTrade(v.trades).every(t => [t.give, t.get].every(([id, n]) => n > 0 && itemName(id) !== String(id) && itemName(id) !== 'Item'))), 'real things, two to four each');
}

/*
 * Nothing from nothing: give every item a worth of 1, then keep lowering each to
 * the cheapest way of getting it (craft, smelt or trade). Without a loop that
 * makes things for free this settles; with one it goes on falling.
 */
console.log('No profit loop');
function settles(ways) {
  const worth = new Map();
  const of = (id) => (worth.has(id) ? worth.get(id) : 1);
  for (let pass = 0; pass < 300; pass++) {
    let changed = false;
    for (const { give, get } of ways) {
      const cost = give.reduce((s, [id, n]) => s + of(id) * n, 0) / get[1];
      if (cost < of(get[0]) * (1 - 1e-9)) { worth.set(get[0], cost); changed = true; }
    }
    if (!changed) return true;
  }
  return false;
}
{
  const crafts = RECIPES.filter(r => r.in.length).map(r => ({ give: r.in, get: r.out }));
  const trades = VILLAGERS.map(v => v.trades).concat(Object.values(EAST_TRADES)).flatMap(everyTrade)
    .map(t => ({ give: [t.give], get: t.get }));
  const saplings = new Set(trades.map(t => t.get[0]).filter(id => String(id).startsWith('sapling_')));
  ok(saplings.size === 6, 'all six traded saplings are counted');
  ok(settles(crafts.concat(trades)), 'no chain of trades and crafting makes something from nothing');
  ok(!settles(crafts.concat(trades, [{ give: [[BLOCK.TORCH, 1]], get: [BLOCK.PLANKS, 8] }])), 'and the check would catch one');
}

console.log('Saving');
{
  const w = flat();
  ok(!('villagers' in JSON.parse(JSON.stringify(W.serializeWorld(w))).meta), 'nothing to save, no field');
  build(w, 100); ready(w); V.moveIn(w);
  w.meta.villagers.list[0].bad = 40; w.meta.villagers.list[0].need = 'a chair';
  const one = JSON.stringify(W.serializeWorld(w));
  const back = W.deserializeWorld(JSON.parse(one));
  ok(JSON.stringify(W.serializeWorld(back)) === one && V.residents(back.meta)[0].need === 'a chair', 'round trip');
  S.applyWorldSize(1024);
  const old = JSON.parse(one);
  delete old.meta.villagers;
  const text = JSON.stringify(old);
  ok(JSON.stringify(W.serializeWorld(W.deserializeWorld(JSON.parse(text)))) === text, 'an old save is written back unchanged');
}

console.log('Days of walking about');
{
  let worst = 0;
  for (const seed of [3, 11, 27, 99]) {
    let rs = seed;
    const rand = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
    const w = W.generateWorld(seed);
    S.applyWorldSize(w.w || 1024);
    w.meta = w.meta || M.makeWorldMeta();
    const x0 = 200 + seed * 3;
    const floor = w.surface[x0 + 4];
    const s = build(w, x0, { floor });
    ready(w);
    V.moveIn(w);
    const walkers = V.syncWalkers(w, []);
    const v = walkers[0];
    const inside = H.checkHouse(w, s.x, s.y).cells;
    const dt = 1 / 30;
    let unsafe = 0, farthest = 0, nights = 0, nightsIn = 0, moved = new Set(), t = 0.3;
    const player = { x: x0 + 20, y: floor };
    for (let i = 0; i < 4 * 480 * 30; i++) {
      t = (t + dt / 480) % 1;
      // Out on the grass, holes open and water and lava turn up now and then.
      if (i % 4000 === 0) {
        const hx = x0 - 4 - Math.floor(rand() * 5);
        const hy = w.surface[W.wrapX(hx)];
        set(w, hx, hy, rand() < 0.5 ? BLOCK.LAVA : BLOCK.WATER);
      }
      V.stepWalker(w, v, dt, { night: V.isNight(t), player, seen: true, rand });
      const id = W.getTile(w, Math.floor(v.x), Math.round(v.y) - 1);
      if (id === BLOCK.WATER || id === BLOCK.LAVA || W.getTile(w, Math.floor(v.x), Math.round(v.y)) === BLOCK.MAGMA) unsafe++;
      farthest = Math.max(farthest, Math.abs(W.wrapDeltaX(s.x, v.x)));
      moved.add(Math.floor(v.x));
      // Well into the night, they must be indoors.
      if (i % 300 === 0 && (t > 0.8 || t < 0.2)) {
        nights++;
        if (inside.has(Math.floor(v.x) + ',' + (Math.round(v.y) - 1))) nightsIn++;
      }
    }
    worst = Math.max(worst, farthest);
    ok(unsafe === 0 && farthest <= V.ROAM + 1 && moved.size > 3 && nightsIn === nights,
      'seed ' + seed + ': four days, never in water or lava, ' + moved.size + ' columns, indoors ' + nightsIn + '/' + nights);
  }

  S.applyWorldSize(1024);
  const w = flat();
  build(w, 100); ready(w); V.moveIn(w);
  const v = V.syncWalkers(w, [])[0];
  const player = { x: 130, y: FLOOR };
  // Walled in outside, at night: home is put right only when nobody is looking.
  v.x = 115.5; v.y = FLOOR;
  set(w, 113, FLOOR - 1, BLOCK.STONE); set(w, 113, FLOOR - 2, BLOCK.STONE); set(w, 113, FLOOR - 3, BLOCK.STONE);
  v.wait = 0;
  V.stepWalker(w, v, 0.1, { night: true, player, seen: true, rand: () => 0.9 });
  ok(v.x > 113, 'shut out and watched: they stay put');
  v.path = []; v.wait = 0;
  V.stepWalker(w, v, 0.1, { night: true, player, seen: false, rand: () => 0.9 });
  ok(v.x > 100 && v.x < 108 && v.y === FLOOR, 'unwatched: back home');
  v.x = 120.5;
  V.stepWalker(w, v, 0.1, { night: true, player: { x: 500, y: FLOOR }, seen: false });
  ok(v.x > 100 && v.x < 108, 'far away at night they are simply at home');
  v.x = 104.5; v.y = FLOOR - 20;
  V.stepWalker(w, v, 0.1, { night: false, player, seen: false });
  ok(v.y === FLOOR, 'left in mid air, unwatched: home');
  V.residents(w.meta).length = 0;
  ok(V.syncWalkers(w, [v]).length === 0, 'no resident, no walker');
}

console.log('Cost');
{
  const w = flat();
  for (let i = 0; i < 4; i++) build(w, 100 + i * 14);
  ready(w);
  for (let i = 0; i < 4; i++) V.moveIn(w);
  const walkers = V.syncWalkers(w, []);
  const player = { x: 90, y: FLOOR - 8 };
  let t0 = performance.now();
  for (let i = 0; i < 3600; i++) for (const v of walkers) V.stepWalker(w, v, 1 / 60, { night: false, player, seen: true });
  const near = (performance.now() - t0) / 3600;
  ok(walkers.length === 4 && near < 0.5, 'four strolling: ' + near.toFixed(3) + ' ms a frame');
  t0 = performance.now();
  for (let i = 0; i < 100; i++) H.checkHouse(w, 107, FLOOR - 2);
  ok((performance.now() - t0) / 100 < 3, 'a house check: ' + ((performance.now() - t0) / 100).toFixed(3) + ' ms');
  const far = { x: 600, y: FLOOR };
  const at = walkers.map(v => v.x).join();
  for (let i = 0; i < 600; i++) for (const v of walkers) V.stepWalker(w, v, 1 / 60, { night: false, player: far, seen: false });
  ok(walkers.map(v => v.x).join() === at, 'far away, nobody is moved');
}

const SIX = ['pine', 'birch', 'maple', 'spruce', 'palm', 'cherry'].map(w => 'sapling_' + w);
const saplingsOn = (wear, day) => ['farmer', 'builder']
  .map(kind => V.tradesOf({ kind, wear }, day).find(t => t.next));

console.log('Saplings take turns');
for (const [village, wear] of [['a village', undefined], ['a bamboo village', 0]]) {
  const three = [0, 1, 2].flatMap(d => saplingsOn(wear, d).map(t => t.get[0]));
  ok(SIX.every(id => three.includes(id)), village + ' offers all six within three days');
  ok([0, 1, 2, 3, 4, 5, 6].every(d => saplingsOn(wear, d).every((t, i) => t.get[0] === saplingsOn(wear, d + 3)[i].get[0]
    && t.next[0] === saplingsOn(wear, d + 1)[i].get[0] && t.get[1] === 1)), village + ': the order repeats, and tomorrow is true');
}
ok(saplingsOn(undefined, 0).map(t => t.give.join()).join(' ') === 'apple,3 ' + BLOCK.LEAVES + ',6', 'prices are as they were');

console.log('Counting the days');
{
  const A = await load('tests/lib/arena.mjs');
  const { drawFolkPanel } = await load('js/render/folkMenu.js');
  const C = await load('js/core/constants.js');
  let s = await A.world('normal', 'Days');
  const day = () => s.world.meta.day || 0;
  let spot = A.arena(s);
  s.timeOfDay = 0.2; A.run(s, 0.1);
  ok(day() === 0, 'none before the first morning');
  s.timeOfDay = 0.249; A.run(s, 2);
  ok(day() === 1, 'waiting past daybreak counts one');
  A.run(s, 30);
  ok(day() === 1, 'and only one');

  const sleep = (at, bed) => {
    s.timeOfDay = at; A.run(s, 0.1);
    W.setTile(s.world, spot.x, spot.floor - 1, bed);
    GC.handleUse(s);
    A.run(s, 0.2);
    W.setTile(s.world, spot.x, spot.floor - 1, BLOCK.AIR);
  };
  const GC = A.GC;
  let was = day();
  sleep(0.9, BLOCK.BED);
  ok(day() === was + 1 && s.timeOfDay < 0.3, 'sleeping before midnight counts one');
  sleep(0.1, BLOCK.BED);
  ok(day() === was + 2, 'so does sleeping after midnight');
  sleep(0.72, BLOCK.GOLD_BED);
  ok(day() === was + 3, 'and early, in a Gold Bed');
  was = day();
  s.timeOfDay = 0.5; A.run(s, 0.1);
  s.timeOfDay = 0.0; A.run(s, 0.1);
  s.timeOfDay = 0.5; A.run(s, 0.1);
  ok(day() === was + 1, 'jumping the debug clock about counts each daybreak it passes once');

  const offer = () => V.tradesOf({ kind: 'farmer' }, day())[3].get[0];
  const [n, shown] = [day(), offer()];
  A.Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  s = await GC.enterPlay(true, { input: A.input });
  A.run(s, 0.2);
  ok(day() === n && offer() === shown, 'the same day and the same offer after loading (day ' + n + ')');
  const old = JSON.parse(JSON.stringify(W.serializeWorld(s.world)));
  delete old.meta.day;
  ok(M.deserializeMeta(old.meta).day === 0 && M.deserializeMeta({ day: 'x' }).day === 0, 'a save without a day count starts at 0');
  S.applyWorldSize(s.world.w || 1024);

  console.log('The chat window');
  spot = A.arena(s);
  s.world.meta.day = 4;
  s.world.meta.villagers = { list: [{ kind: 'farmer', sx: spot.x + 1, sy: spot.floor - 3 }] };
  A.run(s, 0.3);
  const walker = s.folk.find(v => v.kind === 'farmer');
  Object.assign(walker, { x: s.player.x + 0.5, y: s.player.y });
  GC.handleUse(s);
  ok(s.ui.folkOpen && s.ui.folkOpen.day === 4, 'the chat opens on day 4');

  /* A canvas that only notes where words go. */
  let said = [], font = '';
  const width = (t) => String(t).length * parseFloat(/([\d.]+)px/.exec(font)[1]) * 0.56;
  const ctx = new Proxy({
    measureText: (t) => ({ width: width(t) }),
    fillText: (t, x, y) => said.push({ t, x, y, w: width(t), px: parseFloat(/([\d.]+)px/.exec(font)[1]) }),
  }, {
    get: (o, k) => (k === 'font' ? font : k in o ? o[k] : () => ({ addColorStop() {} })),
    set: (o, k, v) => { if (k === 'font') font = v; else o[k] = v; return true; },
  });
  const draw = () => { said = []; drawFolkPanel(ctx, s.world, s.ui, s.inv); return said; };
  const E = await load('js/content/eastFolk.js');
  const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const rectOf = (q) => ({ x: q.x, y: q.y - q.px * 0.8, w: q.w, h: q.px });
  const keep = s.ui.folkOpen;
  for (const [vw, vh] of [[640, 400], [390, 600], [1100, 400]]) {
    C.applyViewport(vw, vh);
    for (const wear of [undefined, 0]) {
      for (const kind of ['farmer', 'builder']) {
        for (let d = 0; d < 3; d++) {
          s.ui.folkOpen = { type: 'talk', kind, resident: { kind, wear, sx: 0, sy: 0 }, line: 0, day: d };
          const all = draw();
          const win = s.ui.panelRect;
          const line = all.find(q => q.t.startsWith('Tomorrow: '));
          const want = V.tradesOf({ kind, wear }, d + 1).find(t => t.next).get[0];
          const inside = line && line.t === 'Tomorrow: ' + itemName(want) && line.px >= 10
            && all.every(q => q.y < win.y + win.h) && line.x + line.w <= win.x + win.w - 12;
          const clear = line && all.filter(q => q !== line).every(q => q.x > line.x + line.w + 1 || !hits(rectOf(q), rectOf(line)))
            && s.ui.folkHit.every(b => !hits(b, rectOf(line)));
          const lastFits = s.ui.folkHit.every(b => b.y + b.h <= win.y + win.h);
          if (!inside || !clear || !lastFits) {
            ok(false, `${vw}x${vh} ${kind}${wear != null ? ' (bamboo)' : ''} day ${d}: ${JSON.stringify(line)}`);
          }
        }
      }
    }
    ok(true, `checked ${vw}x${vh}: "Tomorrow" names the real next one, inside its box, over nothing`);
  }

  C.applyViewport(640, 400);
  s.ui.folkOpen = keep;
  draw();
  const got = V.tradesOf({ kind: 'farmer' }, 4)[3].get[0];
  s.world.meta.day = 5;
  ok(draw().some(q => q.t === '1 ' + itemName(got)), 'a new day leaves the open window as it was');
  s.inv.hotbar.fill(null); s.inv.bag.fill(null);
  I.addItem(s.inv, 'apple', 3);
  const b = s.ui.folkHit.filter(q => q.kind === 'trade')[3];
  GC.gameUiPointer(b.x + b.w / 2, b.y + b.h / 2, 'down');
  GC.gameUiPointer(b.x + b.w / 2, b.y + b.h / 2, 'up');
  ok(I.countItem(s.inv, got) === 1 && I.countItem(s.inv, 'apple') === 0, 'and what is shown is what he gets: ' + itemName(got));
}

console.log(failed ? '\n' + failed + ' failed' : '\nAll good');
process.exit(failed ? 1 : 0);

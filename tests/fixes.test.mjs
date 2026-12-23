/**
 * Behavioural tests for version drift, bucket item loss, biome weather and the
 * service worker precache list.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { moduleList } from '../scripts/preload-modules.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const read = (rel, base = root) => fs.readFileSync(path.join(base, rel), 'utf8');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

const C = await load('js/core/constants.js');
const V = C.GAME_VERSION;

// Every place a release has to move together. Listed here independently of the
// bump script so the script cannot vouch for itself.
const VERSION_PLACES = [
  ['js/core/constants.js', /GAME_VERSION\s*=\s*'([^']+)'/, 'GAME_VERSION'],
  ['sw-bb.js', /const CACHE = 'blockbound-([^']+)'/, 'service worker cache name'],
  ['manifest.webmanifest', /"start_url":\s*"\.\/\?v=([^"]+)"/, 'manifest start_url'],
  ['index.html', /css\/style\.css\?v=([^"]+)"/, 'stylesheet cache-buster'],
  ['index.html', /var BUILD = '([^']+)'/, 'index.html BUILD'],
  ['index.html', /js\/main\.js\?v=([^"]+)"/, 'main.js cache-buster'],
];

await section('Version strings', () => {
  for (const [file, re, label] of VERSION_PLACES) {
    const m = read(file).match(re);
    ok(m && m[1] === V, `${label} is ${V} (got ${m ? m[1] : 'nothing'})`);
  }
  // Catches a new place nobody added to the list above.
  for (const file of ['index.html', 'manifest.webmanifest', 'update.html', 'css/style.css']) {
    const stale = [...read(file).matchAll(/(?:\?v=|BUILD = ')(\d+\.\d+\.\d+)/g)]
      .map(m => m[1]).filter(v => v !== V);
    ok(stale.length === 0, `${file} has no stale version query (${stale.join(', ') || 'none'})`);
  }
});

await section('bump-version script', async () => {
  const { bumpVersion } = await load('scripts/bump-version.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-bump-'));
  try {
    for (const file of new Set(VERSION_PLACES.map(p => p[0]))) {
      fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
      fs.copyFileSync(path.join(root, file), path.join(tmp, file));
    }
    bumpVersion(tmp, '9.8.765');
    for (const [file, re, label] of VERSION_PLACES) {
      const m = read(file, tmp).match(re);
      ok(m && m[1] === '9.8.765', `bump updates ${label}`);
    }
    let threw = false;
    try { bumpVersion(tmp, 'banana'); } catch { threw = true; }
    ok(threw, 'bump refuses a malformed version');
    fs.writeFileSync(path.join(tmp, 'manifest.webmanifest'), '{}');
    threw = false;
    try { bumpVersion(tmp, '9.8.766'); } catch { threw = true; }
    ok(threw, 'bump fails loudly when a place has gone missing');
    ok(read('index.html', tmp).includes('9.8.765'), 'a failed bump writes nothing');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/use.js');
const W = await load('js/world/index.js');
const { BLOCK } = await load('js/content/blocks.js');

/** Every slot occupied; `first` sits in the selected hotbar slot. */
function fullInv(first) {
  const inv = I.makeInventory();
  for (let i = 0; i < inv.hotbar.length; i++) inv.hotbar[i] = I.makeSlot(BLOCK.DIRT, 99);
  for (let i = 0; i < inv.bag.length; i++) inv.bag[i] = I.makeSlot(BLOCK.STONE, 99);
  inv.hotbar[0] = first;
  return inv;
}

await section('swapItem', () => {
  ok(typeof I.swapItem === 'function', 'inventory exports swapItem');
  let inv = fullInv(I.makeSlot('bucket', 2));
  const before = JSON.stringify(I.serializeInv(inv));
  ok(I.swapItem(inv, 'bucket', 'bucket_water') === false, 'no room -> false');
  ok(JSON.stringify(I.serializeInv(inv)) === before, 'no room changes nothing');

  inv = fullInv(I.makeSlot('bucket', 1));
  ok(I.swapItem(inv, 'bucket', 'bucket_water') === true, 'freeing a slot makes room');
  ok(inv.hotbar[0].id === 'bucket_water', 'the filled bucket takes the freed slot');

  inv = fullInv(I.makeSlot('bucket', 2));
  inv.bag[0] = I.makeSlot('bucket_water', 1);
  ok(I.swapItem(inv, 'bucket', 'bucket_water') === true, 'an open stack counts as room');
  ok(I.countItem(inv, 'bucket') === 1 && I.countItem(inv, 'bucket_water') === 2, 'counts move by one');

  inv = I.makeInventory();
  ok(I.swapItem(inv, 'bucket', 'bucket_water') === false && I.countItem(inv, 'bucket_water') === 0,
    'nothing to give up -> nothing gained');
});

const world = W.generateWorld(123);
const WX = 40, WY = 10;

await section('Buckets never destroy items', () => {
  W.setTile(world, WX, WY, BLOCK.WATER);
  let inv = fullInv(I.makeSlot('bucket', 2));
  let r = U.tryBucket(inv, world, {}, WX, WY);
  ok(r && r.ok === false, 'full bag: filling is refused');
  ok(/full/i.test((r && r.reason) || ''), 'the reason says the bag is full');
  ok(W.getTile(world, WX, WY) === BLOCK.WATER, 'the water stays in the world');
  ok(I.countItem(inv, 'bucket') === 2, 'both buckets are still there');

  inv = fullInv(I.makeSlot('bucket', 1));
  r = U.tryBucket(inv, world, {}, WX, WY);
  ok(r && r.ok && I.countItem(inv, 'bucket_water') === 1, 'a lone bucket fills even when full');
  ok(W.getTile(world, WX, WY) === BLOCK.AIR, 'and takes the water');

  inv = fullInv(I.makeSlot('bucket_water', 2));
  W.setTile(world, WX, WY, BLOCK.AIR);
  r = U.tryBucket(inv, world, {}, WX, WY);
  ok(r && r.ok === false && /full/i.test(r.reason), 'full bag: pouring is refused');
  ok(W.getTile(world, WX, WY) === BLOCK.AIR, 'no water appears');
  ok(I.countItem(inv, 'bucket_water') === 2, 'both filled buckets are still there');

  inv = I.makeInventory();
  I.addItem(inv, 'bucket_water', 1);
  r = U.tryBucket(inv, world, {}, WX, WY);
  ok(r && r.ok && W.getTile(world, WX, WY) === BLOCK.WATER, 'pouring still places water');
  ok(I.countItem(inv, 'bucket') === 1 && I.countItem(inv, 'bucket_water') === 0, 'and returns the empty bucket');
});

await section('Crafting into a full bag', () => {
  const recipe = { in: [[BLOCK.DIRT, 1]], out: [BLOCK.PLANKS, 4] };
  const inv = fullInv(I.makeSlot(BLOCK.DIRT, 99));
  ok(I.craft(inv, recipe) === false, 'craft is refused when the output has nowhere to go');
  ok(I.countItem(inv, BLOCK.DIRT) === 99 * 8, 'ingredients are not consumed');
  inv.hotbar[0] = I.makeSlot(BLOCK.SAND, 1);
  const fromSand = { in: [[BLOCK.SAND, 1]], out: [BLOCK.PLANKS, 4] };
  ok(I.craft(inv, fromSand) === true && I.countItem(inv, BLOCK.PLANKS) === 4, 'works when the ingredient frees a slot');
});

await section('Boats: never stuck aboard, never lost', async () => {
  ok(U.tryDismountBoat({ inBoat: false }, I.makeInventory()) === null, 'nothing to dismount from');
  const store = {};
  globalThis.localStorage ||= {
    getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
  };
  // Sound effects look for window.AudioContext; finding none, they stay silent.
  globalThis.window ||= {};
  const GC = await load('js/session/GameController.js');
  const M = await load('js/entities/mobs.js');
  const { makeInput } = await load('js/input/input.js');
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: makeInput() });
  const X = 200, Y = 40;
  for (let x = X - 6; x <= X + 6; x++) {
    for (let y = Y - 6; y < Y; y++) W.setTile(s.world, x, y, BLOCK.AIR);
    W.setTile(s.world, x, Y, BLOCK.STONE);
  }
  const frames = n => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 60); };
  const boats = () => s.ents.drops.filter(d => d.id === 'boat').reduce((n, d) => n + d.count, 0);
  const reset = (inv, y = Y) => {
    s.ents.drops = []; s.ents.critters = []; s.ents.hostiles = [];
    s.inv.hotbar.splice(0, s.inv.hotbar.length, ...inv.hotbar);
    s.inv.bag.splice(0, s.inv.bag.length, ...inv.bag);
    Object.assign(s.player, { x: X + 0.5, y, vx: 0, vy: 0, inBoat: false, onGround: y === Y, hp: 100 });
    s._hadBoat = false; s.ui.toast = ''; s.ui.toastT = 0;
  };
  /** Aboard and just above the shore, so the next frames beach the boat. */
  const sailToShore = (inv) => {
    reset(inv, Y - 1);
    s.player.inBoat = true;
    frames(60);
  };
  const full = () => fullInv(I.makeSlot(BLOCK.DIRT, 99));
  const ON_GROUND = 'Bag full - boat is on the ground';

  sailToShore(full());
  ok(s.player.inBoat === false, 'full bag: beaching lets the player out');
  ok(boats() === 1 && I.countItem(s.inv, 'boat') === 0, `beaching drops exactly one boat (got ${boats()})`);
  ok(s.ui.toast === ON_GROUND, `the child is told (got "${s.ui.toast}")`);
  // An hour passes, simulated on a copy: one giant step would fling the real one.
  const later = { drops: s.ents.drops.map(d => ({ ...d })) };
  M.updateDrops(later, s.world, { ...s.player, x: X + 60 }, s.inv, 3600);
  ok(later.drops.length === 1, 'the dropped boat does not expire');
  const reloaded = M.deserializeEntities(JSON.parse(JSON.stringify(M.serializeEntities(s.ents))));
  ok(reloaded.drops.length === 1 && reloaded.drops[0].life > 3600, 'and still does not after a reload');
  const d = s.ents.drops[0];
  if (d) Object.assign(s.player, { x: d.x, y: Y, vx: 0, vy: 0 });
  s.inv.hotbar[3] = null;
  frames(5);
  ok(I.countItem(s.inv, 'boat') === 1 && boats() === 0, 'making room picks it back up, once');

  reset(full());
  s.player.inBoat = true;
  s._hadBoat = true;
  GC.handleUse(s);
  ok(s.player.inBoat === false, 'full bag: the leave button lets the player out');
  ok(s.ui.toast === ON_GROUND, 'with the same message');
  frames(60);
  ok(boats() === 1 && I.countItem(s.inv, 'boat') === 0, `leaving yields exactly one boat (got ${boats()})`);

  sailToShore(I.makeInventory());
  ok(I.countItem(s.inv, 'boat') === 1 && boats() === 0, 'with room, beaching stows one boat');

  reset(I.makeInventory());
  s.player.inBoat = true;
  s._hadBoat = true;
  GC.handleUse(s);
  frames(30);
  ok(I.countItem(s.inv, 'boat') === 1 && boats() === 0, 'with room, leaving stows one boat');

  const saved = GC._finishSession(s.world, { ...s.player, inBoat: true }, I.makeInventory(), 0.3, 1, null, makeInput(), 'normal');
  ok(saved._hadBoat === true, 'a save loaded aboard remembers there is a boat to give back');

  console.log('\nCrafting button with a full bag');
  reset(full());
  const recipe = { id: 't', name: 'Planks', in: [[BLOCK.DIRT, 1]], out: [BLOCK.PLANKS, 4] };
  Object.assign(s.ui, { craftOpen: true, panelRect: null, craftHit: [{ x: 0, y: 0, w: 10, h: 10, kind: 'craft', recipe, stationOk: true }] });
  GC.gameClickCraft(5, 5);
  ok(s.ui.toast === 'Your bag is full!', `craft explains itself (got "${s.ui.toast}")`);
  s.ui.craftOpen = false;
});

await section('Weather follows the biome', async () => {
  const { updateWeather } = await load('js/systems/weather.js');
  const { makeParticleSystem } = await load('js/particles/particles.js');
  const { WORLD_W } = await load('js/core/worldSize.js');
  // Noon with seed 1571 puts the rain wave at its peak.
  const mk = (biome, weather = 0) => ({
    world: { biome: new Uint8Array(WORLD_W).fill(biome), meta: {} },
    player: { x: 100, y: 40 },
    ui: { weather, wasNight: false },
    stats: {}, particles: makeParticleSystem(), timeOfDay: 0.5, seed: 1571,
  });
  const run = (s, seconds) => { for (let i = 0; i < seconds * 20; i++) updateWeather(s, 0.05); };

  const realRandom = Math.random;
  Math.random = () => 0; // every splash roll succeeds
  try {
    for (const [biome, name, precip] of [[0, 'forest', 'rain'], [3, 'plains', 'rain'], [2, 'snow', 'snow']]) {
      const s = mk(biome);
      updateWeather(s, 0.05);
      ok(s.ui.precip === precip, `${name} precipitates ${precip}`);
      ok(s.ui.weather > 0 && s.ui.weather < 0.1, `${name} weather eases in (${s.ui.weather.toFixed(3)})`);
      run(s, 6);
      ok(s.ui.weather > 0.9, `${name} weather builds up`);
    }
    const snow = mk(2, 1);
    run(snow, 1);
    ok(snow.particles.list.length === 0, 'no blue rain splashes in the snow');
    const forest = mk(0, 1);
    run(forest, 1);
    ok(forest.particles.list.length > 0, 'rain still splashes in the forest');

    // Walk from one biome to the next in one session.
    const walk = mk(0);
    run(walk, 6);
    const cross = (biome) => walk.world.biome.fill(biome);
    cross(1);
    updateWeather(walk, 0.05);
    ok(walk.ui.precip === 'rain' && walk.ui.weather > 0.9, 'at the desert edge the rain fades rather than pops');
    walk.particles.list.length = 0;
    run(walk, 2);
    ok(walk.ui.precip === 'rain' && walk.ui.weather > 0.2 && walk.ui.weather < 0.6, 'still rain while easing down');
    run(walk, 4);
    ok(walk.ui.precip === 'none' && walk.ui.weather === 0, 'then the desert is dry and clear');
    walk.particles.list.length = 0;
    run(walk, 2);
    ok(walk.particles.list.length === 0, 'no splashes in the desert');

    cross(2);
    updateWeather(walk, 0.05);
    ok(walk.ui.precip === 'snow', 'with nothing falling the type switches at once');
    run(walk, 6);
    cross(0);
    updateWeather(walk, 0.05);
    ok(walk.ui.precip === 'snow', 'snow keeps falling as the forest begins');
    let switchedAt = null;
    for (let i = 0; i < 200 && switchedAt === null; i++) {
      updateWeather(walk, 0.05);
      if (walk.ui.precip === 'rain') switchedAt = walk.ui.weather;
    }
    ok(switchedAt !== null && switchedAt <= 0.07, `snow turns to rain only near zero (${switchedAt})`);
    run(walk, 6);
    ok(walk.ui.weather > 0.9, 'and then the rain builds up');

    const loaded = mk(1);
    updateWeather(loaded, 0.05);
    ok(loaded.ui.precip === 'none' && loaded.ui.weather === 0, 'loading in the desert starts dry');

    // Column is wrapped: one lap further is the same biome.
    const lap = mk(0);
    lap.world.biome[100] = 1;
    lap.player.x = WORLD_W + 100.5;
    updateWeather(lap, 0.05);
    ok(lap.ui.precip === 'none', 'biome is read at the wrapped column');

    const dawn = mk(1);
    dawn.ui.wasNight = true;
    updateWeather(dawn, 0.05);
    ok(dawn.world.meta.milestones && dawn.world.meta.milestones.survived_night, 'survived-night milestone kept');
  } finally {
    Math.random = realRandom;
  }
});

await section('Service worker precache list', () => {
  const seen = new Set();
  const todo = [path.join(root, 'js/main.js')];
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"?]+)(?:\?[^'"]*)?['"]/g;
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    // Comments can mention import paths that are not imports.
    const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const m of src.matchAll(re)) todo.push(path.resolve(path.dirname(file), m[1]));
  }
  const sw = read('sw-bb.js');
  const reachable = [...seen].map(f => './' + path.relative(root, f).split(path.sep).join('/')).sort();
  const missing = reachable.filter(f => !sw.includes(`'${f}'`));
  ok(reachable.length > 30, `walked the import graph (${reachable.length} files)`);
  ok(missing.length === 0, `every imported js file is precached (missing: ${missing.join(', ') || 'none'})`);

  // index.html asks for them all at once; a stale list costs a download or a stall.
  const html = read('index.html');
  const listed = [...html.matchAll(/<link rel="modulepreload" href="([^"]*)"/g)].map(x => './' + x[1]).sort();
  // Only what is imported up front: the debug menu's files are fetched when first opened.
  const wanted = moduleList(root).map(f => './' + f);
  const absent = wanted.filter(f => !listed.includes(f));
  const extra = listed.filter((f, i) => !wanted.includes(f) || listed[i - 1] === f);
  ok(absent.length === 0 && extra.length === 0,
    `modulepreload lists the import graph; run scripts/preload-modules.mjs (absent: ${absent.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'})`);
  ok(html.indexOf('rel="modulepreload"') < html.indexOf('</head>'), 'the preloads are in the head');
});

// A shaft with a ladder up the middle, cut through a stone floor.
async function ladderRoom() {
  const W = await load('js/world/index.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const P = await load('js/player/index.js');
  const Nav = await load('js/systems/nav.js');
  const world = W.generateWorld(4);
  const [L, F] = [300, 60]; // ladder column, floor row
  for (let x = L - 9; x <= L + 9; x++) {
    for (let y = F - 9; y <= F + 9; y++) world.tiles[W.idx(x, y)] = BLOCK.AIR;
    world.tiles[W.idx(x, F)] = BLOCK.STONE;
    world.tiles[W.idx(x, F + 9)] = BLOCK.STONE;
  }
  for (let y = F - 6; y < F + 9; y++) world.tiles[W.idx(L, y)] = BLOCK.LADDER;
  const walk = (from, to, seconds) => {
    const p = P.makePlayer(L, F);
    Object.assign(p, { x: from.x, y: from.y, vx: 0, vy: 0, godMode: true });
    const input = { stickX: 0, stickY: 0 };
    Nav.setMoveTarget(input, to.tx, to.ty);
    let toast = '';
    let t = 0;
    for (; t < seconds && input.kidsQueue.length; t += 1 / 60) {
      Object.assign(input, { left: false, right: false, up: false, down: false, jump: false });
      toast = Nav.applyKidsNav(p, world, input, 1 / 60).toast || toast;
      P.updatePlayer(p, world, input, 1 / 60, 1);
    }
    return { p, t, toast, done: !input.kidsQueue.length && !toast };
  };
  return { world, L, F, walk, W, BLOCK };
}

await section('Tap-to-walk on ladders', async () => {
  const { L, F, walk, world, W, BLOCK } = await ladderRoom();
  for (const [name, dir] of [['right', 1], ['left', -1]]) {
    for (const low of [0, 0.2, 0.45, 0.9, 3]) {
      const r = walk({ x: L + 0.5, y: F + low }, { tx: L + dir * 3, ty: F - 1 }, 6);
      ok(r.done, `steps off a ladder to the ${name} from ${low} below the floor (${r.t.toFixed(1)}s, x ${(r.p.x - L).toFixed(1)}, feet ${(r.p.y - F).toFixed(2)})`);
    }
  }
  const down = walk({ x: L + 0.5, y: F - 0.2 }, { tx: L + 3, ty: F + 8 }, 8);
  ok(down.done, `still climbs down a ladder to a lower room (${down.t.toFixed(1)}s)`);
  const across = walk({ x: L - 3.5, y: F }, { tx: L + 3, ty: F - 1 }, 8);
  ok(across.done, `walks across a floor with a ladder hole in it (${across.t.toFixed(1)}s)`);

  // Walled in: no way there, so he must give up, bouncing or not.
  for (let y = F - 9; y <= F - 1; y++) world.tiles[W.idx(L + 1, y)] = BLOCK.STONE;
  const stuck = walk({ x: L + 0.5, y: F + 0.4 }, { tx: L + 5, ty: F - 1 }, 20);
  ok(stuck.toast !== '' && stuck.t < 12, `gives up on a place he cannot reach (${stuck.t.toFixed(1)}s)`);
});

await section('Trees at the starting spot', async () => {
  const W = await load('js/world/index.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const Size = await load('js/core/worldSize.js');
  Size.applyWorldSize(1024);
  let floating = 0;
  let seeds = 0;
  for (let seed = 1; seed <= 60; seed++, seeds++) {
    const w = W.generateWorld(seed);
    const sx = Math.floor(Size.WORLD_W / 2);
    for (let x = sx - 8; x <= sx + 8; x++) {
      for (let y = 3; y < w.surface[x]; y++) {
        if (W.getTile(w, x, y) === BLOCK.WOOD && W.getTile(w, x, y + 1) === BLOCK.AIR) floating++;
      }
    }
  }
  ok(floating === 0, `no tree hangs in the air where you start (${floating} in ${seeds} worlds)`);
});

await section('Boats float', async () => {
  const W = await load('js/world/index.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const P = await load('js/player/index.js');
  const M = await load('js/entities/mobs.js');
  const { makeInput } = await load('js/input/input.js');
  // A lake ten deep: the surface is at 20, the bed at 30, air above.
  const w = W.generateWorld(3);
  const X = 200, TOP = 20, BED = 30;
  for (let x = X - 14; x <= X + 14; x++) {
    for (let y = TOP - 10; y < TOP; y++) W.setTile(w, x, y, BLOCK.AIR);
    for (let y = TOP; y < BED; y++) W.setTile(w, x, y, Math.abs(x - X) > 12 ? BLOCK.STONE : BLOCK.WATER);
    W.setTile(w, x, BED, BLOCK.STONE);
  }
  const sail = (from, secs, keys = {}) => {
    const p = P.makePlayer(X + 0.5, from);
    p.inBoat = true;
    let high = Infinity, low = -Infinity;
    const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++) {
      P.updatePlayer(p, w, Object.assign(makeInput(), keys), 1 / 60);
      if (i > n - 120) { high = Math.min(high, p.y); low = Math.max(low, p.y); }
    }
    return { p, high, low };
  };
  for (const depth of [0.1, 0.9, 3, 8]) {
    const { p, high, low } = sail(TOP + depth, 8);
    ok(p.inBoat && p.y > TOP && p.y < TOP + 0.8 && low - high < 0.05,
      `launched ${depth} deep, it rides at the surface (${(p.y - TOP).toFixed(2)} below, moving ${(low - high).toFixed(3)})`);
  }
  const { p: sailed } = sail(TOP + 0.3, 1.5, { right: true });
  ok(sailed.x > X + 3 && sailed.y < TOP + 0.8, `and stays up while sailing (${(sailed.x - X).toFixed(1)} along)`);

  // Sail at the bank and hop when it stops him, letting go once he is over it.
  const ashore = P.makePlayer(X + 0.5, TOP + 0.3);
  ashore.inBoat = true;
  for (let i = 0; i < 360 && ashore.inBoat; i++) {
    const jump = ashore.x > X + 11 && ashore.x < X + 13.2;
    P.updatePlayer(ashore, w, Object.assign(makeInput(), { right: true, jump }), 1 / 60);
  }
  ok(!ashore.inBoat && ashore.x > X + 12, 'and can still hop out onto the bank');

  const Nav = await load('js/systems/nav.js');
  const tapBank = (lip) => {
    for (const x of [X + 13, X + 14]) W.setTile(w, x, TOP - 1, lip ? BLOCK.STONE : BLOCK.AIR);
    const p = P.makePlayer(X + 6, TOP + 0.3);
    p.inBoat = true;
    const input = makeInput();
    Nav.setMoveTarget(input, X + 13, TOP - 1 - lip);
    for (let i = 0; i < 480 && input.kidsQueue.length; i++) {
      Object.assign(input, { left: false, right: false, up: false, down: false, jump: false });
      Nav.applyKidsNav(p, w, input, 1 / 60);
      P.updatePlayer(p, w, input, 1 / 60);
    }
    for (let i = 0; i < 60; i++) P.updatePlayer(p, w, makeInput(), 1 / 60);
    return p;
  };
  for (const lip of [0, 1]) {
    const p = tapBank(lip);
    ok(!p.inBoat && p.onGround && p.x > X + 12.6, `tapping a bank ${lip} above the water sails there and gets out (x ${(p.x - X).toFixed(1)}, aboard ${p.inBoat})`);
  }
  for (const x of [X + 13, X + 14]) W.setTile(w, x, TOP - 1, BLOCK.AIR);

  const drift = (id, from) => {
    const ents = { drops: [], critters: [], hostiles: [] };
    M.spawnDrop(ents, X + 0.5, from, id, 1);
    Object.assign(ents.drops[0], { vx: 0, life: 1e9 });
    for (let i = 0; i < 600; i++) M.updateDrops(ents, w, { x: X + 60, y: 5, h: 1.7 }, { hotbar: [], bag: [] }, 1 / 60);
    return ents.drops[0].y;
  };
  for (const from of [TOP - 3, TOP + 0.5, TOP + 6]) {
    const y = drift('boat', from);
    ok(Math.abs(y - TOP) < 0.6, `an empty boat left at ${from - TOP} floats (${(y - TOP).toFixed(2)} from the surface)`);
  }
  ok(drift(BLOCK.STONE, TOP + 0.5) > BED - 1, 'a stone still sinks');
});

await section('Walls behind furniture', async () => {
  const W = await load('js/world/index.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const { inferCaveWallId } = await load('js/world/shelter.js');
  const w = W.generateWorld(3);
  for (let x = 95; x < 106; x++) for (let y = 45; y < 56; y++) W.setTile(w, x, y, BLOCK.AIR);
  for (let x = 97; x < 104; x++) W.setTile(w, x, 52, BLOCK.PLANKS);
  W.setTile(w, 99, 51, BLOCK.DOOR);
  W.setTile(w, 99, 50, BLOCK.DOOR_TOP);
  W.setTile(w, 101, 51, BLOCK.CHEST);
  const found = [[100, 50], [100, 51], [102, 51]].map(([x, y]) => inferCaveWallId(w, x, y));
  ok(!found.some(id => [BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.CHEST].includes(id)), `never made of door or chest (${found})`);
});

await section('Minimap', async () => {
  const W = await load('js/world/index.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const { minimapPixels } = await load('js/render/index.js');
  const w = W.generateWorld(3);
  const x0 = 100;
  for (let y = 4; y < 44; y++) for (let x = x0; x < x0 + 81; x++) W.setTile(w, x, y, BLOCK.AIR);
  const floors = [10, 13, 16, 21, 26, 31];
  for (const y of floors) for (let x = x0; x < x0 + 81; x++) W.setTile(w, x, y, BLOCK.STONE);
  // Every one-tile floor must be there wherever the map's top edge falls.
  let missing = 0;
  for (let y0 = 0; y0 < 10; y0++) {
    const px = minimapPixels(w, x0, y0, 81, 49, new Uint8ClampedArray(81 * 49 * 4));
    for (const y of floors) if (!px[((y - y0) * 81 + 40) * 4 + 3]) missing++;
  }
  ok(missing === 0, `no floor drops off the minimap as he moves (${missing} missing)`);
});

await section('Walking past beds and chests', async () => {
  const W = await load('js/world/index.js');
  const P = await load('js/player/index.js');
  const Nav = await load('js/systems/nav.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const { makeInput } = await load('js/input/input.js');
  const w = W.makeWorld(5);
  const X = 200;
  const F = 60;
  for (let x = X - 6; x < X + 16; x++) {
    for (let y = F - 8; y < F; y++) W.setTile(w, x, y, BLOCK.AIR);
    W.setTile(w, x, F, BLOCK.STONE);
  }
  // Bed right beside a two-tall opening in a wall.
  const wall = X + 6;
  for (let y = F - 8; y < F - 2; y++) W.setTile(w, wall, y, BLOCK.PLANKS);
  const step = (p, over, secs) => {
    let top = p.y;
    for (let i = 0; i < secs * 60; i++) {
      P.updatePlayer(p, w, Object.assign(makeInput(), over), 1 / 60);
      top = Math.min(top, p.y);
    }
    return top;
  };
  for (const id of [BLOCK.BED, BLOCK.CHEST, BLOCK.WORKBENCH, BLOCK.FURNACE]) {
    W.setTile(w, wall - 1, F - 1, id);
    const tap = P.makePlayer(X, F);
    const input = makeInput();
    Nav.setMoveTarget(input, X + 11, F - 1);
    let top = F;
    for (let i = 0; i < 480 && input.kidsQueue.length; i++) {
      Object.assign(input, { left: false, right: false, up: false, down: false, jump: false });
      Nav.applyKidsNav(tap, w, input, 1 / 60);
      P.updatePlayer(tap, w, input, 1 / 60);
      top = Math.min(top, tap.y);
    }
    ok(tap.x > X + 10 && top > F - 0.3, `tap to walk passes in front of ${id} and through the opening (x ${(tap.x - X).toFixed(1)}, rose ${(F - top).toFixed(2)})`);

    const drive = P.makePlayer(X, F);
    drive.autoJump = true;
    ok(step(drive, { right: true }, 3) > F - 0.3 && drive.x > wall + 1, `so does walking past ${id} by hand`);

    const on = P.makePlayer(wall - 1, F - 2);
    step(on, {}, 0.5);
    ok(on.onGround && Math.abs(on.y - (F - 1)) < 0.05, `he can still stand on ${id}`);
    const through = { ...on };
    step(through, { right: true }, 2);
    ok(through.x > wall + 1 && Math.abs(through.y - F) < 0.05, `and walk off ${id} through the opening (x ${(through.x - X).toFixed(1)})`);
    step(on, { down: true }, 0.5);
    ok(Math.abs(on.y - F) < 0.05, `and get down from ${id} by holding down`);
  }
  const hop = P.makePlayer(wall - 1, F);
  step(hop, { jump: true }, 0.1);
  step(hop, {}, 1);
  ok(Math.abs(hop.y - (F - 1)) < 0.05, 'jumping lands him on top');
  // A chest on a step must not stop him hopping up the step.
  W.setTile(w, wall - 1, F - 1, BLOCK.STONE);
  W.setTile(w, wall - 1, F - 2, BLOCK.CHEST);
  ok(P.autoJumpStep(w, { x: wall - 1.4, y: F, w: 0.55, h: 1.55 }, 1), 'a chest on a step does not block the hop');
});

await section('Rain stops at roofs', async () => {
  const W = await load('js/world/index.js');
  const { rainStops } = await load('js/render/sky.js');
  const { BLOCK } = await load('js/content/blocks.js');
  const w = W.makeWorld(5);
  for (let x = 300; x < 310; x++) W.setTile(w, x, 40, BLOCK.GRASS);
  for (let x = 303; x < 307; x++) W.setTile(w, x, 34, BLOCK.PLANKS);
  W.setTile(w, 308, 33, BLOCK.LEAVES);
  const cam = { x: 305, y: 38 };
  const stops = rainStops(w, cam, 28, 300, 10);
  ok(stops[0] === 40 && stops[4] === 34 && stops[8] === 40, `ground 40, roof 34, through leaves 40 (${[...stops]})`);
  ok(rainStops(w, { x: 305, y: 60 }, 28, 300, 10)[4] === 34, 'a roof above the screen still keeps it dry');
});

console.log(failed ? `\n${failed} failed` : '\nAll fix tests passed');
process.exit(failed ? 1 : 0);

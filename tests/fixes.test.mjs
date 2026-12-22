/**
 * Behavioural tests for version drift, bucket item loss, biome weather and the
 * service worker precache list.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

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
});

console.log(failed ? `\n${failed} failed` : '\nAll fix tests passed');
process.exit(failed ? 1 : 0);

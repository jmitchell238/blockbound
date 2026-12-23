/** Villages: where they are, that they stand up and can be walked, their folk, and old saves. */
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
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const { BLOCK, BLOCK_META, isPlatform, isLeaves, oakOf } = await load('js/content/blocks.js');
const V = await load('js/world/villages.js');
const H = await load('js/world/house.js');
const M = await load('js/interact/meta.js');
const F = await load('js/interact/villagers.js');
const Town = await load('js/interact/townsfolk.js');
const { villagerOf } = await load('js/content/villagers.js');
const { makeInventory, addItem } = await load('js/inventory/inventory.js');
const { isTool } = await load('js/content/tools.js');

// [width, seed]
const WORLDS = [[1024, 1], [1024, 123], [1024, 9001], [4096, 777], [4096, 424242], [4096, 31], [8192, 5], [16384, 99]];
const make = (w, seed) => { S.applyWorldSize(w); return W.generateWorld(seed); };
const worlds = WORLDS.map(([w, seed]) => ({ w, seed, world: make(w, seed) }));
const use = (e) => { S.applyWorldSize(e.w); return e.world; };
const gap = (w, a, b) => { const d = Math.abs(a - b) % w; return Math.min(d, w - d); };
const cols = (v, w) => Array.from({ length: v.w }, (_, i) => (v.x + i) % w);

await section('how many and where', () => {
  for (const e of worlds) {
    const world = use(e);
    const list = world.meta.villages || [];
    const spawn = e.w / 2;
    const near = Math.min(...list.map(v => gap(e.w, v.cx, spawn)));
    const tag = `${e.w}/${e.seed}: ${list.length} villages, nearest ${near}`;
    ok(list.length >= 1 && (e.w < 4096 || list.length >= V.villageTarget(e.w) - 1), tag);
    ok(e.w < 4096 ? near >= 90 && near <= 320 : near >= 150 && near <= 350, tag + ' is a fair walk');
    ok(list.every(v => cols(v, e.w).every(x => gap(e.w, x, spawn) > V.SPAWN_CLEAR)), 'none near the start');
    ok(list.every((v, i) => list.every((u, j) => i === j || gap(e.w, v.cx, u.cx) >= 150)), 'spread out');
    ok(new Set(list.map(v => v.name)).size === list.length, 'every village has its own name');
    ok(list.every(v => v.folk.length >= 2 && v.folk.length <= 4), 'each has a few folk');
  }
});

await section('it all stands up', () => {
  for (const e of worlds) {
    const world = use(e);
    let floating = 0, gaps = 0, wet = 0, houses = 0, bad = 0, unreached = 0, doors = 0;
    for (const v of world.meta.villages) {
      const xs = cols(v, e.w);
      // Everything above the street is joined to the ground.
      const seen = new Set();
      const queue = [];
      const at = (i, y) => world.tiles[xs[i] + y * e.w];
      for (let i = 0; i < v.w; i++) { seen.add(i + ',' + (v.g + 12)); queue.push([i, v.g + 12]); }
      for (let k = 0; k < queue.length; k++) {
        const [i, y] = queue[k];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + dx;
          const b = y + dy;
          if (a < 0 || a >= v.w || b < 0 || b > v.g + 12 || seen.has(a + ',' + b) || (at(a, b) === BLOCK.AIR && !world.walls[xs[a] + b * e.w])) continue;
          seen.add(a + ',' + b);
          queue.push([a, b]);
        }
      }
      for (let i = 0; i < v.w; i++) {
        for (let y = 0; y <= v.g + 4; y++) {
          // Leaves at the edge may hang from a tree standing just outside.
          const edge = (i < 4 || i >= v.w - 4) && isLeaves(at(i, y));
          if (at(i, y) !== BLOCK.AIR && !seen.has(i + ',' + y) && !edge) floating++;
        }
        if (Math.abs(W.wrapDeltaX(v.cx, xs[i])) < v.half) {
          if (at(i, v.g) === BLOCK.AIR || at(i, v.g + 1) === BLOCK.AIR) gaps++;
          // Water under the street has a lid or a bridge to walk over.
          if (at(i, v.g) === BLOCK.WATER && !isPlatform(at(i, v.g - 1)) && !BLOCK_META[at(i, v.g - 1)].bridge) wet++;
        }
      }
      // Every house is a real house.
      for (const f of v.folk) {
        houses++;
        const r = H.checkHouse(world, f.sx, f.sy);
        if (!r.ok) { bad++; console.log(v.name, H.firstNeed(r)); }
      }
      // Walk the whole street from one end, never more than a step up or down.
      const start = [W.wrapX(v.cx - v.half), v.g];
      const from = new Set([start.join()]);
      const walk = [start];
      for (let k = 0; k < walk.length; k++) {
        const [x, y] = walk[k];
        for (const d of [-1, 1]) {
          const nx = W.wrapX(x + d);
          if (Math.abs(W.wrapDeltaX(v.cx, nx)) > v.half + 1) continue;
          for (const dy of [0, -1, 1]) {
            if (!H.canStand(world, nx, y + dy)) continue;
            const key = nx + ',' + (y + dy);
            if (!from.has(key)) { from.add(key); walk.push([nx, y + dy]); }
            break;
          }
        }
      }
      for (let i = 0; i < v.w; i++) {
        for (let y = v.g - 8; y < v.g; y++) {
          if (oakOf(at(i, y)) !== BLOCK.DOOR) continue;
          doors++;
          if (!from.has(xs[i] + ',' + (y + 1))) unreached++;
        }
      }
    }
    const tag = `${e.w}/${e.seed}: `;
    ok(!floating, tag + 'nothing floats (' + floating + ')');
    ok(!gaps && !wet, tag + 'solid ground under every street');
    ok(houses && !bad, tag + houses + ' houses, all closed, lit and furnished');
    ok(doors >= houses * 2 && !unreached, tag + doors + ' doors, all reached on foot');
  }
});

await section('only the village grounds change, and the same seed gives the same village', async () => {
  for (const [w, seed] of [[1024, 123], [4096, 777], [8192, 5]]) {
    S.applyWorldSize(w);
    V.villageSwitch.on = false;
    const plain = W.generateWorld(seed);
    V.villageSwitch.on = true;
    ok(!plain.meta.villages, 'a world without the village step has none');
    const built = { ...plain, tiles: plain.tiles.slice(), walls: plain.walls.slice(), surface: plain.surface.slice(), meta: M.makeWorldMeta() };
    V.placeVillages(built);
    const inside = new Uint8Array(w);
    for (const v of built.meta.villages) for (const x of cols(v, w)) inside[x] = 1;
    let out = 0;
    for (let i = 0; i < built.tiles.length; i++) {
      if (!inside[i % w] && (built.tiles[i] !== plain.tiles[i] || built.walls[i] !== plain.walls[i])) out++;
    }
    for (let x = 0; x < w; x++) if (!inside[x] && built.surface[x] !== plain.surface[x]) out++;
    for (const bag of [built.meta.chests, built.meta.signText, built.meta.openDoors, built.meta.crops, built.meta.pots]) {
      for (const k in bag) if (!inside[Number(k.split(',')[0])]) out++;
    }
    ok(!out, `${w}/${seed}: nothing outside the grounds (${out})`);
    const a = W.generateWorld(seed);
    const b = await W.generateWorldAsync(seed);
    // Trees away from the villages are not this step's business.
    const plant = (t) => (t === BLOCK.WOOD || t === BLOCK.LEAVES ? BLOCK.AIR : t);
    ok(JSON.stringify(a.meta) === JSON.stringify(b.meta) && a.tiles.every((t, i) => plant(t) === plant(b.tiles[i]))
      && a.walls.every((t, i) => t === b.walls[i]), 'made again, and made with the progress bar, the villages are the same');
    ok(JSON.stringify(a.meta) === JSON.stringify(W.generateWorld(seed).meta), 'and again');
  }
});

await section('the chest', () => {
  for (const e of worlds) {
    const world = use(e);
    const bad = world.meta.villages.filter((v) => {
      const [x, y] = v.chest.split(',').map(Number);
      const slots = (world.meta.chests[v.chest] || []).filter(Boolean);
      return W.getTile(world, x, y) !== BLOCK.CHEST || world.meta.treasure[v.chest] || !slots.length
        || slots.some(s => isTool(s.id) || /ingot|iron|copper|gold/.test(String(s.id)));
    });
    ok(!bad.length, `${e.w}/${e.seed}: one plain chest each, not treasure`);
  }
});

const player = (x, y) => ({ x, y, h: 1.6 });

await section('finding one, its folk, trading and your own villagers', () => {
  const world = use(worlds[3]);
  const v = world.meta.villages[0];
  const walkers = [];
  const ents = { animals: [] };
  const state = [];
  ok(!Town.tickVillages(world, player(worlds[3].w / 2, v.g), walkers, ents, state) && !walkers.length && !v.found,
    'far away: nothing to find and nobody about');
  const found = Town.tickVillages(world, player(v.cx, v.g), walkers, ents, state);
  ok(found === v && v.found === 1, 'walking in finds it');
  ok(!Town.tickVillages(world, player(v.cx, v.g), walkers, ents, state), 'only once');
  ok(walkers.length === v.folk.length && ents.animals.length === 2, 'folk are about and the pen is stocked');
  F.syncWalkers(world, walkers);
  ok(walkers.length === v.folk.length, 'your own villagers list leaves them be');
  ok(!F.residents(world.meta).length && !world.meta.villagers, 'they are not counted as yours');
  for (let i = 0; i < 4000; i++) {
    for (const w of walkers) F.stepWalker(world, w, 0.05, { night: i > 2000, player: player(v.cx, v.g - 12), seen: true });
  }
  ok(walkers.every(w => gap(world.w, w.x, w.resident.sx) <= F.ROAM + 2 && Math.abs(w.y - v.g) <= 2),
    'they stay near home, on the street');
  ok(walkers.every(w => H.checkHouse(world, w.resident.sx, w.resident.sy).stand
    .some(([x, y]) => x === Math.floor(w.x) && y === Math.round(w.y))), 'and are indoors at night');

  const trade = villagerOf(v.folk[0].kind).trades[0];
  const inv = makeInventory();
  addItem(inv, trade.give[0], trade.give[1]);
  ok(F.doTrade(inv, trade, String) === '' && F.spareCount(inv, trade.get[0]) >= trade.get[1], 'you can trade');

  // A player with a crop picked and a sign in an empty village house still gets their own farmer.
  const home = v.folk[0];
  world.tiles[W.idx(home.sx, home.sy)] = BLOCK.HOUSE_SIGN;
  world.meta.milestones.first_crop = 1;
  F.noteSign(world.meta, home.sx, home.sy);
  const came = F.moveIn(world);
  ok(came && came.kind === 'farmer' && F.residents(world.meta).length === 1, 'your villagers still move in');

  Town.tickVillages(world, player(v.cx + 400, v.g), walkers, ents, state);
  ok(!walkers.some(w => w.resident.village), 'walk away and they are no longer simulated');

  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  const u = back.meta.villages[0];
  ok(u.found === 1 && u.name === v.name && u.folk.length === v.folk.length && u.folk.every(f => f.village),
    'found village and folk survive saving');
  ok(back.meta.villages.slice(1).every(o => !o.found), 'the others are still to find');
});

await section('saves from before villages', () => {
  const world = use(worlds[0]);
  const data = JSON.parse(JSON.stringify(W.serializeWorld(world)));
  delete data.meta.villages;
  const back = W.deserializeWorld(data);
  ok(back && !back.meta.villages, 'loads with no village added');
  ok(!('villages' in JSON.parse(JSON.stringify(M.serializeMeta(back.meta)))), 'and is saved without one');
  ok(Town.tickVillages(back, player(10, 40), [], { animals: [] }, []) === null, 'nothing to do in it');
});

await section('digging a village away', () => {
  const world = use(worlds[4]);
  const v = world.meta.villages[0];
  const walkers = [];
  const ents = { animals: [] };
  const state = [];
  Town.tickVillages(world, player(v.cx, v.g), walkers, ents, state);
  for (const x of cols(v, world.w)) for (let y = 0; y < v.g + 3; y++) world.tiles[W.idx(x, y)] = BLOCK.AIR;
  for (let i = 0; i < 600; i++) {
    for (const w of walkers) F.stepWalker(world, w, 0.05, { night: i % 300 > 150, player: player(v.cx, v.g), seen: i < 300 });
  }
  Town.tickVillages(world, player(v.cx, v.g), walkers, ents, state);
  ok(walkers.length === v.folk.length && walkers.every(w => Number.isFinite(w.x) && H.canStand(world, Math.floor(w.x), Math.round(w.y))),
    'nobody vanishes or hangs in the air');
  const fresh = [];
  Town.tickVillages(world, player(v.cx, v.g), fresh, ents, []);
  ok(fresh.length === v.folk.length, 'and they are there when you come back');
});

process.exit(failed ? 1 : 0);

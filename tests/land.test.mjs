/** New land: what every newly made world has to be like. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, BIOME_NAMES, BAMBOO_BIOME, isLeaves, isLog, isFlora, isGrassy } = B;
const I = await load('js/inventory/inventory.js');
const { RECIPES } = await load('js/content/recipes.js');

const { updateSurvival } = await load('js/systems/survival.js');
const F = await load('js/world/flora.js');
const T = await load('js/world/trees.js');
const { fellTree } = await load('js/world/felling.js');
const Farm = await load('js/interact/farming.js');
const { seedDrops } = Farm;
const { isBambooForest } = await load('js/world/land.js');
const { inOcean } = await load('js/world/ocean.js');
const { dropUnsupported } = await load('js/interact/decor.js');
const { biomeWeights } = await load('js/render/sky.js');
const { creativeCatalog } = await load('js/core/difficulty.js');

const make = (w, seed) => { S.applyWorldSize(w); return W.generateWorld(seed); };
const WORLDS = [[1024, 1], [1024, 9001], [4096, 777], [4096, 6], [16384, 100]];
const worlds = WORLDS.map(([w, seed]) => ({ w, seed, world: make(w, seed) }));
const use = (e) => { S.applyWorldSize(e.w); return e.world; };
const gap = (w, a, b) => { const d = Math.abs(a - b) % w; return Math.min(d, w - d); };
const around = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Columns where the surface may be broken: village grounds have their own rules. */
function villageColumns(world) {
  const out = new Uint8Array(world.w);
  for (const v of world.meta.villages || []) for (let i = -2; i < v.w + 2; i++) out[(v.x + i + world.w) % world.w] = 1;
  return out;
}

console.log('the start, and walking round');
for (const e of worlds) {
  const world = use(e);
  const { w, surface } = world;
  const tag = `${e.w}/${e.seed}: `;
  const start = w >> 1;
  let steep = 0;
  let wet = 0;
  let trunks = 0;
  for (let d = -40; d <= 40; d++) {
    const x = start + d;
    for (let y = 0; y <= surface[x] + 3; y++) if (world.tiles[x + y * w] === BLOCK.WATER) wet++;
    if (Math.abs(d) <= 20 && isLog(world.tiles[x + surface[x] * w])) trunks++;
    if (d > -40 && Math.abs(surface[x] - surface[x - 1]) > 1) steep++;
  }
  const hs = surface.slice(start - 40, start + 41);
  ok(!wet && !steep && Math.max(...hs) - Math.min(...hs) <= 12, tag + 'the start is dry and gentle');
  ok(trunks >= 2 && world.biome[start] !== 1, tag + `trees near the start (${trunks})`);

  // The ground: the first solid row from a little above the old line. A cave
  // mouth is the named exception, a gap to hop with a ledge two up beyond it.
  const skip = villageColumns(world);
  for (const m of world.land.mouths) for (let k = -1; k <= 4; k++) skip[(m.x + m.dir * k + w) % w] = 1;
  let walls = 0;
  for (let x = 0; x < w; x++) {
    const n = (x + 1) % w;
    if (!skip[x] && !skip[n] && Math.abs(surface[x] - surface[n]) > 1) walls++;
    if (!skip[x] && !BLOCK_META[world.tiles[x + (surface[x] + 1) * w]].solid && !world.land.water[x]) walls++;
  }
  ok(!walls, tag + `the ground can be walked all the way round (${walls})`);
  const top = Math.min(...surface);
  // A sea's bed is lower than any land.
  const low = Math.max(...surface.filter((_, x) => !inOcean(world, x)));
  ok(top > C.SKY_LIMIT + 8 && top <= 26 && low >= 46 && low < 70, tag + `mountains and valleys (rows ${top} to ${low})`);
}

console.log('water lies still, and nothing hangs in the air');
for (const e of worlds) {
  const world = use(e);
  const { w, tiles, surface } = world;
  const tag = `${e.w}/${e.seed}: `;
  let leaks = 0;
  let deep = 0;
  let loose = 0;
  for (let y = 1; y < C.WORLD_H - 1; y++) {
    for (let x = 0; x < w; x++) {
      const i = x + y * w;
      const t = tiles[i];
      const below = tiles[i + w];
      if (t === BLOCK.WATER) {
        const side = [tiles[y * w + (x + 1) % w], tiles[y * w + (x + w - 1) % w], below];
        if (side.includes(BLOCK.AIR)) leaks++;
        if (below === BLOCK.WATER) deep++;
      } else if (isFlora(t)) {
        if (!isGrassy(below)) loose++;
      } else if (t === BLOCK.BAMBOO) {
        if (below !== BLOCK.BAMBOO && !BLOCK_META[below].solid) loose++;
      } else if (t === BLOCK.CACTUS) {
        if (below !== BLOCK.CACTUS && below !== BLOCK.SAND) loose++;
      } else if (y <= surface[x] && isLog(t)) {
        if (!BLOCK_META[below].solid) loose++;
      }
    }
  }
  ok(!leaks, tag + `no water with air beside or under it (${leaks})`);
  ok(deep > 40 && world.land.lakes.length >= 2, tag + `${world.land.lakes.length} lakes, some deep enough for fish`);
  // Every leaf and cactus piece joins the ground through what it touches.
  const seen = new Uint8Array(tiles.length);
  const queue = [];
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (BLOCK_META[t].solid && !isLeaves(t) && !isLog(t) && Math.floor(i / w) > surface[i % w]) { seen[i] = 1; queue.push(i); }
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of around) {
      const ny = y + dy;
      if (ny < 0 || ny > surface[x] + 1) continue;
      const n = (x + dx + w) % w + ny * w;
      if (!seen[n] && (isLeaves(tiles[n]) || isLog(tiles[n]))) { seen[n] = 1; queue.push(n); }
    }
  }
  const skip = villageColumns(world);
  for (let i = 0; i < tiles.length; i++) {
    if ((isLeaves(tiles[i]) || isLog(tiles[i])) && !seen[i] && !skip[i % w] && Math.floor(i / w) <= surface[i % w]) loose++;
  }
  ok(!loose, tag + `no floating trees or plants (${loose})`);
}

console.log('caves');
for (const e of worlds) {
  const world = use(e);
  const { w, tiles, surface, land } = world;
  const tag = `${e.w}/${e.seed}: `;
  const at = (x, y) => tiles[((x % w) + w) % w + y * w];
  const passable = (x, y) => (!BLOCK_META[at(x, y)].solid || BLOCK_META[at(x, y)].walkThrough) && at(x, y) !== BLOCK.LAVA;
  const stands = (x, y) => passable(x, y) && passable(x, y - 1);
  /** Walk in: along, down any drop, or up one; returns the lowest row reached. */
  const walkIn = (m) => {
    const start = [m.x, surface[m.x]];
    const seen = new Set([start.join()]);
    const queue = [start];
    let deepest = 0;
    let lava = 0;
    for (let k = 0; k < queue.length && k < 4000; k++) {
      const [x, y] = queue[k];
      deepest = Math.max(deepest, y - surface[m.x]);
      for (const d of [-1, 1]) {
        const nx = x + d;
        if (gap(w, nx, m.x) > 80) continue;
        let ny = stands(nx, y) ? y : stands(nx, y - 1) && passable(x, y - 2) ? y - 1 : null;
        if (ny == null) continue;
        while (passable(nx, ny + 1) && ny < C.MAGMA_Y) ny++;
        if (at(nx, ny + 1) === BLOCK.LAVA || at(nx, ny + 1) === BLOCK.MAGMA) lava++;
        if (!seen.has(nx + ',' + ny)) { seen.add(nx + ',' + ny); queue.push([nx, ny]); }
      }
    }
    return { deepest, lava };
  };
  const went = land.mouths.map(walkIn);
  ok(land.mouths.length >= 3, tag + `${land.mouths.length} cave mouths`);
  ok(went.every(r => r.deepest >= 10), tag + 'each can be walked into, ten rows down and more (' + Math.min(...went.map(r => r.deepest)) + ')');
  ok(went.every(r => !r.lava), tag + 'none drops him on the lava');
  ok(land.mouths.every(m => gap(w, m.x, w >> 1) >= 35), tag + 'none at the start');
  ok(land.caverns.length >= 2 && land.pools.length >= 1, tag + `${land.caverns.length} caverns, ${land.pools.length} pools`);
}

console.log('a mouth with his own legs: in, across the gap, and out again');
{
  const P = await load('js/player/index.js');
  const { makeInput } = await load('js/input/input.js');
  let n = 0;
  const bad = [];
  for (const e of worlds.slice(0, 3)) {
    const world = use(e);
    const { w, surface } = world;
    for (const m of world.land.mouths.slice(0, 5)) {
      n++;
      const col = (k) => ((m.x + m.dir * Math.round(k)) % w + w) % w;
      const floor = (k) => surface[col(k)] + 1;
      /** Drive him from column `from`, `toward` +1 deeper or -1 back, jumping when told. */
      const go = (from, toward, secs, jumpAt, y = floor(from)) => {
        const p = P.makePlayer(col(from) + 0.5, y);
        p.godMode = true;
        let low = p.y;
        let k = from;
        for (let i = 0; i < secs * 60; i++) {
          const input = Object.assign(makeInput(), toward * m.dir > 0 ? { right: true } : { left: true });
          if (jumpAt && jumpAt(k, p)) input.jump = true;
          P.updatePlayer(p, world, input, 1 / 60);
          k = W.wrapDeltaX(m.x + 0.5, p.x) * m.dir;
          low = Math.max(low, p.y);
        }
        return { k, y: p.y, low };
      };
      const g = floor(0);
      const walkIn = go(-2, 1, 8);
      if (walkIn.low - g < 10) bad.push(['in', e.seed, m.x]);
      const hop = go(-3, 1, 2, (k) => k > -0.2 && k < 0.6);
      if (hop.k < 3.5 || hop.y > floor(hop.k) + 0.1) bad.push(['over', e.seed, m.x]);
      const home = go(6, -1, 3, (k, p) => p.onGround && k < 3.6 && k > -0.5);
      if (home.k > -1 || home.y > floor(home.k) + 0.1) bad.push(['back', e.seed, m.x]);
      const out = go(3, -1, 3, (k, p) => p.onGround, g + 3);
      if (out.k > -0.5 || out.y > floor(out.k) + 0.1) bad.push(['climb out', e.seed, m.x]);
    }
  }
  ok(!bad.length, `${n} mouths walked in, hopped over and climbed out of ${JSON.stringify(bad.slice(0, 3))}`);
}

console.log('ore and what else there is');
for (const e of worlds) {
  const world = use(e);
  const n = {};
  for (const t of world.tiles) n[t] = (n[t] || 0) + 1;
  const per = (id) => ((n[id] || 0) * 1000) / e.w;
  const got = [BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD].map(per);
  const range = [[1700, 2600], [400, 640], [100, 190], [20, 45]];
  ok(got.every((v, i) => v >= range[i][0] && v <= range[i][1]), `${e.w}/${e.seed}: ore per 1000 columns ${got.map(Math.round).join(', ')}`);
  ok(isLeaves(BLOCK.PINE_LEAVES) && [BLOCK.LEAVES, BLOCK.PINE_LEAVES].every(id => n[id]), `${e.w}/${e.seed}: more than one kind of tree`);
}

console.log('every kind of land');
{
  const big = use(worlds[4]);
  const counts = BIOME_NAMES.map((_, b) => big.biome.filter(v => v === b).length);
  ok(counts.every(c => c > 200), 'all of them turn up: ' + counts.join(', '));
  ok(worlds.every(e => e.world.biome.every(b => b < BIOME_NAMES.length)), 'and nothing without a name');
  S.applyWorldSize(big.w);
  for (let b = 0; b < BIOME_NAMES.length; b++) {
    const x = big.biome.indexOf(b) + 30;
    const weights = biomeWeights(big, x);
    ok(weights.length === BIOME_NAMES.length && Math.abs(weights.reduce((a, v) => a + v, 0) - 1) < 1e-6,
      BIOME_NAMES[b] + ' has scenery');
  }
  const have = new Set(creativeCatalog());
  const added = [BLOCK.PINE_LEAVES, BLOCK.PALM_LEAVES, BLOCK.BIRCH_LEAVES, BLOCK.AUTUMN_LEAVES,
    BLOCK.DAISY, BLOCK.POPPY, BLOCK.BLUEBELL, BLOCK.MUSHROOM,
    BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES, BLOCK.BAMBOO, BLOCK.MOSS,
    BLOCK.PINE_WOOD, BLOCK.SPRUCE_WOOD, BLOCK.SPRUCE_LEAVES, BLOCK.SNOWY_SPRUCE_LEAVES, BLOCK.CACTUS];
  ok(added.every(id => have.has(id) && BLOCK_META[id].name && BLOCK_META[id].color && BLOCK_META[id].drops != null),
    'new blocks have a name, color, drop and a place in creative');
  ok(added.filter(isLeaves).every(id => BLOCK_META[id].drops === id), 'every tree gives its own leaves');
}

console.log('a Bamboo Forest in every world, with a village in it');
{
  const sizes = [[1024, [2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]], [4096, [1, 2, 3, 424242]], [8192, [5, 31]], [16384, [1]]];
  for (const [size, seeds] of sizes) {
    const short = [];
    for (const seed of seeds) {
      const world = make(size, seed);
      const cols = Array.from({ length: size }, (_, x) => isBambooForest(world, x));
      let wide = 0;
      for (let x = 0, run = 0; x < size * 2; x++) { run = cols[x % size] ? run + 1 : 0; wide = Math.max(wide, run); }
      const near = Math.min(...cols.map((c, x) => (c ? gap(size, x, size >> 1) : size)));
      const bamboo = world.tiles.reduce((n, t) => n + (t === BLOCK.BAMBOO ? 1 : 0), 0);
      const home = (world.meta.villages || []).filter(v => [-1, 0, 1].every(d => isBambooForest(world, v.cx + d * (v.half - 1))));
      if (wide < (size < 2048 ? 160 : 200) || near > (size < 2048 ? 120 : 200) || bamboo < 100 || !home.length) {
        short.push({ seed, wide, near, bamboo, villages: home.length });
      }
    }
    ok(!short.length, `${size}: ${seeds.length} worlds ${JSON.stringify(short.slice(0, 3))}`);
  }
}

console.log('bamboo comes down whole from its foot');
{
  S.applyWorldSize(1024);
  const world = W.makeWorld(3);
  world.tiles.fill(BLOCK.MOSS, 40 * world.w);
  for (let y = 33; y < 40; y++) world.tiles[100 + y * world.w] = BLOCK.BAMBOO;
  ok(!T.blocksWay(world, 100, 39) && !W.isSolid(world, 100, 39), 'walked through');
  W.setTile(world, 100, 39, BLOCK.AIR);
  const fell = dropUnsupported(world, [{ x: 100, y: 39 }]);
  ok(fell.length === 6 && fell.every(f => f.items[0] === BLOCK.BAMBOO) && !world.tiles.includes(BLOCK.BAMBOO),
    'the rest falls, and each length is picked up');
}

console.log('each tree stands, is walked past, felled and grown again');
{
  S.applyWorldSize(1024);
  for (const kind of Object.keys(F.TREES)) {
    const world = W.makeWorld(3);
    const x = 100;
    const g = 40;
    world.surface.fill(g - 1);
    for (let i = 0; i < world.tiles.length; i++) if (i >= g * world.w) world.tiles[i] = BLOCK.GRASS;
    const { trunk: [, high], leaf, log = BLOCK.WOOD } = F.TREES[kind];
    for (let y = g - 1; y >= g - high; y--) world.tiles[x + y * world.w] = log;
    for (const [dx, dy] of F.canopy(kind)) if (!world.tiles[x + dx + (g - 1 - high + dy) * world.w]) world.tiles[x + dx + (g - 1 - high + dy) * world.w] = leaf;
    const trunk = T.isTreeTrunk(world, x, g - 1);
    W.setTile(world, x, g - 1, BLOCK.AIR);
    fellTree(world, x, g - 1);
    ok(trunk && !world.tiles.some(t => isLog(t) || isLeaves(t)), `${kind}: walked past, and comes down whole`);
  }
  const grows = (biome, land, sapling = BLOCK.SAPLING) => {
    const world = W.makeWorld(3);
    world.surface.fill(39);
    world.biome.fill(biome);
    world.tiles.fill(BLOCK.DIRT, 40 * world.w);
    world.meta.land = land;
    W.setTile(world, 100, 39, sapling);
    world.meta.crops['100,39'] = [1e9, 0, 0];
    Farm.tendCrops(world, 100);
    return [...new Set(world.tiles)].filter(isLeaves)[0];
  };
  ok(grows(0, 2, BLOCK.PINE_SAPLING) === BLOCK.PINE_LEAVES && grows(1, undefined, BLOCK.SPRUCE_SAPLING) === BLOCK.SPRUCE_LEAVES,
    'pine and spruce saplings grow their own tree anywhere');
  ok(grows(1, 2) === BLOCK.PALM_LEAVES && grows(5, 2) === BLOCK.AUTUMN_LEAVES,
    'a sapling grows the tree of its land');
  ok([BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES].includes(grows(BAMBOO_BIOME, 2)), 'blossom or red maple in the Bamboo Forest');
  ok(grows(2, undefined) === BLOCK.LEAVES && grows(1, undefined) === BLOCK.LEAVES, 'on older land, the tree it always did');
}

console.log('pine and spruce wood');
{
  const from = (id) => new Set(Array.from({ length: 200 }, (_, i) => seedDrops(id, false, () => (i % 20) / 20)[0]));
  ok(from(BLOCK.PINE_LEAVES).has('sapling_pine') && from(BLOCK.SPRUCE_LEAVES).has('sapling_spruce')
    && from(BLOCK.SNOWY_SPRUCE_LEAVES).has('sapling_spruce') && !from(BLOCK.PINE_LEAVES).has('sapling'), 'their leaves drop their own saplings');
  ok([BLOCK.PINE_WOOD, BLOCK.SPRUCE_WOOD].every(id => BLOCK_META[id].drops === id && isLog(id)), 'each log drops itself');
  for (const [id, wood, planks] of [[BLOCK.PINE_WOOD, 'pine', BLOCK.PINE_PLANKS], [BLOCK.SPRUCE_WOOD, 'spruce', BLOCK.SPRUCE_PLANKS]]) {
    const inv = I.makeInventory();
    I.addItem(inv, id, 1);
    const r = RECIPES.find(q => q.id === 'planks_' + wood);
    ok(I.craft(inv, r) && I.countItem(inv, planks) === 4 && !I.countItem(inv, id), BLOCK_META[id].name + ' makes 4 of its own planks');
  }
  const world = use(worlds[4]);
  const n = {};
  for (const t of world.tiles) n[t] = (n[t] || 0) + 1;
  ok([BLOCK.PINE_WOOD, BLOCK.SPRUCE_WOOD, BLOCK.PINE_LEAVES, BLOCK.SPRUCE_LEAVES, BLOCK.SNOWY_SPRUCE_LEAVES].every(id => n[id] > 100),
    'both grow in a new world');
}

console.log('cactus');
{
  S.applyWorldSize(1024);
  const world = W.makeWorld(3);
  world.tiles.fill(BLOCK.SAND, 40 * world.w);
  for (let y = 36; y < 40; y++) world.tiles[100 + y * world.w] = BLOCK.CACTUS;
  const s = (controlMode, difficultyId, hp) => ({
    world, difficultyId, hungerTimer: 0, ui: { controlMode },
    player: { x: 100.5, y: 40, w: 0.6, h: 1.55, vx: 0, vy: 0, hp, maxHp: 100, hunger: 40, maxHunger: 100, energy: 50, maxEnergy: 100, invuln: 0 },
  });
  const after = (mode, diff, hp = 100) => { const g = s(mode, diff, hp); for (let i = 0; i < 60; i++) updateSurvival(g, 1 / 60); return g.player.hp; };
  ok(after('classic', 'normal') === 96, 'one prick a second at the very most');
  ok(after('kids', 'normal') === 100 && after('classic', 'creative') === 100, 'none in kids controls or Creative');
  ok(after('classic', 'normal', 1) === 1, 'it never kills');
  W.setTile(world, 100, 39, BLOCK.AIR);
  ok(dropUnsupported(world, [{ x: 100, y: 39 }]).length === 3 && !world.tiles.includes(BLOCK.CACTUS), 'cut at the foot, it all comes down');
  const made = use(worlds[4]);
  const tall = new Set();
  let by = 0;
  for (let x = 0; x < made.w; x++) {
    let h = 0;
    while (made.tiles[x + (made.surface[x] - h) * made.w] === BLOCK.CACTUS) h++;
    if (h) { tall.add(h); if (gap(made.w, x, made.w >> 1) <= 40) by++; }
  }
  ok([2, 3, 4, 5].every(h => tall.has(h)) && !by, 'two to five tall, none by the start');
}

console.log('same seed, same world; saved worlds come back');
{
  for (const [w, seed] of [[1024, 9001], [4096, 6]]) {
    const a = use(worlds.find(e => e.w === w && e.seed === seed));
    const b = await W.generateWorldAsync(seed);
    ok(a.tiles.every((t, i) => t === b.tiles[i]) && a.biome.every((t, i) => t === b.biome[i])
      && JSON.stringify(a.meta) === JSON.stringify(b.meta), `${w}/${seed}: the same, made at once or in steps`);
  }
  const world = use(worlds[0]);
  const data = JSON.parse(JSON.stringify(W.serializeWorld(world)));
  const back = W.deserializeWorld(data);
  ok(back && back.meta.land === 2 && back.tiles.every((t, i) => t === world.tiles[i]), 'saved and loaded');
  // A save from before: no `land` mark, four kinds of country, plain leaves.
  delete data.meta.land;
  const old = W.deserializeWorld(data);
  ok(old && old.meta.land === undefined && W.serializeWorld(old).meta.land === undefined
    && old.tiles.every((t, i) => t === world.tiles[i]), 'an older save loads as it was, unmarked');
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

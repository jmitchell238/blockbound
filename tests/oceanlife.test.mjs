/** What is in and on the seas: light, the wreck, chests, islands, monsters and fish (bb-836). */
import { load, ok, section, finish, BLOCK, W } from './lib/arena.mjs';

const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const { BLOCK_META, isLog, isFlora } = await load('js/content/blocks.js');
const { LOOT, RARE } = await load('js/content/loot.js');
const O = await load('js/world/ocean.js');
const L = await load('js/world/liquid.js');
const T = await load('js/world/treasure.js');
const M = await load('js/interact/meta.js');
const A = await load('js/world/additions.js');
const P = await load('js/player/index.js');
const Mobs = await load('js/entities/mobs.js');
const F = await load('js/entities/fish.js');
const { makeInput } = await load('js/input/input.js');

const wrap = (w, x) => ((x % w) + w) % w;
const gap = (w, a, b) => Math.min(wrap(w, a - b), wrap(w, b - a));
const make = (w, seed) => { S.applyWorldSize(w); return W.generateWorld(seed); };
const WORLDS = [[1024, 1], [1024, 9001], [4096, 777], [4096, 42], [8192, 3], [16384, 99]];

/** A stone box of water, `depth` deep from row 39 down, under open sky. */
function pool(depth, width = 60) {
  S.applyWorldSize(1024);
  const w = W.makeWorld(1);
  w.surface.fill(38 + depth);
  for (let x = 0; x < w.w; x++) for (let y = 39; y < 128; y++) w.tiles[W.idx(x, y)] = BLOCK.STONE;
  for (let x = 100; x < 100 + width; x++) for (let y = 39; y < 39 + depth; y++) w.tiles[W.idx(x, y)] = BLOCK.WATER;
  return w;
}
const relit = (world) => {
  const copy = { ...world, light: new Uint8Array(world.light.length) };
  W.recomputeSkyLight(copy);
  return copy;
};
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

await section('light under water', () => {
  ok(C.WATER_GLOW === 5, 'the glow is 5');
  const w = pool(30);
  W.recomputeSkyLight(w);
  const col = [];
  for (let y = 39; y < 69; y++) col.push(W.getLight(w, 120, y));
  ok(col.every((v, i) => v === Math.max(5, 14 - i)), 'a level a row, then 5 all the way down ' + col.join());
  const rows = w.light.slice();
  for (let x = 0; x < w.w; x++) W.fillSkyColumn(w, x);
  ok(same(rows, w.light), 'whole map and column by column agree');
  W.floodLightAll(w);
  ok(W.getLight(w, 120, 68) === 5 && W.getLight(w, 120, 69) >= 4, 'and after the flood, the bed under it lit');
  // Under a roof, or in a cave, water gets none of it.
  const roof = pool(30);
  for (let x = 60; x < 200; x++) roof.tiles[W.idx(x, 38)] = BLOCK.STONE;
  W.recomputeSkyLight(roof);
  W.floodLightAll(roof);
  ok(W.getLight(roof, 130, 39) === 0 && W.getLight(roof, 130, 60) === 0, 'water under a roof is dark');
  // Shade from leaves is not brightened above what reaches the water.
  const shade = pool(30);
  for (let y = 30; y < 36; y++) shade.tiles[W.idx(120, y)] = BLOCK.LEAVES;
  W.recomputeSkyLight(shade);
  ok(W.getLight(shade, 120, 50) === 3, 'light under the glow already is left as it is');
  W.fillSkyColumn(shade, 120);
  ok(W.getLight(shade, 120, 50) === 3, 'by column too');
  const lake = pool(10);
  W.recomputeSkyLight(lake);
  ok([...Array(10)].every((_, i) => W.getLight(lake, 120, 39 + i) === 14 - i), 'water ten deep is lit as it always was');
});

const worlds = [];
await section('making the worlds', () => {
  for (const [w, seed] of WORLDS) worlds.push(make(w, seed));
  ok(worlds.every(x => x.land.oceans.length), `${worlds.length} worlds`);
});
const use = (world) => { S.applyWorldSize(world.w); return world; };
const tag = (world) => `${world.w}/${world.seed}: `;

/** Cells of a sea that are not under its ship or on an island. */
const openColumns = (world, o) => {
  const out = [];
  for (let d = -o.half; d <= o.half; d++) {
    const x = wrap(world.w, o.x + d);
    if (world.surface[x] >= o.top && !(o.wreck && wrap(world.w, x - o.wreck.x) < o.wreck.wide)) out.push(x);
  }
  return out;
};

await section('open sea bed light, and agreement in whole worlds', () => {
  for (const world of worlds) {
    use(world);
    let dim = 0;
    for (const o of world.land.oceans) {
      for (const x of openColumns(world, o)) {
        const y = world.surface[x];
        if (world.tiles[W.idx(x, y)] === BLOCK.WATER && W.getLight(world, x, y) < 5) dim++;
      }
    }
    ok(!dim, tag(world) + `every open bed is 5 or more (${dim} under)`);
    const rows = relit(world);
    const cols = { ...world, light: new Uint8Array(world.light.length) };
    for (let x = 0; x < world.w; x++) W.fillSkyColumn(cols, x);
    ok(same(rows.light, cols.light), tag(world) + 'whole map and column by column agree');
  }
});

await section('relight after an edit', () => {
  const world = make(4096, 42);
  const o = world.land.oceans[0];
  const { x, y, wide } = o.wreck;
  const free = openColumns(world, o)[40];
  W.setTile(world, free, o.top + 3, BLOCK.PLATFORM);
  W.setTile(world, x + (wide >> 1), y, BLOCK.AIR);
  W.setTile(world, x + (wide >> 1), y, BLOCK.WATER);
  W.flushLight(world);
  const full = relit(world);
  W.floodLightAll(full);
  let bad = 0;
  for (const c of [free, x, x + 5, x + 10]) {
    for (let d = -6; d <= 6; d++) for (let r = 30; r < 90; r++) if (world.light[W.idx(c + d, r)] !== full.light[W.idx(c + d, r)]) bad++;
  }
  ok(!bad, `the same as lighting it all again (${bad} cells differ)`);
});

/** Cells a standing body can be in (feet and the one above), from the top of the sea. */
function swim(world, o) {
  const { w } = world;
  const open = (x, y) => {
    const t = W.getTile(world, x, y);
    return t === BLOCK.WATER || t === BLOCK.AIR || !!BLOCK_META[t].walkThrough;
  };
  const fits = (x, y) => open(x, y) && open(x, y - 1);
  const start = [wrap(w, openColumns(world, o)[20]), o.top + 1];
  const seen = new Set([start.join()]);
  const queue = [start];
  for (let k = 0; k < queue.length; k++) {
    const [x, y] = queue[k];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = wrap(w, x + dx);
      const ny = y + dy;
      if (gap(w, nx, o.x) > o.half + O.BEACH || ny < o.top - 20 || ny > o.top + o.deep || !fits(nx, ny)) continue;
      const key = nx + ',' + ny;
      if (!seen.has(key)) { seen.add(key); queue.push([nx, ny]); }
    }
  }
  return seen;
}

const chestsIn = (world, o) => Object.keys(world.meta.chests)
  .map(k => k.split(',').map(Number))
  // Not the cave chests far under the sea.
  .filter(([x, y]) => gap(world.w, x, o.x) <= o.half + O.BEACH && y <= world.surface[x]);
const inWreck = (world, o, x) => wrap(world.w, x - o.wreck.x) < o.wreck.wide;
const holds = (slots) => slots && slots.length === 16 && slots.some(Boolean);

await section('one wreck a sea, on the bed', () => {
  ok(O.WRECK.every(r => r.length === O.WRECK[0].length) && O.WRECK[0].length >= 14 && O.WRECK[0].length <= 18
    && O.WRECK.length >= 6 && O.WRECK.length <= 9, `${O.WRECK[0].length} wide, ${O.WRECK.length} high`);
  for (const world of worlds) {
    use(world);
    const { w, tiles } = world;
    for (const o of world.land.oceans) {
      const k = o.wreck;
      if (!k) { ok(false, tag(world) + 'no wreck'); continue; }
      const floor = o.top - 1 + o.deep;
      let level = k.y === floor;
      for (let d = 0; d < k.wide; d++) level = level && world.surface[wrap(w, k.x + d)] === floor;
      ok(level, tag(world) + 'on the level full-depth stretch');
      // Every block of it joins the bed through what it touches; the rest is water.
      let parts = 0;
      let other = 0;
      const joined = new Set();
      const queue = [];
      for (let d = 0; d < k.wide; d++) queue.push([d, floor + 1]);
      for (let n = 0; n < queue.length; n++) {
        const [d, y] = queue[n];
        for (const [a, b] of [[d + 1, y], [d - 1, y], [d, y + 1], [d, y - 1]]) {
          if (a < 0 || a >= k.wide || b > floor || b <= floor - k.high || joined.has(a + ',' + b)) continue;
          if (!BLOCK_META[tiles[W.idx(k.x + a, b)]].solid) continue;
          joined.add(a + ',' + b);
          queue.push([a, b]);
        }
      }
      for (let y = floor - k.high; y <= floor; y++) {
        for (let d = -1; d <= k.wide; d++) {
          const t = tiles[W.idx(k.x + d, y)];
          if (BLOCK_META[t].solid) parts++;
          else if (t !== BLOCK.WATER) other++;
        }
      }
      ok(!other && parts > 30 && joined.size === parts, tag(world) + `${parts} blocks, none loose, water all round (${other} other)`);
      const mine = chestsIn(world, o).filter(([x]) => inWreck(world, o, x));
      const good = [...LOOT[2], ...LOOT[0]].map(r => r[0]).concat('gold_ingot', RARE);
      ok(mine.length === 1 && world.meta.treasure[mine[0].join()] && holds(world.meta.chests[mine[0].join()])
        && world.meta.chests[mine[0].join()].every(s => !s || good.includes(s.id)), tag(world) + 'one chest in it, with the deepest loot');
    }
  }
});

await section('loose chests', () => {
  for (const world of worlds) {
    use(world);
    const { w, tiles, surface, meta } = world;
    for (const o of world.land.oceans) {
      const all = chestsIn(world, o);
      const loose = all.filter(([x]) => !inWreck(world, o, x));
      ok(loose.length === (w < 2048 ? 1 : 3), tag(world) + `${loose.length} loose chests`);
      const bad = loose.filter(([x, y]) => y !== surface[x] || tiles[W.idx(x, y)] !== BLOCK.CHEST
        || !BLOCK_META[tiles[W.idx(x, y + 1)]].solid || tiles[W.idx(x, y - 1)] !== BLOCK.WATER || y - o.top < 7
        || !meta.treasure[x + ',' + y] || !holds(meta.chests[x + ',' + y])
        || o.islands.some(i => gap(w, x, i.x) <= i.half) || gap(w, x, o.wreck.x + 8) < 16
        || loose.some(([a]) => a !== x && gap(w, a, x) < 16));
      ok(!bad.length, tag(world) + 'on the deep bed, apart, clear of islands and ship ' + JSON.stringify(bad));
      const seen = swim(world, o);
      ok(all.every(([x, y]) => seen.has(x + ',' + y)), tag(world) + 'every chest can be swum to from the top');
    }
  }
});

await section('the rest of the treasure is as it was', () => {
  for (const world of worlds.slice(1, 4)) {
    use(world);
    const plain = world.tiles.slice();
    const sea = (i) => Math.floor(i / world.w) <= world.surface[i % world.w]
      && world.land.oceans.some(o => gap(world.w, i % world.w, o.x) <= o.half + O.BEACH);
    for (let i = 0; i < plain.length; i++) {
      if (plain[i] === BLOCK.CHEST && sea(i)) plain[i] = BLOCK.WATER;
      else if ((plain[i] === BLOCK.CHEST && world.meta.treasure[(i % world.w) + ',' + Math.floor(i / world.w)])
        || plain[i] === BLOCK.HEART_CRYSTAL) plain[i] = BLOCK.AIR;
    }
    const again = { ...world, tiles: plain, meta: M.makeWorldMeta() };
    T.placeTreasure(again);
    const land = Object.keys(world.meta.treasure).filter(k => { const [x, y] = k.split(',').map(Number); return !sea(x + y * world.w); });
    ok(land.length === Object.keys(again.meta.chests).length
      && land.every(k => JSON.stringify(world.meta.chests[k]) === JSON.stringify(again.meta.chests[k])), tag(world) + `${land.length} chests on land`);
  }
});

await section('islands', () => {
  for (const world of worlds) {
    use(world);
    const { w, tiles, surface } = world;
    const bad = [];
    let trees = 0;
    let all = 0;
    for (const o of world.land.oceans) {
      for (const isle of o.islands) {
        all++;
        let free = 0;
        let green = 0;
        let tree = false;
        for (let d = -isle.half; d <= isle.half; d++) {
          const x = wrap(w, isle.x + d);
          const y = surface[x];
          const at = tiles[W.idx(x, y)];
          if (isLog(at)) tree = true;
          if (isFlora(at)) green++;
          if (!isLog(at) && !BLOCK_META[at].solid && !BLOCK_META[tiles[W.idx(x, y - 1)]].solid && at !== BLOCK.WATER) free++;
        }
        if (tree) trees++;
        if (!(tree || green) || free < 3) bad.push({ x: isle.x, tree, green, free });
      }
    }
    ok(!bad.length && trees === all, tag(world) + `${trees} of ${all} islands have a tree, and room to stand ${JSON.stringify(bad)}`);
  }
});

await section('the Forest Stone keeps off the seas', () => {
  for (const world of worlds) {
    use(world);
    const at = A.siteSpot(world, 'forest-stone');
    ok(at && [-1, 0, 1, 2, 3].every(d => !O.inOcean(world, at[0] + d, O.BEACH)), tag(world) + 'stone at ' + JSON.stringify(at));
  }
  // With sea everywhere there is nowhere for a site.
  S.applyWorldSize(1024);
  const flat = W.makeWorld(5);
  flat.surface.fill(38);
  for (let x = 0; x < 1024; x++) for (let y = 39; y < 100; y++) flat.tiles[W.idx(x, y)] = y === 39 ? BLOCK.DIRT : BLOCK.STONE;
  flat.land = { oceans: [{ x: 0, half: 600 }] };
  const none = A.applyAdditions(flat, A.ADDITIONS, { fresh: true });
  ok(none['forest-stone'].n === 0, 'none on a world that is all sea');
  delete flat.land;
  ok(A.applyAdditions(flat, A.ADDITIONS, { fresh: true })['forest-stone'].n === 1, 'and one where there is no land plan');
});

await section('saved and loaded, nothing lost; same seed, same world', () => {
  for (const world of [worlds[1], worlds[3]]) {
    use(world);
    const saved = JSON.stringify(W.serializeWorld(world));
    const back = W.deserializeWorld(JSON.parse(saved));
    ok(same(back.tiles, world.tiles) && JSON.stringify(back.meta.chests) === JSON.stringify(world.meta.chests)
      && JSON.stringify(back.meta.treasure) === JSON.stringify(world.meta.treasure) && JSON.stringify(W.serializeWorld(back)) === saved, tag(world) + 'round trip');
    W.floodLightAll(back);
    ok(same(back.light, world.light), tag(world) + 'and lit the same');
    const twin = make(world.w, world.seed);
    ok(same(twin.tiles, world.tiles) && JSON.stringify(twin.meta.chests) === JSON.stringify(world.meta.chests), tag(world) + 'made again alike');
  }
});

/** Runs the liquids until the queue is empty. */
function settle(world) {
  for (let i = 0; i < 900 && world._liquidQueue?.size; i++) L.tickLiquids(world, 0.2, W);
  return world._liquidQueue?.size || 0;
}

await section('water stays put, and mining the wreck lets it in', () => {
  for (const [width, seed] of [[1024, 9001], [4096, 42]]) {
    const world = make(width, seed);
    ok(!world._liquidQueue?.size, tag(world) + 'no liquid waiting in a new world');
    const o = world.land.oceans[0];
    const k = o.wreck;
    const before = world.tiles.slice();
    for (let y = k.y - k.high; y <= k.y + 1; y++) for (let d = -1; d <= k.wide; d++) L.scheduleCell(world, wrap(world.w, k.x + d), y);
    ok(!settle(world) && same(world.tiles, before), tag(world) + 'woken, it changes nothing');
    const parts = [];
    for (let y = k.y - k.high; y <= k.y; y++) {
      for (let d = 0; d < k.wide; d++) if (BLOCK_META[world.tiles[W.idx(k.x + d, y)]].solid) parts.push([wrap(world.w, k.x + d), y]);
    }
    let dry = 0;
    let lost = 0;
    let waiting = 0;
    const wet = [];
    for (let i = 0; i < world.tiles.length; i++) if (world.tiles[i] === BLOCK.WATER) wet.push(i);
    // One after another, chest and all, until the whole ship is gone.
    for (const [x, y] of parts) {
      W.setTile(world, x, y, BLOCK.AIR);
      waiting += settle(world);
      if (W.getTile(world, x, y) !== BLOCK.WATER) dry++;
    }
    for (const i of wet) if (world.tiles[i] !== BLOCK.WATER) lost++;
    const air = parts.filter(([x, y]) => W.getTile(world, x, y) !== BLOCK.WATER).length;
    ok(!waiting && !lost && !air, tag(world) + `${parts.length} pieces mined, ${air} left dry, ${lost} drained (${dry} dry for a time)`);
  }
});

/** Swims him about with `keys(player)` until `done`; false when it takes too long. */
function drive(world, player, keys, done, secs = 25) {
  const input = makeInput();
  for (let t = 0; t < secs; t += 0.02) {
    if (done(player)) return true;
    Object.assign(input, { left: false, right: false, jump: false }, keys(player));
    P.updatePlayer(player, world, input, 0.02);
  }
  return false;
}

await section('a swimmer gets in to the chest and out again', () => {
  for (const world of worlds) {
    use(world);
    for (const o of world.land.oceans) {
      const k = o.wreck;
      const [cx, cy] = chestsIn(world, o).find(([x]) => inWreck(world, o, x));
      const col = wrap(world.w, cx - k.x);
      const mirror = col !== O.WRECK[O.WRECK.length - 2].indexOf('C');
      const way = mirror ? -1 : 1;
      const at = (c) => wrap(world.w, k.x + (mirror ? k.wide - 1 - c : c)) + 0.5;
      const atChest = (p) => Math.abs(p.x - (cx + 0.5)) < 0.3 && p.y > cy - 0.2 && p.y <= cy + 1.05;
      const top = (p) => p.y - p.h * 0.5 < o.top + 1;
      const toward = (x) => (p) => (Math.abs(p.x - x) < 0.15 ? {} : p.x < x ? { right: true } : { left: true });

      // In by the broken bow, along the sand.
      let p = P.makePlayer(0, 0);
      p.x = at(0) - way * 2;
      p.y = k.y + 0.99;
      const inBow = drive(world, p, toward(cx + 0.5), atChest);
      ok(inBow, tag(world) + `in through the broken bow (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
      const outBow = drive(world, p, toward(at(0) - way * 3), q => Math.abs(q.x - (at(0) - way * 3)) < 0.3)
        && drive(world, p, () => ({ jump: true }), top);
      ok(outBow, tag(world) + 'back out and up to the air');

      // Or sinking down to it from high above the bow.
      p = P.makePlayer(0, 0);
      p.x = at(0) - way * 1.5;
      p.y = k.y - k.high - 4;
      const down = drive(world, p, () => ({}), q => q.onGround && q.y >= k.y - 0.1) && drive(world, p, toward(cx + 0.5), atChest);
      ok(down, tag(world) + `down past the deck and in (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
    }
  }
});

/** Lets monsters spawn round a player at (x, y) and returns every one that did. */
function nights(world, x, y, turns = 4000) {
  const ents = Mobs.makeEntityState();
  const player = P.makePlayer(x, y);
  player.y = y;
  const out = [];
  for (let i = 0; i < turns; i++) {
    Mobs.updateHostiles(ents, world, player, 8, 0, {}, {});
    for (const h of ents.hostiles) out.push({ x: Math.floor(h.x), y: Math.round(h.y) });
    ents.hostiles.length = 0;
  }
  return out;
}

await section('no monsters in the water', () => {
  const world = make(4096, 42);
  const o = world.land.oceans[0];
  const x = openColumns(world, o)[30];
  const sea = nights(world, x, world.surface[x] + 1);
  const wet = (w, h) => [1, 2].some(d => W.getTile(w, h.x, h.y - d) === BLOCK.WATER);
  ok(!sea.some(h => wet(world, h)), `none on a sea bed (${sea.filter(h => wet(world, h)).length} wet of ${sea.length})`);
  for (const depth of [1, 4]) {
    const lake = pool(depth);
    const got = nights(lake, 130, 39 + depth);
    ok(!got.some(h => wet(lake, h)) && got.length === 0, `none in a lake ${depth} deep (${got.length})`);
  }
  const dry = pool(1, 0);
  dry.surface.fill(38);
  ok(nights(dry, 130, 39).length > 100, 'and they still come on dry land');
});

await section('more fish in deep water', () => {
  ok(F.FISH_CAP === 6 && F.DEEP_CAP === 14, 'caps 6 and 14');
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const most = (depth) => {
    const world = pool(depth, 80);
    const ents = { fish: [] };
    const player = { x: 140, y: 40 };
    let top = 0;
    for (let i = 0; i < 3000; i++) {
      F.updateFish(ents, world, player, 0.5, rand);
      top = Math.max(top, ents.fish.length);
    }
    return top;
  };
  const deep = most(20);
  ok(deep === 14, `water 20 deep: ${deep}`);
  ok(most(8) > 6, 'water 8 deep has more than 6');
  ok(most(7) === 6, 'water 7 deep has 6');
  const small = pool(20, 3);
  const ents = { fish: [] };
  for (let i = 0; i < 2000; i++) F.updateFish(ents, small, { x: 101, y: 40 }, 0.5, rand);
  ok(ents.fish.length <= 14 && ents.fish.every(f => ents.fish.filter(g => Math.abs(g.x - f.x) < 1 && Math.abs(g.y - f.y) < 1).length <= 3),
    `a narrow pool is not a soup (${ents.fish.length})`);
});

if (process.argv.includes('--draw')) {
  const world = use(worlds[3]);
  const o = world.land.oceans[0];
  const glyph = (t) => (t === BLOCK.WATER ? '~' : t === BLOCK.PLANKS ? '#' : t === BLOCK.WOOD ? 'H'
    : t === BLOCK.PLATFORM ? '=' : t === BLOCK.CHEST ? 'C' : t === BLOCK.SAND ? '.' : ':');
  for (let y = o.wreck.y - 9; y <= o.wreck.y + 1; y++) {
    let line = '';
    for (let d = -3; d < o.wreck.wide + 3; d++) line += glyph(W.getTile(world, o.wreck.x + d, y));
    console.log(line);
  }
}

finish('ocean life');

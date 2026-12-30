/** Oceans in new worlds: the shape over many seeds, then whole worlds (bb-836). */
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
const { BLOCK, BLOCK_META, BAMBOO_BIOME, isLog } = await load('js/content/blocks.js');
const { planLand } = await load('js/world/land.js');
const { makeRng } = await load('js/core/rng.js');
const O = await load('js/world/ocean.js');

const gap = (w, a, b) => { const d = Math.abs(a - b) % w; return Math.min(d, w - d); };
const wrap = (w, x) => ((x % w) + w) % w;
const COUNT = { 1024: 1, 4096: 1, 8192: 2, 16384: 4 };

/** What is wrong with the planned land of one world, as a list of words. */
function faults(world) {
  const { w, surface, biome, land } = world;
  const bad = [];
  const spawn = w >> 1;
  const tour = w < 2048;
  const list = land.oceans || [];
  if (list.length !== COUNT[w]) return [`${list.length} seas`];
  const shore = Math.min(...list.map(o => gap(w, o.x, spawn) - o.half));
  if (shore < (tour ? 120 : 300) || shore > (tour ? 250 : 500)) bad.push('shore ' + shore);
  for (let x = 0; x < w; x++) if (Math.abs(surface[x] - surface[(x + 1) % w]) > 1) { bad.push('steep ' + x); break; }
  for (let d = -40; d <= 40; d++) if (land.water[spawn + d]) { bad.push('wet start'); break; }
  for (const [i, o] of list.entries()) {
    const width = 2 * o.half + 1;
    if (tour ? width < 130 || width > 170 : width < 270 || width > 330) bad.push('width ' + width);
    const islands = o.islands.length;
    if (tour ? islands !== 1 : islands < 2 || islands > 3) bad.push('islands ' + islands);
    let most = 0;
    let run = 0;
    let longest = 0;
    for (let d = -o.half - O.BEACH; d <= o.half + O.BEACH; d++) {
      const x = wrap(w, o.x + d);
      const down = surface[x] - o.top + 1;
      most = Math.max(most, down);
      run = down >= o.deep - 2 ? run + 1 : 0;
      longest = Math.max(longest, run);
      const inWater = Math.abs(d) <= o.half && surface[x] >= o.top;
      if (land.water[x] !== (inWater ? o.top : 0)) { bad.push('water ' + d); break; }
      if (Math.abs(d) > o.half && surface[x] !== o.top - 1) { bad.push('beach ' + d); break; }
      // The first 12 columns of a beach fall one row in two.
      const e = o.half - Math.abs(d);
      if (e >= 0 && e < 12 && down !== (e >> 1) + 1) { bad.push(`slope ${e}: ${down}`); break; }
      if (biome[x] === BAMBOO_BIOME) { bad.push('bamboo'); break; }
    }
    if (o.deep < 30 || o.deep > 40 || most !== o.deep) bad.push(`deep ${most} of ${o.deep}`);
    if (longest < 20) bad.push('deep stretch ' + longest);
    for (const isle of o.islands) {
      for (let d = -isle.half; d <= isle.half; d++) {
        const x = wrap(w, isle.x + d);
        if (surface[x] >= o.top || land.water[x] || !O.inOcean(world, x)) { bad.push('island under'); break; }
      }
    }
    const near = (x, half, pad = 0) => gap(w, o.x, x) <= o.half + O.BEACH + half + pad;
    if (land.features.some(f => near(f.x, f.half, -1))) bad.push('mountain or valley');
    if (land.regions.some(r => near(r.x, r.half))) bad.push('bamboo region');
    if (land.lakes.some(l => near(l.x, l.half))) bad.push('lake');
    if (list.some((p, j) => j !== i && gap(w, p.x, o.x) <= p.half + o.half + 2 * O.BEACH)) bad.push('seas touch');
  }
  if (!land.features.some(f => f.rise > 0)) bad.push('no mountain');
  if (!land.features.some(f => f.rise < 0)) bad.push('no valley');
  if (land.lakes.length < 2) bad.push('lakes ' + land.lakes.length);
  return bad;
}

console.log('the plan, over many seeds');
for (const [w, seeds] of [[1024, 200], [4096, 100], [8192, 20], [16384, 10]]) {
  S.applyWorldSize(w);
  const short = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const world = W.makeWorld(seed);
    world.land = planLand(world);
    const bad = faults(world);
    if (bad.length) short.push([seed, ...bad.slice(0, 3)]);
  }
  ok(!short.length, `${w}: ${seeds} seeds, ${short.length} wrong ${JSON.stringify(short.slice(0, 4))}`);
}
// Seas are placed from the start, half a world from the seam, so one is laid
// across it by hand.
{
  const w = 4096;
  const [sea] = O.planOceans(w, makeRng(7), () => false);
  sea.x = 3;
  sea.islands = [];
  const world = { w, surface: new Int16Array(w).fill(C.SURFACE_Y), land: { oceans: [sea] } };
  const water = new Int16Array(w);
  O.layOceans(world, [sea], water);
  let steep = 0;
  for (let x = 0; x < w; x++) if (Math.abs(world.surface[x] - world.surface[(x + 1) % w]) > 1) steep++;
  ok(!steep && water[w - 20] === sea.top && water[30] === sea.top && O.inOcean(world, w - 20) && O.inOcean(world, -20),
    'a sea across the world seam is one sea');
}

const make = (w, seed) => { S.applyWorldSize(w); return W.generateWorld(seed); };
const WORLDS = [[1024, 1], [1024, 9001], [4096, 777], [4096, 5], [4096, 42], [8192, 3], [16384, 99]];

console.log('whole worlds');
for (const [width, seed] of WORLDS) {
  const world = make(width, seed);
  const { w, tiles, surface, biome, land, meta } = world;
  const tag = `${w}/${seed}: `;
  const bad = faults(world).filter(b => b !== 'bamboo');
  ok(!bad.length, tag + 'the plan holds in the finished world ' + JSON.stringify(bad.slice(0, 4)));
  if (!land.oceans) continue;

  let leaks = 0;
  for (let y = 1; y < C.WORLD_H - 1; y++) {
    for (let x = 0; x < w; x++) {
      const i = x + y * w;
      if (tiles[i] !== BLOCK.WATER) continue;
      if ([tiles[y * w + (x + 1) % w], tiles[y * w + (x + w - 1) % w], tiles[i + w]].includes(BLOCK.AIR)) leaks++;
    }
  }
  ok(!leaks, tag + `no water with air beside or under it (${leaks})`);

  const zone = (x) => O.inOcean(world, x, O.BEACH);
  const inShip = (x, y) => land.oceans.some(({ wreck: s }) => s && wrap(w, x - s.x) < s.wide && y <= s.y && y > s.y - s.high);
  // The sea's own chests: in the ship, or lying on the bed.
  const sunk = Object.keys(meta.chests).filter((k) => {
    const [x, y] = k.split(',').map(Number);
    return O.inOcean(world, x) && (inShip(x, y) || y === surface[x]);
  });
  const own = land.oceans.length * (1 + (w < 2048 ? 1 : 3));
  ok(sunk.length === own, tag + `${sunk.length} of ${own} chests under the sea`);
  let hollow = 0;
  let grown = 0;
  let wetSea = 0;
  for (let x = 0; x < w; x++) {
    if (!zone(x)) continue;
    for (let d = 1; d <= 10; d++) if (!BLOCK_META[tiles[x + (surface[x] + d) * w]].solid) hollow++;
    for (let y = 0; y <= surface[x]; y++) {
      // The sunken ship's timber, and the tree in the middle of an island, belong there.
      if (inShip(x, y) || land.oceans.some(o => o.islands.some(i => gap(w, x, i.x) <= 2))) continue;
      if (isLog(tiles[x + y * w]) || tiles[x + y * w] === BLOCK.CACTUS) grown++;
    }
    for (let y = 0; y < C.WORLD_H; y++) if (tiles[x + y * w] === BLOCK.WATER && y <= surface[x]) wetSea++;
  }
  ok(!hollow, tag + `solid ground for ten rows under the bed and beaches (${hollow})`);
  ok(!grown, tag + `no tree or cactus in a sea or on its beaches (${grown})`);
  ok(wetSea > 1500, tag + `${wetSea} blocks of sea`);

  let isles = 0;
  for (const o of land.oceans) {
    for (const i of o.islands) {
      const top = surface[i.x];
      if (top < o.top - 1 && BLOCK_META[tiles[i.x + (top + 1) * w]].solid && tiles[i.x + top * w] !== BLOCK.WATER
        && tiles[i.x + (top + 1) * w] === BLOCK.GRASS) isles++;
    }
  }
  const all = land.oceans.reduce((n, o) => n + o.islands.length, 0);
  ok(isles === all, tag + `${isles} of ${all} islands stand above water with green on top`);

  const hits = (x, half) => { for (let d = -half; d <= half; d++) if (zone(wrap(w, x + d))) return true; return false; };
  const inside = [
    ...(meta.villages || []).filter(v => hits(v.x + (v.w >> 1), v.w >> 1)).map(v => 'village ' + v.name),
    ...land.caverns.filter(c => hits(c.x, c.rx + 3)).map(c => 'cavern ' + c.x),
    ...land.pools.filter(p => hits(p.x, p.half)).map(p => 'pool ' + p.x),
    ...land.mouths.filter(m => hits(m.x + m.dir * 36, 36)).map(m => 'mouth ' + m.x),
    ...Object.keys(meta.chests).filter((k) => {
      if (sunk.includes(k)) return false;
      const [x, y] = k.split(',').map(Number);
      return [-1, 0, 1].some(d => tiles[wrap(w, x + d) + y * w] === BLOCK.WATER) || tiles[x + (y - 1) * w] === BLOCK.WATER;
    }).map(k => 'wet chest ' + k),
  ];
  ok(!inside.length, tag + 'nothing forbidden in a sea ' + JSON.stringify(inside.slice(0, 4)));
  ok(land.mouths.length >= 3 && land.caverns.length >= 2 && land.pools.length >= 1,
    tag + `${land.mouths.length} mouths, ${land.caverns.length} caverns, ${land.pools.length} pools`);
  ok(!biome.some((b, x) => b === BAMBOO_BIOME && zone(x)), tag + 'no Bamboo Forest in a sea');
}

console.log('saved and opened again');
{
  const { serializeMeta, deserializeMeta } = await load('js/interact/meta.js');
  const { inSeaWater } = await load('js/render/waterCells.js');
  const B = await load('js/save/backup.js');
  const asked = (world) => {
    const out = [];
    const get = (x, y) => W.getTile(world, W.wrapX(x), y);
    for (let x = 0; x < world.w; x++) {
      for (const pad of [0, 1, O.BEACH]) out.push(O.inOcean(world, x, pad));
      for (let y = O.SEA_TOP - 1; y <= world.surface[x] + 1; y++) out.push(inSeaWater(world, get, x, y));
    }
    return out.join();
  };
  for (const [w, seed] of [[1024, 9001], [4096, 42], [8192, 3]]) {
    const made = make(w, seed);
    const want = asked(made);
    const text = JSON.stringify(W.serializeWorld(made));
    const back = W.deserializeWorld(JSON.parse(text));
    ok(!back.land && asked(back) === want && want.includes('true'), `${w}/${seed}: every column answers as before`);
    ok(back.light.every((v, i) => v === made.light[i]), `${w}/${seed}: and is lit as before`);
    // Through a backup file's check and opening.
    const kept = B.checkSave(JSON.stringify({ world: JSON.parse(text), timeOfDay: 0.5 }));
    B.proveOpens(kept.data);
    ok(JSON.stringify(kept.data.world.meta.seas) === JSON.stringify(made.meta.seas), `${w}/${seed}: a backup keeps them`);
  }
  S.applyWorldSize(1024);
  const old = JSON.parse(JSON.stringify(W.serializeWorld(W.generateWorld(9001))));
  delete old.meta.seas;
  const opened = W.deserializeWorld(old);
  let any = false;
  for (let x = 0; x < opened.w; x++) if (O.inOcean(opened, x, O.BEACH)) any = true;
  ok(opened && !any && W.serializeWorld(opened).meta.seas === undefined, 'a save without them loads, has no sea, and gains none');
  for (const odd of ['sea', 7, {}, [], [[1]], [[-1, 5]], [[5, 0]], [[5, 1e9]], [['5', '80']], [null], [[1.5, 80]]]) {
    const meta = deserializeMeta({ seas: odd });
    if (meta.seas !== undefined || serializeMeta(meta).seas !== undefined) ok(false, 'ignored: ' + JSON.stringify(odd));
  }
  ok(JSON.stringify(deserializeMeta({ seas: [[768, 79], [9, -1]] }).seas) === '[[768,79]]', 'an odd value is ignored, a good one kept');
}

console.log('same seed, same world');
for (const [w, seed] of [[1024, 9001], [4096, 42]]) {
  const a = make(w, seed);
  const b = make(w, seed);
  ok(a.tiles.every((t, i) => t === b.tiles[i]) && JSON.stringify(a.land.oceans) === JSON.stringify(b.land.oceans), `${w}/${seed}`);
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

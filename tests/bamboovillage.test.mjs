/** Bamboo Forest villages: their own buildings and people, over many seeds and every world size. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, BAMBOO_BIOME } = B;
const { WALL, WALL_TYPES } = await load('js/content/walls.js');
const { RECIPES } = await load('js/content/recipes.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { itemName } = await load('js/content/items.js');
const { dropUnsupported } = await load('js/interact/decor.js');
const H = await load('js/world/house.js');
const V = await load('js/world/villages.js');
const E = await load('js/content/eastFolk.js');
const F = await load('js/interact/villagers.js');
const { everyTrade } = await load('js/content/villagers.js');
const { updatePlayer, makePlayer } = await load('js/player/index.js');
const { DECOR_PAINTERS } = await load('js/render/decorArt.js');
const { drawShape } = await load('js/render/shapeArt.js');

const NEW_IDS = Array.from({ length: 16 }, (_, i) => 144 + i);
const MIRRORS = [BLOCK.JADE_ROOF_L, BLOCK.SLATE_ROOF_L];

console.log('\nthe new pieces');
{
  const cat = creativeCatalog();
  const made = new Set(RECIPES.map(r => r.out[0]));
  const bad = [];
  for (const id of NEW_IDS) {
    const m = BLOCK_META[id];
    if (!m || !m.name || !m.color || !(m.mine < 10) || m.drops == null) bad.push(id + ' meta');
    else if (!MIRRORS.includes(id) && (m.drops !== id || !made.has(id) || !cat.includes(id) || itemName(id) !== m.name)) bad.push(m.name);
    else if (MIRRORS.includes(id) && (cat.includes(id) || m.drops === id)) bad.push(m.name + ' mirrored');
    if (m && !m.shape && !DECOR_PAINTERS[id]) bad.push(m.name + ' picture');
  }
  ok(!bad.length, 'ids 144-159 break, drop, craft, show in Creative and have a picture ' + bad.join(', '));
  ok(B.faced(BLOCK.JADE_ROOF, -1) === BLOCK.JADE_ROOF_L && B.faced(BLOCK.SLATE_ROOF, -1) === BLOCK.SLATE_ROOF_L
    && B.faced(BLOCK.JADE_ROOF, 1) === BLOCK.JADE_ROOF && B.faced(BLOCK.SLOPE_WOOD, -1) === BLOCK.SLOPE_WOOD_L, 'roof slopes face the way he faces');
  ok(W.isLightTransparent(BLOCK.PAPER_SCREEN) && !W.lightBlocksPropagation(BLOCK.PAPER_SCREEN), 'light comes through a paper screen');
  ok(W.emitLight(BLOCK.PAPER_LANTERN) > 8 && W.emitLight(BLOCK.STONE_LANTERN) > 5, 'both lanterns give light');
  ok([WALL.PLASTER, WALL.SCREEN, WALL.TIMBER, WALL.MOON].every(k => WALL_TYPES[k] && made.has(WALL_TYPES[k].item)), 'the new back walls can be made');
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { calls.push(k); }), set: (t, k, v) => { t[k] = v; return true; } });
  let err = '';
  for (const id of NEW_IDS) {
    for (const held of [null, () => true, () => false]) {
      try {
        if (BLOCK_META[id].shape) drawShape(ctx, id, 0, 0, 32, 32, 0, 0, held);
        else for (const v of [0, 16, 17, 19, 31]) DECOR_PAINTERS[id](ctx, v);
      } catch (e) { err = id + ' ' + e.message; }
    }
  }
  ok(!err && calls.length > 500, 'all of them draw ' + err);
}

// [width, how many seeds]
const SIZES = [[1024, 14], [4096, 10], [8192, 4], [16384, 3]];
const tally = { worlds: 0, none: [], wrongStyle: [], people: [], houses: 0, badHouse: [], fell: [], walk: [], floating: [], parts: [] };
let sample = null;
for (const [w, n] of SIZES) {
  for (let k = 0; k < n; k++) {
    const seed = 1000 + k * 37 + w;
    S.applyWorldSize(w);
    const world = W.generateWorld(seed);
    const tag = w + '/' + seed;
    tally.worlds++;
    const all = world.meta.villages || [];
    const east = all.filter(v => v.style === 'bamboo');
    if (!east.length) tally.none.push(tag);
    for (const v of all) {
      const inBamboo = world.biome[v.cx] === BAMBOO_BIOME;
      const has = (ids) => {
        for (let i = 0; i < v.w; i++) for (let y = 0; y < v.g; y++) if (ids.includes(W.getTile(world, W.wrapX(v.x + i), y))) return true;
        return false;
      };
      if (inBamboo !== (v.style === 'bamboo') || (v.style !== 'bamboo' && has(NEW_IDS))) tally.wrongStyle.push(tag + ' ' + v.name);
    }
    for (const v of east) {
      sample ||= { world, v, w };
      const at = `${tag} ${v.name}`;
      const names = new Set(v.folk.map(f => f.name));
      if (names.size !== v.folk.length || !v.folk.every(f => E.EAST_NAMES.includes(f.name) && E.EAST_LOOKS[f.wear])
        || new Set(v.folk.map(f => f.wear)).size !== v.folk.length || !E.eastVillageNames().includes(v.name)) tally.people.push(at);
      for (const f of v.folk) {
        tally.houses++;
        const r = H.checkHouse(world, f.sx, f.sy);
        if (!r.ok) tally.badHouse.push(at + ' ' + H.firstNeed(r));
      }
      // What each part of a village should hold.
      const count = new Map();
      const cells = [];
      for (let i = 0; i < v.w; i++) {
        for (let y = v.g - 14; y <= v.g + 2; y++) {
          const id = W.getTile(world, W.wrapX(v.x + i), y);
          count.set(id, (count.get(id) || 0) + 1);
          cells.push({ x: W.wrapX(v.x + i), y });
        }
      }
      const c = (id) => count.get(id) || 0;
      const miss = [
        c(BLOCK.JADE_EAVE) + c(BLOCK.SLATE_EAVE) >= 8 || 'eaves',
        c(BLOCK.ROOF_RIDGE) > 8 || 'ridges',
        c(BLOCK.RED_BRIDGE) >= 4 && c(BLOCK.WATER) >= 8 || 'pond and bridge',
        !!(c(BLOCK.GARDEN_TREE) && c(BLOCK.BLOSSOM_LEAVES)) || 'blossom tree',
        !!(c(BLOCK.STONE_LANTERN) && c(BLOCK.BAMBOO)) || 'stone lantern and bamboo',
        !!(c(BLOCK.PAPER_LANTERN) >= 8 && c(BLOCK.PLASTER) && c(BLOCK.PAPER_SCREEN)) || 'lanterns and walls',
      ].filter(q => q !== true);
      // A gate at each way in: two posts with a roof over the street.
      for (const from of [-v.half, v.half - 5]) {
        const gx = (i) => W.wrapX(v.cx + from + i);
        const gate = (i0) => [1, 4].every(i => W.getTile(world, gx(i0 + i), v.g - 1) === BLOCK.RED_POST)
          && BLOCK_META[W.getTile(world, gx(i0 + 2), v.g - 4)].roof;
        if (![-2, -1, 0, 1, 2].some(gate)) miss.push('gate');
      }
      // The tall house: a roof well above the others, with a second roof under it.
      let tall = false;
      for (let i = 0; i < v.w; i++) {
        const roofs = [];
        for (let y = v.g - 14; y < v.g; y++) {
          const id = W.getTile(world, W.wrapX(v.x + i), y);
          if (BLOCK_META[id].roof) roofs.push(y);
        }
        if (roofs.length && v.g - roofs[0] >= 10 && roofs[roofs.length - 1] - roofs[0] >= 4) tall = true;
      }
      if (!tall) miss.push('two-tier house');
      if (miss.length) tally.parts.push(at + ': ' + miss);
      // Nothing comes loose when something beside it is dug.
      const copy = { ...world, tiles: world.tiles.slice() };
      const fell = dropUnsupported(copy, cells);
      if (fell.length) tally.fell.push(at + ' ' + fell.slice(0, 3).map(q => BLOCK_META[W.getTile(world, q.x, q.y)].name));
      // Nothing hangs in the air: all of it joins the ground.
      const seen = new Set();
      const queue = [];
      const solid = (i, y) => { const x = W.wrapX(v.x + i); return W.getTile(world, x, y) !== BLOCK.AIR || W.getWall(world, x, y); };
      for (let i = 0; i < v.w; i++) queue.push([i, v.g + 8]);
      for (let q = 0; q < queue.length; q++) {
        const [i, y] = queue[q];
        for (const [a, b] of [[i + 1, y], [i - 1, y], [i, y + 1], [i, y - 1]]) {
          if (a < 0 || a >= v.w || b < v.g - 16 || b > v.g + 8 || seen.has(a + ',' + b) || !solid(a, b)) continue;
          seen.add(a + ',' + b);
          queue.push([a, b]);
        }
      }
      for (let i = 4; i < v.w - 4; i++) {
        for (let y = v.g - 14; y <= v.g; y++) if (solid(i, y) && !seen.has(i + ',' + y)) tally.floating.push(at);
      }
      // His own legs take him from one end to the other, no jumping.
      for (const dir of [1, -1]) {
        const p = makePlayer(W.wrapX(v.cx - dir * (v.half + 1)) + 0.5, v.g);
        const input = { left: dir < 0, right: dir > 0, up: false, down: false, jump: false, stickX: 0, stickY: 0 };
        let best = 0;
        for (let t = 0; t < 1500 && best < v.half * 2; t++) {
          updatePlayer(p, world, input, 1 / 30, 1);
          best = Math.max(best, W.wrapDeltaX(W.wrapX(v.cx - dir * (v.half + 1)) + 0.5, p.x) * dir);
        }
        if (best < v.half * 2) tally.walk.push(`${at} stopped ${Math.round(best)} of ${v.half * 2} going ${dir}`);
      }
    }
  }
}

const none = (list, m) => ok(!list.length, m + (list.length ? ': ' + [...new Set(list)].slice(0, 5).join('; ') : ''));
console.log('\nover ' + tally.worlds + ' new worlds');
none(tally.none, 'every one has a Bamboo Forest village');
none(tally.wrongStyle, 'villages in the bamboo are built this way and no others are');
none(tally.people, 'their people have their own names, faces and clothes');
none(tally.badHouse, tally.houses + ' houses are all good to live in');
none(tally.parts, 'gates, pond, bridge, tree, lanterns, eaves and a two-tier house');
none(tally.floating, 'nothing floats');
none(tally.fell, 'nothing falls down by itself');
none(tally.walk, 'he can walk through from end to end without jumping');

console.log('\nsaving and trading');
{
  const { world, v, w } = sample;
  S.applyWorldSize(w);
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  const u = back.meta.villages.find(q => q.name === v.name);
  ok(u.style === 'bamboo' && u.folk.every((f, i) => f.wear === v.folk[i].wear && f.name === v.folk[i].name), 'style, clothes and names are saved');
  ok(back.walls.every((k, i) => k === world.walls[i]) && back.tiles.every((t, i) => t === world.tiles[i]), 'so is every block and back wall');
  const old = V.packVillages([{ name: 'Old', cx: 5, g: 40, folk: [{ kind: 'farmer', sx: 1, sy: 2, name: 'Ivy' }] }]);
  ok(!('style' in old[0]) && !('wear' in old[0].folk[0]) && F.tradesOf(old[0].folk[0]).length === 4 && F.tradesOf(old[0].folk[0])[0].give[0] === 'apple',
    'an older village is written back as it was');
  const good = (t) => [t.give, t.get].every(([id, n]) => n > 0 && itemName(id) !== String(id));
  const size = { farmer: 4, miner: 3, baker: 3, builder: 4 };
  ok(Object.entries(E.EAST_TRADES).every(([k, list]) => list.length === size[k] && everyTrade(list).every(good)), 'their trades are real things');
  const all = Object.values(E.EAST_TRADES).flatMap(everyTrade).flatMap(t => [t.give[0], t.get[0]]);
  const within = [0, 1, 2].flatMap(d => ['farmer', 'builder'].map(kind => F.tradesOf({ kind, wear: 0 }, d)[3].get[0]));
  ok(['pine', 'birch', 'maple', 'spruce', 'palm', 'cherry'].every(w => within.includes('sapling_' + w)),
    'the farmer and builder offer all six saplings within three days');
  ok(all.includes(BLOCK.BAMBOO) && all.includes(BLOCK.PAPER_LANTERN), 'bamboo and lanterns among them');
}

process.exit(failed ? 1 : 0);

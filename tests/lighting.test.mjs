/** Lamp light: how it fades and mixes, the night floor, the two new lamps, and rules light left alone. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK, BLOCK_META } = await load('js/content/blocks.js');
const M = await load('js/interact/meta.js');
const D = await load('js/interact/decor.js');
const P = await load('js/player/index.js');
const L = await load('js/render/lampLight.js');
const { RECIPES } = await load('js/content/recipes.js');
const { recipeUnlocked } = await load('js/interact/unlocks.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { FURNITURE_IDS } = await load('js/render/furniture.js');

S.applyWorldSize(1024);
const FLOOR = 60;

console.log('Falloff and color');
{
  const f = (d) => L.falloff(d * d, 8);
  ok(f(0) === 1 && f(8) === 0 && f(12) === 0, 'full at the lamp, nothing past its reach');
  ok([1, 2, 3, 4, 5, 6, 7].every(d => f(d) < f(d - 1) && f(d) > f(d + 1)), 'fades all the way, no step up');
  ok(f(0) - f(0.5) < 0.02 && f(7.5) < 0.02, 'soft at both ends');

  const at = (lamps, x, gate) => {
    const F = L.fillLampField(L.makeLampField(30, 3), lamps, 0, 0, 1, gate);
    const t = 30 + x;
    return { s: F.strength[t], rgb: [F.r[t], F.g[t], F.b[t]] };
  };
  const torch = { x: 5.5, y: 1.5, id: BLOCK.TORCH };
  const portal = { x: 11.5, y: 1.5, id: BLOCK.PORTAL };
  ok(at([torch], 5).s > at([torch], 8).s && at([torch], 8).s > at([torch], 11).s && at([torch], 20).s === 0, 'strength follows the distance');
  const two = at([torch, { ...torch, x: 7.5 }], 6).s;
  ok(two > at([torch], 6).s && two <= 1, 'two lamps are brighter than one and never past full');
  const mix = at([torch, portal, portal, portal, portal, portal, portal], 8).rgb;
  ok(Math.abs(Math.max(...mix) - 255) < 0.01 && mix[0] > 160 && mix[2] > 60, 'orange and violet mix to a bright color, not mud');
  ok(at([torch], 5, () => 0).s === 0, 'where the rules let no light in, no lamp shows');
  const red = (id) => { const c = L.LAMPS[id].rgb; return c[0] > c[1] * 1.5 && c[0] > c[2] * 1.5; };
  ok(red(BLOCK.MAGMA) && red(BLOCK.FURNACE) && L.HELMET.rgb[2] > L.HELMET.rgb[0], 'magma and furnace red, helmet cool');
}

console.log('Night floor');
ok(L.nightShade(0, false) === L.NIGHT_FLOOR && L.NIGHT_FLOOR >= 0.25, 'an unlit corner can still be seen');
ok(L.nightShade(0, true) > L.nightShade(0, false), 'a little higher in Kids mode');
ok(L.nightShade(1, false) > 0.9 && L.nightShade(5, false) <= 1 && L.nightShade(-1, false) === L.NIGHT_FLOOR, 'bright by a lamp, kept in range');

/** A stone floor with open sky above, around column 100. */
function room() {
  const world = W.makeWorld(7);
  world.meta = M.makeWorldMeta();
  world.surface.fill(FLOOR);
  for (let x = 70; x <= 130; x++) {
    for (let y = 1; y < FLOOR + 8; y++) {
      W.setTile(world, x, y, y >= FLOOR ? BLOCK.STONE : BLOCK.AIR, { silent: true });
      W.setWall(world, x, y, 0);
    }
  }
  return world;
}

console.log('Wall Lamp and Candle');
{
  const ids = [BLOCK.WALL_LAMP, BLOCK.CANDLE];
  ok(ids.join() === '96,97', 'ids 96 and 97');
  ok(ids.every(id => BLOCK_META[id].drops === id && BLOCK_META[id].light > 0 && L.LAMPS[id]
    && FURNITURE_IDS.includes(id) && creativeGroup(id) === 'decor' && itemInfo(id)), 'light, picture, group and info');
  ok(ids.every(id => recipeUnlocked(RECIPES.find(r => r.out[0] === id), { [BLOCK.TORCH]: 1 })), 'a torch unlocks both recipes');

  const world = room();
  const y = FLOOR - 4;
  ok(!D.decorSupported(world, BLOCK.WALL_LAMP, 90, y) && !D.decorSupported(world, BLOCK.CANDLE, 90, y), 'neither floats');
  W.setWall(world, 90, y, 1);
  ok(D.decorSupported(world, BLOCK.WALL_LAMP, 90, y), 'a Wall Lamp hangs on a back wall');
  W.setTile(world, 95, y, BLOCK.STONE);
  ok(D.decorSupported(world, BLOCK.WALL_LAMP, 96, y), 'or on a wall beside it');
  W.setTile(world, 100, y + 1, BLOCK.SHELF);
  ok(D.decorSupported(world, BLOCK.CANDLE, 100, y), 'a Candle stands on a shelf');
  W.setTile(world, 101, y + 1, BLOCK.TABLE);
  ok(D.decorSupported(world, BLOCK.CANDLE, 101, y) && D.decorSupported(world, BLOCK.CANDLE, 102, FLOOR - 1), 'on a table and on the floor');

  const p = P.makePlayer(105, FLOOR);
  p.godMode = true;
  ok(P.tryPlace(p, world, 104, FLOOR - 1, BLOCK.CANDLE) && W.getTile(world, 104, FLOOR - 1) === BLOCK.CANDLE, 'placed by the player');
  W.setTile(world, 90, y, BLOCK.WALL_LAMP);
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  ok(W.getTile(back, 90, y) === BLOCK.WALL_LAMP && W.getTile(back, 104, FLOOR - 1) === BLOCK.CANDLE, 'saved and loaded');
  W.flushLight(world);
  const lit = W.getLight(world, 90, y);
  W.setTile(world, 90, y, BLOCK.AIR);
  W.flushLight(world);
  ok(lit === 15 && W.getTile(world, 90, y) === BLOCK.AIR, 'dug away again');
}

console.log('The light the rules read');
{
  const refresh = (w) => { w.lightDirtyCols = null; w.dirtyLight = true; W.flushLight(w); };
  for (const seed of [7, 1234]) {
    const w = W.generateWorld(seed);
    refresh(w);
    const y = w.surface[100] - 3;
    for (let x = 90; x < 110; x++) {
      W.setTile(w, x, y - 4, BLOCK.PLANKS);
      W.setTile(w, x, y + 1, BLOCK.PLANKS);
    }
    const lamps = [[95, BLOCK.TORCH], [105, BLOCK.LANTERN], [100, BLOCK.HEART_CRYSTAL], [102, BLOCK.FURNACE]];
    for (const [x, id] of lamps) W.setTile(w, x, y, id);
    W.flushLight(w);
    ok(lamps.every(([x, id]) => W.getLight(w, x, y) >= BLOCK_META[id].light), `world ${seed}: each lamp gives at least its own level`);
    const built = w.light.slice();
    refresh(w);
    ok(w.light.every((v, i) => v === built[i]), 'light patched after building matches light worked out from nothing');
    const kept = w.light.slice();
    L.fillLampField(L.makeLampField(40, 20), lamps.map(([x, id]) => ({ x: x + 0.5, y: y + 0.5, id })), 80, y - 10, 1,
      (tx, ty) => W.getLight(w, tx, ty) / 15);
    ok(w.light.every((v, i) => v === kept[i]), 'drawing lamp colors changes none of it');
  }
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

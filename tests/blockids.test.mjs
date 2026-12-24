/** Block ids past 255: a world holds them, keeps them and never turns them into another block. */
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
console.warn = () => {};

globalThis.window = globalThis;
const store = {};
globalThis.localStorage = {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};

const { BLOCK, BLOCK_META, BLOCK_TABLE_SIZE } = await load('js/content/blocks.js');
const S = await load('js/core/worldSize.js');
const W = await load('js/world/index.js');
const P = await load('js/player/index.js');
const Pre = await load('js/world/prefab.js');
const Perf = await load('js/render/perf.js');
const Add = await load('js/world/additions.js');
const Save = await load('js/save/save.js');
const B = await load('js/save/backup.js');
const { makeInput } = await load('js/input/input.js');
const { makeInventory } = await load('js/inventory/inventory.js');
const { makeEntityState } = await load('js/entities/state.js');

// Pretend blocks that exist only in this test. Cut to a byte they would be
// 44 (a portal cell) and 220 (nothing at all).
const ROCK = 556;
const LAMP = 1500;
BLOCK_META[ROCK] = { name: 'Test Rock', solid: true, mine: 0.3, drops: ROCK, color: '#808080' };
BLOCK_META[LAMP] = { name: 'Test Lamp', solid: false, mine: 0.2, drops: LAMP, color: '#ffcc44', light: 13 };

const DT = 1 / 60;
const FLOOR = 60;
const count = (world, id) => world.tiles.reduce((n, t) => n + (t === id ? 1 : 0), 0);
const reopen = (world) => W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));

/** Open sky over a stone floor. */
function flat() {
  S.applyWorldSize(1024);
  const world = W.makeWorld(1);
  world.surface.fill(FLOOR - 1);
  for (let x = 0; x < world.w; x++) for (let y = FLOOR; y < world.h; y++) world.tiles[x + y * world.w] = BLOCK.STONE;
  W.recomputeLight(world);
  return world;
}
const standAt = (x) => {
  const p = P.makePlayer(x, FLOOR - 1);
  p.y = FLOOR - 0.001;
  p.onGround = true;
  return p;
};

await section('Tables', () => {
  const ids = [...Object.values(BLOCK), ...Object.keys(BLOCK_META).map(Number)].filter(id => id !== ROCK && id !== LAMP);
  ok(ids.every(id => id >= 0 && id < BLOCK_TABLE_SIZE), 'every id the game knows is inside the lookup tables');
  ok(BLOCK_TABLE_SIZE <= 65536, 'and none is past what a world can hold');
  S.applyWorldSize(1024);
  ok(W.makeWorld(1).tiles.BYTES_PER_ELEMENT === 2, 'a world has two bytes for each block');
});

await section('Placed, saved, loaded', () => {
  const world = flat();
  const p = standAt(10.5);
  for (const [x, id] of [[12, ROCK], [13, LAMP]]) {
    p.placeCooldown = 0;
    ok(P.tryPlace(p, world, x, FLOOR - 1, id) && W.getTile(world, x, FLOOR - 1) === id, `block ${id} is placed as itself`);
  }
  const back = reopen(world);
  ok(W.getTile(back, 12, FLOOR - 1) === ROCK && W.getTile(back, 13, FLOOR - 1) === LAMP, 'both load as themselves');
  ok(count(back, ROCK) === 1 && count(back, LAMP) === 1 && count(back, ROCK & 255) === 0 && count(back, LAMP & 255) === 0,
    'and neither turns into another block');
  ok(JSON.stringify(W.serializeWorld(back)) === JSON.stringify(W.serializeWorld(world)), 'saving again writes the same text');
});

await section('Lit', () => {
  const world = flat();
  for (let x = 20; x <= 40; x++) W.setTile(world, x, FLOOR - 12, ROCK);
  W.setTile(world, 30, FLOOR - 1, LAMP);
  W.flushLight(world);
  const live = [W.getLight(world, 30, FLOOR - 1), W.getLight(world, 31, FLOOR - 1), W.getLight(world, 30, FLOOR - 11)];
  ok(live[0] === 13 && live[1] >= 12, 'a glowing one shines on what is beside it');
  ok(live[2] < 15, 'a solid one keeps the sky off what is under it');
  const back = reopen(world);
  ok(W.getLight(back, 30, FLOOR - 1) === 13 && W.getLight(back, 31, FLOOR - 1) >= 12, 'it still shines after loading');
  ok(W.getLight(back, 30, FLOOR - 11) < 15, 'and the shade is still there');
});

await section('Walked into and dug', () => {
  const world = flat();
  for (const y of [FLOOR - 1, FLOOR - 2, FLOOR - 3, FLOOR - 4]) W.setTile(world, 14, y, ROCK);
  ok(W.isSolid(world, 14, FLOOR - 1), 'it is solid');
  const p = standAt(10.5);
  const input = makeInput();
  input.stickX = 1;
  for (let i = 0; i < 180; i++) P.updatePlayer(p, world, input, DT, 'hand');
  ok(p.x > 11 && p.x < 14, 'it stops him: x ' + p.x.toFixed(2));
  const dig = { ...makeInput(), mineTx: 14, mineTy: FLOOR - 1 };
  let mined = null;
  for (let i = 0; i < 600 && !mined; i++) mined = P.updatePlayer(p, world, dig, DT, 'hand').mined;
  ok(mined && mined.id === ROCK && mined.drop === ROCK, 'digging it gives it back');
  ok(W.getTile(world, 14, FLOOR - 1) === BLOCK.AIR && count(world, ROCK) === 3, 'only the one dug is gone');
});

await section('Built', () => {
  const world = flat();
  const cells = [{ c: 0, r: 0, id: ROCK }, { c: 1, r: 0, id: LAMP }, { c: 2, r: 0, id: ROCK }];
  const prefab = { grid: { w: 3, h: 1, ground: 1, cells, meta: [], idAt: (c) => cells[c].id } };
  const made = Pre.placePrefab(world, prefab, 50, FLOOR, {});
  ok(made.ok && count(world, ROCK) === 2 && count(world, LAMP) === 1, 'a build puts them in as themselves');
  Pre.undoPrefab(world, made.undo);
  ok(count(world, ROCK) === 0 && count(world, LAMP) === 0, 'and Undo takes exactly them out');
});

await section('Out to a backup and back', async () => {
  Save.loadSave();
  const meta = Save.createWorldEntry({ name: 'Big ids', worldSizeId: 'tour', difficultyId: 'normal', seedInput: 5 });
  const world = flat();
  W.setTile(world, 12, FLOOR - 1, ROCK);
  W.setTile(world, 13, FLOOR - 1, LAMP);
  world.meta.chests = { '4,4': [{ id: ROCK, count: 3 }] };
  Save.persistSession(world, { x: 5.5, y: 20 }, makeInventory(), 0.4, null, makeEntityState(), 'normal');
  const before = store['blockbound-w-' + meta.id];
  const made = await B.packBackup([{ id: meta.id, ...Save.worldForBackup(meta.id) }], Save.library.players);
  ok(made.ok && made.left.length === 0, 'the world goes into the file');
  const read = await B.readBackup(made.text);
  const r = read.ok && B.bringIn(read.worlds[0]);
  ok(r && r.ok && store['blockbound-w-' + r.id] === before, 'and comes back with the same save text');
});

await section('Old worlds gaining new things', () => {
  const world = flat();
  W.setTile(world, 100, FLOOR - 1, ROCK);
  const rows = [{ id: 'test-ore', kind: 'vein', block: LAMP, per: 40, size: [2, 3], depth: [5, 40] }];
  Add.applyAdditions(world, rows, { saved: {} });
  ok(W.getTile(world, 100, FLOOR - 1) === ROCK && count(world, ROCK) === 1, 'a block already there is left alone');
});

await section('The picture is repainted when only the high byte differs', () => {
  const changed = Perf.makeRegionWatch();
  const tiles = new Uint16Array(64);
  tiles[9] = ROCK & 255;
  changed(tiles, 8, 0, 0, 8, 8);
  ok(!changed(tiles, 8, 0, 0, 8, 8), 'nothing changed, nothing to paint');
  tiles[9] = ROCK;
  ok(changed(tiles, 8, 0, 0, 8, 8), 'a block 256 apart counts as a change');
  ok(!changed(tiles, 8, 0, 0, 8, 8), 'and is painted once, not every frame');
});

await section('A world without such ids', () => {
  S.applyWorldSize(1024);
  const text = JSON.stringify(W.serializeWorld(W.generateWorld(77)));
  ok(JSON.stringify(W.serializeWorld(W.deserializeWorld(JSON.parse(text)))) === text, 'saves as exactly the text it was opened from');
  const world = W.makeWorld(1);
  const runs = W.serializeWorld(world).rle;
  const rest = world.w * world.h - 2 * 65535;
  ok(String(runs) === String([0, 65535, 0, 65535, 0, rest]), 'long runs are still cut at 65535');
});

await section('An id this version does not know', () => {
  const world = flat();
  W.setTile(world, 12, FLOOR - 1, 60000);
  const back = reopen(world);
  ok(W.getTile(back, 12, FLOOR - 1) === 60000, 'is kept as it is, for a newer version to read');
  ok(!W.isSolid(back, 12, FLOOR - 1), 'and does not get in the way');
  const p = standAt(10.5);
  const dig = { ...makeInput(), mineTx: 12, mineTy: FLOOR - 1 };
  for (let i = 0; i < 120; i++) P.updatePlayer(p, back, dig, DT, 'hand');
  ok(W.getTile(back, 12, FLOOR - 1) === 60000, 'or get dug up');
});

await section('The largest world', () => {
  S.applyWorldSize(16384);
  const data = JSON.parse(JSON.stringify(W.serializeWorld(W.generateWorld(3))));
  const start = performance.now();
  const world = W.deserializeWorld(data);
  const ms = performance.now() - start;
  // Around 30 ms on a desktop; the limit only catches something badly wrong.
  ok(world && ms < 5000, `opens in ${ms.toFixed(0)} ms`);
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);

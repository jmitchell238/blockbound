/**
 * Worlds 128 and 320 rows high (bb-li0, part 1). The game still makes only 128;
 * a 320 world is the same land with 192 rows more sky on top.
 */
import { createHash } from 'crypto';
import { load, ok, section, finish, run, release, disk, input, BLOCK, W, Save, GC } from './lib/arena.mjs';

const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const E = await load('js/interact/explored.js');
const V = await load('js/render/mapView.js');
const P = await load('js/render/mapPaint.js');
const B = await load('js/save/backup.js');
const Copies = await load('js/save/copies.js');
const { saveSession } = await load('js/systems/autosave.js');
const Shrine = await load('js/shrine/session.js');
const WC = await load('js/session/worldCopies.js');
const T = await load('js/session/debugTools.js');
const L = await load('js/world/land.js');
const O = await load('js/world/ocean.js');
const M = await load('js/world/mountains.js');
const { tryPlace } = await load('js/player/index.js');
const { readWorldText } = await load('js/save/worldStore.js');
const { worldDataKey, SKY_LIMIT } = await load('js/core/constants.js');

const kept = new Map();
Copies.setCopyStore({
  get: async (k) => kept.get(k),
  set: async (k, v) => { kept.set(k, v); },
  del: async (k) => { kept.delete(k); },
});
const warn = console.warn;
console.warn = () => {};

const DROP = 192;
const hash = (v) => createHash('sha256').update(v).digest('hex').slice(0, 16);

/** A world in the list and open, as Play makes one. */
async function open(height, { seed = 7, difficultyId = 'normal', name = 'Tall' } = {}) {
  const meta = Save.createWorldEntry({ name, worldSizeId: 'tour', difficultyId, seedInput: seed, worldHeight: height });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed: meta.seed, input });
  s.ui.controlMode = 'classic';
  Save.setControlMode('classic');
  release();
  return { s, id: meta.id };
}

async function reopen(id) {
  Save.loadWorldData(id);
  return GC.enterPlay(true, { input });
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const entry = (id) => Save.getWorldMeta(id);
const listed = (id) => JSON.parse(disk['blockbound-library-v1']).worlds.find(w => w.id === id);
const stored = (id) => JSON.parse(readWorldText(id));

await section('A 128 world is exactly as it was', () => {
  // Recorded from the game before worlds had heights.
  const BEFORE = [
    [1024, 1, '77b6725809f0f1a5'], [1024, 42, '342d7ab4b22199dc'], [1024, 31337, '96c3be8d377f780e'],
    [4096, 7, 'e758fc79deb71893'], [4096, 2026, '6c0eedd1b2ff39c4'],
  ];
  for (const [width, seed, was] of BEFORE) {
    S.applyWorldSize(width);
    const text = JSON.stringify(W.serializeWorld(W.generateWorld(seed)));
    ok(hash(text) === was, `${width} wide, seed ${seed}: the same save, byte for byte`);
  }
});

await section('Width and height are set together', () => {
  S.applyWorldSize(1024, { height: 320 });
  ok(C.WORLD_H === 320 && C.SURFACE_Y === 228 && C.MAGMA_Y === 312, 'ground 228, magma 312');
  ok(O.SEA_TOP === 231 && L.SNOW_LINE === 214 && L.ROCK_LINE === 219 && S.HIGHEST === 205 && S.LOWEST === 250,
    'sea, snow, rock, highest and lowest all 192 lower');
  ok(C.SKY_LIMIT === 2, 'the sky ceiling stays');
  S.applyWorldSize(4096);
  ok(C.WORLD_H === 128 && C.SURFACE_Y === 36 && C.MAGMA_Y === 120 && O.SEA_TOP === 39 && L.SNOW_LINE === 22, 'no height said: 128');
  for (const odd of [0, 129, 256, 640, '320', null, undefined]) {
    S.applyWorldSize(1024, { height: 320 });
    S.applyWorldSize(1024, { height: odd });
    ok(C.WORLD_H === 128, `${JSON.stringify(odd)} reads as 128`);
  }
  S.applyWorldSize(256, { shrine: true });
  ok(C.WORLD_H === 128 && S.WORLD_W === 256, 'a shrine is 128');
});

await section('A 320 world is the same land, 192 rows lower', () => {
  // But for its mountain (mountains.test.mjs), which stands on land of its own.
  M.mountainSwitch.on = false;
  for (const [width, seed] of [[1024, 1], [1024, 42], [1024, 2026], [4096, 7]]) {
    S.applyWorldSize(width);
    const low = W.generateWorld(seed);
    S.applyWorldSize(width, { height: 320 });
    const tall = W.generateWorld(seed);
    const at = DROP * width;
    const name = `${width}, seed ${seed}`;
    ok(tall.h === 320 && tall.tiles.length === width * 320, `${name}: 320 rows`);
    ok(tall.tiles.subarray(0, at).every(t => t === BLOCK.AIR), `${name}: only sky above`);
    ok(same(tall.tiles.subarray(at), low.tiles), `${name}: every block the same below`);
    ok(same(tall.walls.subarray(at), low.walls) && same(tall.light.subarray(at), low.light), `${name}: walls and light too`);
    ok(tall.surface.every((v, x) => v === low.surface[x] + DROP) && same(tall.biome, low.biome), `${name}: ground and countries`);
    const moved = Object.keys(low.meta.chests).map(k => k.split(',').map(Number)).map(([x, y]) => x + ',' + (y + DROP));
    ok(moved.sort().join() === Object.keys(tall.meta.chests).sort().join(), `${name}: chests`);
    ok((low.meta.villages || []).map(v => v.g + DROP).join() === (tall.meta.villages || []).map(v => v.g).join(), `${name}: villages`);
  }
});

M.mountainSwitch.on = true;

await section('The list of worlds', () => {
  const low = Save.createWorldEntry({ name: 'Low', worldSizeId: 'tour' });
  const asked = Save.createWorldEntry({ name: 'Said', worldSizeId: 'tour', worldHeight: 128 });
  const odd = Save.createWorldEntry({ name: 'Odd', worldSizeId: 'tour', worldHeight: 500 });
  ok([low, asked, odd].every(m => !('worldHeight' in m)) && Save.save.worldHeight === 128, '128 is not written');
  const tall = Save.createWorldEntry({ name: 'High', worldSizeId: 'tour', worldHeight: 320 });
  ok(listed(tall.id).worldHeight === 320 && Save.save.worldHeight === 320, '320 is');
  Save.selectWorld(low.id);
  ok(Save.save.worldHeight === 128, 'and the height shown follows the world picked');
  for (const m of [low, asked, odd, tall]) Save.deleteWorld(m.id);
});

await section('Playing a tall world', async () => {
  const { s, id } = await open(320, { difficultyId: 'creative' });
  const { world, player } = s;
  ok(world.h === 320 && C.WORLD_H === 320 && world.tiles.length === 1024 * 320, 'it is 320 rows');
  run(s, 1);
  ok(player.onGround && player.y > 200 && Math.abs(player.y - world.surface[Math.floor(player.x)]) < 4, 'he stands on the ground');

  const from = player.x;
  input.stickX = 1;
  run(s, 1.5);
  release();
  ok(player.x > from + 3 && player.y > 200 && player.y < 260, 'he walks');
  ok(s.ents.critters.length > 0 && s.ents.critters.every(c => Math.abs(c.y - world.surface[Math.floor(c.x)] - 1) < 3), 'rabbits are on the ground');
  ok(s.cam.y > 200, 'and the view is on him');

  // By day the open ground is lit, deep rock is dark, by night it is the same.
  const col = Math.floor(player.x);
  ok(W.getLight(world, col, 5) === 15 && W.getLight(world, col, Math.floor(player.y) - 1) >= 12, 'lit from the sky down');
  ok(W.getLight(world, col, 300) === 0, 'dark deep down');

  // Dig straight down to the magma, by the mining he does with a finger.
  const shaft = Math.floor(player.x);
  for (let y = world.surface[shaft]; y < C.MAGMA_Y + 1; y++) W.setTile(world, shaft - 1, y, BLOCK.STONE);
  player.x = shaft + 0.5;
  for (let n = 0; n < 900 && player.y < C.MAGMA_Y - 0.01; n++) {
    player.x = shaft + 0.5;
    const ty = Math.floor(player.y + 0.01);
    if (W.getTile(world, shaft, ty) !== BLOCK.AIR) Object.assign(input, { mineTx: shaft, mineTy: ty, holdMining: true, pointerDown: true });
    run(s, 0.25);
  }
  release();
  ok(Math.abs(player.y - C.MAGMA_Y) < 1.5, `he digs down to the magma (y ${player.y.toFixed(1)})`);
  // Awards are not watched in creative.
  s.ui.creative = false;
  run(s, 0.1);
  ok(s.world.meta.beenDeep === 1, 'which counts as having been deep');
  s.ui.creative = true;

  // Build a pillar from the ground right up to the ceiling of the sky.
  const pillar = shaft + 3;
  for (let y = SKY_LIMIT; y <= world.surface[pillar]; y++) W.setTile(world, pillar, y, BLOCK.AIR);
  for (let y = world.surface[pillar]; y > 0; y--) {
    if (W.getTile(world, pillar, y) !== BLOCK.AIR) continue;
    Object.assign(player, { x: shaft + 1.5, y: Math.max(SKY_LIMIT + player.h, y + 2), vx: 0, vy: 0, flying: true, placeCooldown: 0 });
    tryPlace(player, world, pillar, y, BLOCK.STONE);
  }
  let top = world.surface[pillar];
  while (top > 0 && W.getTile(world, pillar, top) === BLOCK.STONE) top--;
  ok(top + 1 === SKY_LIMIT, `builds to the sky ceiling and no higher (row ${top + 1})`);

  // A long fall from high up.
  const land = W.wrapX(shaft + 12);
  Object.assign(player, { x: land + 0.5, y: 20, vx: 0, vy: 0, flying: false, godMode: false, noFall: false, softLand: false,
    fallDist: 0, airY: null, onGround: false, invuln: 0, hp: player.maxHp });
  s.difficultyId = 'normal';
  for (let t = 0; t < 20 && !player.onGround; t++) run(s, 1);
  ok(player.onGround && player.y > 190, `he lands on the ground (y ${player.y.toFixed(1)})`);
  ok(player.hp > 0 && player.hp < player.maxHp, 'a fall that hurts, but does not kill');
  s.difficultyId = 'creative';

  // Water poured in the air falls to the ground.
  const wet = W.wrapX(land + 5);
  const ground = world.surface[wet];
  for (let y = ground - 6; y <= ground; y++) W.setTile(world, wet, y, BLOCK.AIR);
  W.setTile(world, wet, ground - 6, BLOCK.WATER);
  player.x = wet + 4.5;
  player.y = ground;
  run(s, 3);
  ok(W.getTile(world, wet, ground) === BLOCK.WATER, 'water runs down');

  // Night: monsters come out by the ground.
  player.safe = false;
  s.difficultyId = 'normal';
  let came = [];
  for (let n = 0; n < 900 && !came.length; n++) {
    s.timeOfDay = 0.9;
    player.hp = player.maxHp;
    run(s, 0.25, { wild: true });
    came = s.ents.hostiles.slice();
  }
  ok(came.length > 0 && came.every(h => h.y > 200), 'monsters come by night, at the ground');
  s.ents.hostiles.length = 0;

  // The debug menu's places.
  for (const [what, test] of [['gotoSky', y => y < 12], ['gotoLava', y => y > 250], ['st_cave', y => y > 240]]) {
    await T.runDebug(s, what);
    ok(test(s.player.y) && s.player.y < 320, `${what} goes where it should (y ${s.player.y.toFixed(0)})`);
  }

  // Saved and opened again exactly.
  s.difficultyId = 'creative';
  const before = { tiles: s.world.tiles.slice(), walls: s.world.walls.slice(), surface: s.world.surface.slice(), y: s.player.y };
  ok(saveSession(s) !== false, 'it saves');
  ok(stored(id).world.h === 320 && listed(id).worldHeight === 320, 'with its height in the save and the list');
  S.applyWorldSize(1024);
  const back = await reopen(id);
  ok(back.world.h === 320 && C.WORLD_H === 320, 'opens at 320');
  ok(same(back.world.tiles, before.tiles) && same(back.world.walls, before.walls) && same(back.world.surface, before.surface), 'block for block');
  ok(Math.abs(back.player.y - before.y) < 0.6, 'and he is where he was');
  Save.deleteWorld(id);
});

await section('Into the shrine in the middle of a frame', async () => {
  const { s } = await open(320, { difficultyId: 'creative' });
  const { world, player, cam, ents } = s;
  run(s, 1);
  const { stoneHooks } = await load('js/interact/forestStone.js');
  const F = await load('js/interact/forestStone.js');
  const was = stoneHooks.touch;
  stoneHooks.touch = () => Shrine.enterShrine('forest');
  const at = F.stoneSpot(world);
  Object.assign(player, { x: at.x + 1.5, y: at.y + 3, vx: 0, vy: 0 });
  GC.snapCameraToPlayer(s);
  run(s, 0.5);
  const before = [player.y, cam.y, ents.animals.map(a => a.y), ents.critters.map(c => c.y)].flat();
  input.usePressed = true;
  GC.gameUpdate(0.05);
  ok(GC.getSession() !== s && !!GC.getSession().shrine, 'he is inside');
  const after = [player.y, cam.y, ents.animals.map(a => a.y), ents.critters.map(c => c.y)].flat();
  ok(after.length === before.length && after.every((v, i) => Math.abs(v - before[i]) < 1.5),
    `nothing outside was moved by the shrine's own rows (${after.filter(v => v < 150).length} thrown up)`);
  Shrine.leaveShrine();
  stoneHooks.touch = was;
  ok(C.WORLD_H === 320 && GC.getSession() === s, 'and out again');
});

await section('From one world to another', async () => {
  const low = await open(128, { name: 'Low' });
  ok(low.s.world.h === 128 && C.WORLD_H === 128, '128');
  ok(saveSession(low.s) !== false && !('worldHeight' in listed(low.id)), 'saved with no height in the list');
  const tall = await open(320, { name: 'High' });
  ok(tall.s.world.h === 320 && C.WORLD_H === 320, '320');
  saveSession(tall.s);
  let s = await reopen(low.id);
  ok(s.world.h === 128 && C.WORLD_H === 128 && C.SURFACE_Y === 36, 'and 128 again');
  s = await reopen(tall.id);
  ok(s.world.h === 320 && C.WORLD_H === 320, 'and 320 again');

  const r = Shrine.enterShrine('forest');
  ok(r.ok && C.WORLD_H === 128 && GC.getSession().world.h === 128, 'a shrine keeps its own height');
  run(GC.getSession(), 0.5);
  // What is done in there is saved into the tall world outside.
  Shrine.enterShrine('forest');
  GC.getSession().shrine.goto(1);
  ok(C.WORLD_H === 128, 'still, after a room');
  Shrine.leaveShrine();
  ok(C.WORLD_H === 320 && GC.getSession() === s, 'leaving brings the tall one back');
  ok(stored(tall.id).world.h === 320, 'and its save is still 320');
  run(s, 0.5);
  ok(s.player.y > 190, 'he is still on its ground');
  Save.deleteWorld(low.id);
  Save.deleteWorld(tall.id);
});

await section('The list and the save disagree: the save is right', async () => {
  for (const [real, said] of [[128, 320], [320, 128], [320, undefined], [320, 999]]) {
    const { s, id } = await open(real);
    W.setTile(s.world, 3, real - 60, BLOCK.BRICK);
    saveSession(s);
    const before = s.world.tiles.slice();
    const meta = entry(id);
    if (said === undefined) delete meta.worldHeight;
    else meta.worldHeight = said;
    Save.saveLibrary();
    S.applyWorldSize(1024);
    const back = await reopen(id);
    ok(back.world.h === real && C.WORLD_H === real && same(back.world.tiles, before), `a ${real} save listed as ${said}: the world as saved`);
    saveSession(back);
    ok(stored(id).world.h === real && listed(id).worldHeight === (real === 128 ? undefined : real), 'and the list is put right at the next save');
    Save.deleteWorld(id);
  }
});

await section('A height this game does not have is left alone', async () => {
  for (const h of [200, 640, '320', 0]) {
    const { s, id } = await open(320);
    saveSession(s);
    const data = stored(id);
    data.world.h = h;
    Save.storeWorldText({ packed: false }, id, JSON.stringify(data));
    const raw = disk[worldDataKey(id)];
    S.applyWorldSize(1024);
    Save.loadWorldData(id);
    ok(Save.save.mustNotOpen === true && Save.save.tooNew === true, `h ${JSON.stringify(h)}: it may not be opened`);
    let refused = false;
    try { await GC.enterPlay(true, { input }); } catch (_) { refused = true; }
    ok(refused, 'and asking anyway does not make a new world in its place');
    ok(disk[worldDataKey(id)] === raw, 'the save is untouched');
    ok(W.deserializeWorld(data.world) === null, 'and it is not read');
    Save.deleteWorld(id);
  }
});

await section('Spare copies', async () => {
  const { s, id } = await open(320);
  const col = Math.floor(s.player.x) + 3;
  ok((await WC.makeCopy(s, '1')).ok, 'a copy of a tall world is taken');
  W.setTile(s.world, col, 100, BLOCK.BRICK);
  saveSession(s);
  S.applyWorldSize(1024);
  ok((await WC.restoreCopy(s, '1')).ok, 'and put back');
  const now = GC.getSession();
  ok(now.world.h === 320 && C.WORLD_H === 320 && W.getTile(now.world, col, 100) === BLOCK.AIR, 'at 320, as it was');
  ok(stored(id).world.h === 320 && listed(id).worldHeight === 320, 'saved at 320');
  Save.deleteWorld(id);
});

await section('Backups', async () => {
  const tall = await open(320, { name: 'High' });
  saveSession(tall.s);
  const low = await open(128, { name: 'Low' });
  saveSession(low.s);
  const worlds = [tall.id, low.id].map(id => ({ id, ...Save.worldForBackup(id) }));
  S.applyWorldSize(1024, { height: 320 });
  const made = await B.packBackup(worlds, Save.library.players, { gzip: false });
  ok(made.ok && !made.left.length, 'both go into a file');
  ok(C.WORLD_H === 320, 'checking them leaves the height in force as it was');
  const inside = JSON.parse(JSON.parse(made.text).data).worlds;
  ok(inside[0].meta.worldHeight === 320 && !('worldHeight' in inside[1].meta), 'the tall one says so; a 128 one says nothing new');
  S.applyWorldSize(1024);
  const read = await B.readBackup(made.text);
  ok(read.ok && read.worlds.every(w => w.ok) && C.WORLD_H === 128, 'both are read back');
  for (const [i, height] of [[0, 320], [1, 128]]) {
    const r = B.bringIn(read.worlds[i]);
    ok(r.ok && (entry(r.id).worldHeight || 128) === height, `a ${height} world is brought in`);
    const s = await reopen(r.id);
    ok(s.world.h === height && C.WORLD_H === height && same(s.world.tiles, (i ? low : tall).s.world.tiles), 'and opens as it was');
    Save.deleteWorld(r.id);
  }
  Save.deleteWorld(tall.id);
  Save.deleteWorld(low.id);
});

await section('The map', () => {
  S.applyWorldSize(1024);
  const short = E.makeExplored(1024);
  E.markRect(short, 10, 20, 40, 127);
  ok(short.words === 1 && short.cols.length === 128 && atob(E.packExplored(short).split('.')[1]).length % 3 === 0, '128: saved as before');

  S.applyWorldSize(1024, { height: 320 });
  const exp = E.makeExplored(1024);
  E.markRect(exp, 100, 120, 140, 300);
  ok(E.isExplored(exp, 100, 120) && E.isExplored(exp, 140, 300) && E.isExplored(exp, 120, 256), 'rows past 127 and 255 are marked');
  ok(!E.isExplored(exp, 100, 100) && !E.isExplored(exp, 100, 310) && !E.isExplored(exp, 200, 200), 'and no others');
  E.markRect(exp, 500, 0, 500, 319);
  ok(E.isExplored(exp, 500, 0) && E.isExplored(exp, 500, 319), 'top to bottom');
  const back = E.unpackExplored(E.packExplored(exp), 1024);
  ok(back && same(back.cols, exp.cols), 'saved and read back');
  const arc = V.exploredArc(exp);
  ok(arc.len > 0 && arc.len <= 1024 && V.fixView({ cx: 5, cy: 900, zoom: 1 }, 1024, { x: 0, y: 0, w: 400, h: 200 }).cy === 320 - 200 / 1.75 / 2,
    'the map pans down to the bedrock');

  const world = W.makeWorld(1);
  world.surface.fill(300);
  const all = E.makeExplored(1024);
  all.cols.fill(0xffff);
  const data = P.paintColumns(world, all, 0, 1, 1, new Uint8ClampedArray(320 * 4));
  ok(data[DROP * 4] === 104 && data[0] === 104 && data[(DROP + 48) * 4] === 176, 'the sky on it shades from the old top down');
});

await section('New things come to a tall world too', async () => {
  const meta = Save.createWorldEntry({ name: 'Old', worldSizeId: 'tour', seedInput: 7, worldHeight: 320 });
  const first = await GC.enterPlay(false, { worldSizeId: 'tour', seed: meta.seed, input, additions: [] });
  saveSession(first);
  ok(!first.world.tiles.includes(BLOCK.FOREST_STONE), 'made without the Forest Stone');
  Save.loadWorldData(meta.id);
  const s = await GC.enterPlay(true, { input });
  const i = s.world.tiles.indexOf(BLOCK.FOREST_STONE);
  ok(i >= 0 && Math.floor(i / 1024) > 190, 'it is put on the ground');
  ok(stored(meta.id).world.h === 320, 'and saved at 320');
  Save.deleteWorld(meta.id);
});

console.warn = warn;
finish('world height');

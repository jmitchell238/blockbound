/** The debug menu: every option by its effect, and the safety copies. */
import { load, ok, section, finish, disk, full, BLOCK, W, Save, GC, Inv, world, run, arena } from './lib/arena.mjs';

const Copies = await load('js/save/copies.js');
const WC = await load('js/session/worldCopies.js');
const T = await load('js/session/debugTools.js');
const { DEBUG_OPTIONS, DEBUG_TABS, SHOW_LAYERS, getOption } = await load('js/content/debug.js');
const { DEBUG_ITEMS, TOOLS } = await load('js/content/tools.js');
const { SPAWN_EGG_IDS } = await load('js/content/spawneggs.js');
const { MILESTONES } = await load('js/content/milestones.js');
const { BIOME_NAMES } = await load('js/content/blocks.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { unlockedRecipes } = await load('js/interact/unlocks.js');
const { plant, cropStage } = await load('js/interact/farming.js');
const { isExplored, exploredOf } = await load('js/interact/explored.js');

const kept = new Map();
let noRoom = false;
Copies.setCopyStore({
  get: async k => kept.get(k),
  set: async (k, v) => {
    if (noRoom) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    kept.set(k, v);
  },
  del: async k => { kept.delete(k); },
});

let s = await world('normal', 'Debug');
const wid = () => Save.activeWorldId;
const { readWorldText } = await load('js/save/worldStore.js');
const saved = () => readWorldText(wid());
const P = () => s.player;
const used = new Set();
const dbg = async (id, v) => { used.add(id); return T.runDebug(s, id, v); };
const val = (id) => T.debugValue(s, id);
const step = (secs = 0.05) => run(s, secs, { wild: true });
const count = (arr) => arr.filter(Boolean).length;

/** A home with a chest full of things, a friend and a pocketful. */
function furnish() {
  const x = Math.floor(P().x);
  const y = Math.floor(P().y);
  W.setTile(s.world, x + 2, y - 1, BLOCK.CHEST);
  s.world.meta.chests[(x + 2) + ',' + (y - 1)] = [{ id: 'bread', count: 3 }, ...Array(15).fill(null)];
  s.inv.hotbar[0] = { id: 'stone_pick', count: 1, durability: 77 };
  s.inv.bag[5] = { id: BLOCK.DIRT, count: 42 };
  T.spawnKind(s, 'spawn_sheep', 1);
  T.spawnKind(s, 'spawn_redpanda', 1);
  s.ents.animals[0].tame = true;
}
const picture = () => JSON.stringify({
  x: +P().x.toFixed(3), y: +P().y.toFixed(3), bag: s.inv.bag, hot: s.inv.hotbar, worn: s.inv.worn,
  chests: s.world.meta.chests, animals: s.ents.animals.map(a => [a.kind, +a.x.toFixed(3), a.tame, !!a.egg]),
  tiles: Buffer.from(s.world.tiles).toString('base64'),
});

await section('The copy comes first', async () => {
  step(0.5);
  furnish();
  GC.gameUpdate(0.001);
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  ok(kept.size === 0, 'playing makes no copies');
  // Entering a shrine swaps the game; tests/shrine.test.mjs has it.
  for (const o of DEBUG_OPTIONS.filter(q => q.look && q.id !== 'items' && q.tab !== 'shrines')) await dbg(o.id, true);
  ok(kept.size === 0, 'looking at things makes none either');
  for (const [id] of SHOW_LAYERS) await dbg('show_' + id, false);
  await dbg('overlay', false);
  await dbg('pause', false);

  noRoom = true;
  const before = picture();
  const r = await dbg('emptyBag');
  ok(!r.ok && /out of room/.test(r.msg) && /Nothing was changed/.test(r.msg), `no room: "${r.msg}"`);
  ok(picture() === before && kept.size === 0, 'and nothing was changed');
  const saveSlot = await WC.makeCopy(s, '1');
  ok(!saveSlot.ok, 'Save state says so too');
  noRoom = false;
});

let original;
let originalSave;
await section('Put it back how it was', async () => {
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  originalSave = saved();
  original = picture();
  const two = await Promise.all([dbg('emptyBag'), dbg('removeAll')]);
  ok(two.every(r => r.ok) && kept.size === 1, 'two quick taps share one copy');
  const size = [...kept.values()][0].data.length;
  ok(size < originalSave.length / 3, `the copy is small: ${size} bytes for a ${originalSave.length} byte save`);
  await dbg('st_late');
  await dbg('allBuilds');
  await dbg('gotoSeam');
  s.world.meta.chests = Object.create(null);
  step(1);
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  ok(picture() !== original && saved() !== originalSave && kept.size === 1, 'the world is changed and there is still one copy');

  full.saves = true;
  const stuck = await WC.restoreCopy(s, 'auto');
  full.saves = false;
  ok(!stuck.ok && GC.getSession() === s && !s.noSave, 'if the save cannot be written, nothing happens: ' + stuck.why);

  const old = s;
  const r = await WC.restoreCopy(s, 'auto');
  s = GC.getSession();
  ok(r.ok && s !== old, 'restored');
  ok(saved() === originalSave, 'the save is byte for byte what it was');
  const now = JSON.parse(picture());
  for (let i = 0; i < 20; i++) GC.gameUpdate(0.02);
  Object.assign(now, { x: +P().x.toFixed(3), y: +P().y.toFixed(3) });
  const then = JSON.parse(original);
  // Wild animals are never saved; tame and hatched ones are.
  then.animals = then.animals.filter(a => a[2] || a[3]);
  now.animals = now.animals.filter(a => a[2] || a[3]);
  for (const key of Object.keys(then)) ok(JSON.stringify(now[key]) === JSON.stringify(then[key]), 'same ' + key + (key === 'tiles' || JSON.stringify(now[key]) === JSON.stringify(then[key]) ? '' : `: ${JSON.stringify(then[key])} -> ${JSON.stringify(now[key])}`));
  old.saveTimer = 100;
  const { tickAutosave } = await load('js/systems/autosave.js');
  tickAutosave(old, 1);
  ok(saved() === originalSave, 'the thrown-away session cannot save over it');
  ok(kept.size === 0, 'the automatic copy is done with');
});

await section('Save state and Go back, three slots', async () => {
  s.inv.bag[0] = { id: 'bread', count: 1 };
  ok((await WC.makeCopy(s, '1')).ok, 'saved in slot 1');
  s.inv.bag[0] = { id: 'bread', count: 2 };
  ok((await WC.makeCopy(s, '2')).ok && (await WC.makeCopy(s, '3')).ok, 'and 2 and 3');
  ok(!(await WC.makeCopy(s, '4')).ok, 'there is no fourth');
  await dbg('emptyBag');
  ok(kept.size === 4, 'three slots and the automatic one, no more');
  const list = await WC.copiesOfWorld();
  ok(['auto', '1', '2', '3'].every(k => list[k] && list[k].size > 0), 'all listed with a size');
  await WC.restoreCopy(s, '1');
  s = GC.getSession();
  ok(s.inv.bag[0].count === 1 && kept.size === 4, 'back to slot 1, copies kept');
  await WC.forgetAutoCopy(s);
  ok(kept.size === 3, 'Keep these changes drops the automatic copy');
  await dbg('emptyBag');
  ok(kept.size === 4, 'and the next change takes a new one');

  const other = wid();
  const s2 = await world('normal', 'Other');
  await T.runDebug(s2, 'emptyBag');
  ok(kept.size === 5, 'another world has its own');
  Save.deleteWorld(other);
  await new Promise(r => setTimeout(r, 20));
  ok(kept.size === 1, 'deleting a world deletes its copies and no others');
  s = s2;
});

await section('Info and Show', async () => {
  s = GC.getSession();
  await dbg('overlay', true);
  ok(val('overlay') && s.dbg.draw, 'overlay on');
  s.dbg.point = { tx: Math.floor(P().x), ty: Math.floor(P().y) };
  const text = (await dbg('copyInfo')).msg;
  for (const want of ['at x', 'biome', 'pointer', 'id ', 'wall', 'light', 'seed ', 'world 1024', 'animals', 'time ', 'weather', 'hp ', 'graphics', 'v1.']) {
    ok(text.includes(want), 'info has ' + want.trim());
  }
  ok(!text.includes('Other'), 'and not the world name');
  await dbg('overlay', false);
  ok(!val('overlay'), 'off again');
  for (const [id] of SHOW_LAYERS) {
    await dbg('show_' + id, true);
    ok(val('show_' + id) === true, id + ' on');
  }
  const { drawOverlay } = await load('js/render/debugOverlay.js');
  const calls = {};
  const ctx = new Proxy({}, {
    get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'font' ? '10px x' : (t[k] || ((...a) => { calls[k] = (calls[k] || 0) + 1; })),
    set: (t, k, v) => true,
  });
  await dbg('room');
  drawOverlay(ctx, s);
  ok(calls.strokeRect > 100 && calls.fillText > 100, 'the layers draw');
  for (const [id] of SHOW_LAYERS) await dbg('show_' + id, false);
  for (const k in calls) delete calls[k];
  drawOverlay(ctx, s);
  ok(!calls.strokeRect && !calls.fillText, 'nothing drawn with all off');
});

await section('Time and world', async () => {
  arena(s);
  await dbg('hour', 3);
  ok(val('hour') === 3 && Math.abs(s.timeOfDay - 0.125) < 1e-9, 'hour 3');
  await dbg('day');
  ok(s.timeOfDay === 0.5, 'day');
  await dbg('night');
  ok(s.timeOfDay === 0, 'night');
  const passed = () => { s.timeOfDay = 0.5; s._clockAt = null; step(1); return s.timeOfDay - 0.5; };
  const one = passed();
  await dbg('speed', 60);
  ok(passed() > one * 50, 'x60 runs the day');
  await dbg('speed', 10);
  ok(Math.abs(passed() / one - 10) < 1, 'x10');
  await dbg('speed', 0);
  ok(passed() === 0, 'x0 freezes it');
  await dbg('speed', 1);
  ok(Math.abs(passed() - one) < 1e-9, 'x1 is ordinary');
  for (const kind of ['rain', 'snow']) {
    await dbg('weather', kind);
    step();
    ok(s.ui.precip === kind && s.ui.weather === 1, kind);
  }
  await dbg('weatherStrength', 40);
  step(3);
  ok(Math.abs(s.ui.weather - 0.4) < 1e-9, 'strength 40%');
  await dbg('weather', 'clear');
  step();
  ok(s.ui.weather === 0, 'clear');
  await dbg('weather', '');
  ok(!s.dbg.weather, 'usual again');

  await dbg('pause', true);
  ok(GC.debugDt(s, 0.05) === 0, 'paused');
  await dbg('step');
  ok(GC.debugDt(s, 0.05) === 1 / 60 && GC.debugDt(s, 0.05) === 0, 'step is one frame');
  await dbg('pause', false);
  await dbg('slow', true);
  ok(GC.debugDt(s, 0.04) === 0.01, 'slow motion is a quarter');
  await dbg('slow', false);
  ok(GC.debugDt(s, 0.04) === 0.04, 'normal');
  s.dbg = null;
  ok(GC.debugDt(s, 0.04) === 0.04, 'no debug, no change');
});

await section('Player', async () => {
  arena(s);
  s.inv.worn.fill(null);
  await dbg('hearts', 3);
  ok(P().hp === 30 && val('hearts') === 3, 'hearts');
  await dbg('maxHearts', 15);
  ok(P().maxHp === 150, 'most hearts');
  await dbg('maxHearts', 10);
  ok(P().maxHp === 100, 'and back');
  await dbg('hunger', 12);
  ok(Math.round(P().hunger) === 12, 'food');
  await dbg('energy', 7);
  ok(P().energy === 7, 'energy');
  arena(s);
  await dbg('fire');
  step(2);
  ok(P().hp < 92 && P().burning > 0, 'fire burns him');
  await dbg('clearEffects');
  const hp = P().hp;
  step(1);
  ok(P().hp >= hp && !(P().burning > 0.7), 'clear effects puts it out');
  P().hp = 100;
  await dbg('hurt');
  ok(P().hp === 90, 'hurt takes a heart');
  const from = P().x;
  P().x = from + 8;
  await dbg('die');
  step();
  ok(P().hp === P().maxHp && P().x !== from + 8, 'die sends him back');
  P().hp = 10;
  await dbg('respawn');
  ok(P().hp === P().maxHp, 'respawn');
  for (const m of ['copper', 'iron', 'gold', 'diamond']) {
    await dbg('armor', m);
    ok(s.inv.worn.every(w => TOOLS[w.id].armour.metal === m) && val('armor') === m, m + ' armor');
  }
  await dbg('armor', '');
  ok(s.inv.worn.every(w => !w), 'armor off');
  await dbg('emptyBag');
  for (const id of DEBUG_ITEMS) await T.runDebug(s, 'give', { id, n: 1 });
  used.add('give');
  ok(DEBUG_ITEMS.every(id => Inv.countItem(s.inv, id) === 1 || s.inv.hotbar.concat(s.inv.bag).some(q => q && q.id === id)), 'every diamond thing can be given');
  await dbg('give', { id: BLOCK.BRICK, n: 99 });
  ok(Inv.countItem(s.inv, BLOCK.BRICK) === 99, 'any count of any item');
  ok(T.allItems().length >= creativeCatalog().length + DEBUG_ITEMS.length, 'the list has everything');
  ok(!creativeCatalog().some(id => DEBUG_ITEMS.includes(id) || id === 'diamond'), 'Creative and Give Items still have no diamonds');
  await dbg('fillBag');
  ok(count(s.inv.bag) === 24 && count(s.inv.hotbar) === 8, 'bag filled');
  s.inv.hotbar[0] = { id: 'iron_pick', count: 1, durability: 320 };
  await dbg('wornTools');
  ok(s.inv.hotbar[0].durability === 2, 'tools nearly broken');
  await dbg('emptyBag');
  ok(count(s.inv.bag) + count(s.inv.hotbar) === 0, 'bag emptied');
});

await section('Go to', async () => {
  const fine = async (id, v, check, label) => {
    const r = await dbg(id, v);
    ok(!check || check(r.msg), `${label || id}: ${r.msg}`);
    P().softLand = true;
    step(0.5);
    ok(P().hp === P().maxHp, id + ' does no harm');
    P().hp = P().maxHp;
  };
  await dbg('speed', 0);
  s.timeOfDay = 0.5;
  await fine('gotoXY', { x: 300, y: 20 }, () => Math.abs(P().x - 300.5) <= 9, 'x, y');
  for (let i = 0; i < BIOME_NAMES.length; i++) {
    const r = await dbg('biome' + i);
    const there = s.world.biome[Math.floor(P().x)] === i;
    ok(there || /has no/.test(r.msg), BIOME_NAMES[i] + ': ' + (there ? 'there' : r.msg));
  }
  await fine('gotoVillage', null, m => /village/.test(m));
  await fine('gotoDungeon', null, m => /treasure/i.test(m));
  await fine('gotoLava', null, m => /lava/i.test(m));
  await fine('gotoSky', null, () => P().y < 12);
  run(s, 5);
  ok(P().hp === P().maxHp, 'the fall from the sky does not hurt');
  await fine('gotoSeam', null, () => P().x < 8 || P().x > 1016);
  arena(s);
  await dbg('setHome');
  ok(P().spawnX != null, 'home set');
  const home = { x: P().spawnX };
  P().x += 10;
  await dbg('respawn');
  ok(Math.abs(P().x - (home.x + 0.5)) < 4, 'and he wakes there');
  await dbg('speed', 1);
});

await section('Creatures', async () => {
  arena(s);
  await dbg('count', 5);
  ok(val('count') === 5, 'five at a time');
  for (const id of SPAWN_EGG_IDS) {
    if (id.includes('fish')) {
      for (let dx = 1; dx < 12; dx++) for (let y = 30; y < 33; y++) W.setTile(s.world, Math.floor(P().x) + dx, y, BLOCK.WATER);
    }
    const before = s.ents.animals.length + s.ents.critters.length + s.ents.hostiles.length + (s.ents.fish || []).length;
    const r = await dbg(id);
    const after = s.ents.animals.length + s.ents.critters.length + s.ents.hostiles.length + (s.ents.fish || []).length;
    ok(after - before === 5, `${id}: ${r.msg}`);
  }
  await dbg('count', 20);
  await dbg('spawn_zombie');
  ok(s.ents.hostiles.length >= 25, 'twenty, past the everyday limit');
  await dbg('removeAll');
  ok(!s.ents.animals.length && !s.ents.hostiles.length && !s.ents.critters.length && !(s.ents.fish || []).length, 'all removed');
  arena(s);
  await dbg('count', 1);
  await dbg('spawn_redpanda');
  await dbg('tame');
  const panda = s.ents.animals[0];
  ok(panda.tame && panda.name, 'tamed and named');
  for (const pose of ['sit', 'munch', 'nap', 'rear', 'walk']) {
    await dbg('panda_' + pose);
    step();
    ok(panda.state === pose, 'panda ' + pose);
  }
  const had = s.ents.hostiles.length;   // one may have wandered in by itself
  await dbg('hostile');
  ok(s.ents.hostiles.length === had + 1, 'a monster appears');
  await dbg('freeze', true);
  const where = () => JSON.stringify([...s.ents.animals, ...s.ents.hostiles].map(a => [a.x, a.y]));
  const was = where();
  step(3);
  ok(where() === was && P().hp === P().maxHp, 'frozen creatures neither move nor bite');
  await dbg('freeze', false);
  step(3);
  ok(where() !== was, 'and move again');
  await dbg('removeAll');
});

await section('Farming and building', async () => {
  const { x, floor } = arena(s);
  W.setTile(s.world, x + 3, floor, BLOCK.DIRT);
  W.setTile(s.world, x + 4, floor, BLOCK.WATER);
  s.world.meta.crops = Object.create(null);
  plant(s.world, x + 3, floor - 1, 'seed_wheat');
  const wet = () => s.world.meta.crops[(x + 3) + ',' + (floor - 1)][2];
  s.tendT = 0;
  step(1.2);
  ok(wet() === 1, 'watered');
  await dbg('dry', true);
  step(1.2);
  ok(wet() === 0, 'kept dry');
  await dbg('dry', false);
  step(1.2);
  ok(wet() === 1, 'wet again');
  await dbg('grow');
  ok(cropStage(s.world, x + 3, floor - 1) === 3, 'grown at once');

  // A tree of our own.
  for (let y = floor - 5; y < floor; y++) W.setTile(s.world, x - 6, y, BLOCK.WOOD);
  for (let dx = -2; dx <= 2; dx++) for (let y = floor - 8; y < floor - 5; y++) W.setTile(s.world, x - 6 + dx, y, BLOCK.LEAVES);
  const r = await dbg('fell');
  ok(r.msg === 'Timber!' && W.getTile(s.world, x - 6, floor - 3) === BLOCK.AIR && s.ents.drops.length > 0, 'felled');

  W.setTile(s.world, x - 12, floor - 6, BLOCK.WATER);
  await dbg('water');
  ok(W.getTile(s.world, x - 12, floor - 1) === BLOCK.WATER, 'water ran down');

  await dbg('room');
  ok(s.dbg.room && s.dbg.room.checks.length >= 7 && !s.dbg.room.ok, 'the open air is not a room');

  const before = W.serializeWorld(s.world).rle.join();
  const built = await dbg('allBuilds');
  const n = Number((built.msg.match(/Built (\d+) of/) || [])[1]);
  const { PREFABS } = await load('js/content/prefabs.js');
  const small = Number((built.msg.match(/(\d+) did not fit/) || [])[1] || 0);
  const broke = (built.msg.split('Could not build: ')[1] || '').split(', ').filter(Boolean).length;
  ok(n + small + broke === PREFABS.length && n > 20 && !broke && W.serializeWorld(s.world).rle.join() !== before, built.msg);
});

await section('Progress', async () => {
  arena(s);
  await dbg('awardsAll');
  ok(Object.keys(MILESTONES).every(id => s.world.meta.milestones[id]), 'all unlocked');
  await dbg('awardsNone');
  ok(Object.keys(s.world.meta.milestones).length === 0, 'all locked');
  await dbg('recipesAll');
  ok(unlockedRecipes(s.world.meta.known).length === unlockedRecipes(null, true).length, 'every recipe');
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  s.inv.worn.fill(null);
  await dbg('recipesNone');
  ok(unlockedRecipes(s.world.meta.known).length === 0, 'locked');
  const far = W.wrapX(Math.floor(P().x) + 400);
  await dbg('mapAll');
  ok(isExplored(exploredOf(s.world, P()), far, 100), 'map shown');
  await dbg('mapNone');
  ok(!isExplored(exploredOf(s.world, P()), far, 100), 'map hidden');
  const before = (s.world.meta.villagers?.list || []).length;
  const none = await dbg('moveIn');
  ok(/House Sign/.test(none.msg), 'no house yet: ' + none.msg);
  // A small good house with a sign.
  const { x, floor } = arena(s);
  for (let dx = 2; dx <= 9; dx++) {
    for (let y = floor - 5; y < floor; y++) {
      const edge = dx === 2 || dx === 9 || y === floor - 5;
      W.setTile(s.world, x + dx, y, edge ? BLOCK.PLANKS : BLOCK.AIR);
      if (!edge) W.setWall(s.world, x + dx, y, 1);
    }
  }
  W.setTile(s.world, x + 2, floor - 1, BLOCK.DOOR);
  W.setTile(s.world, x + 2, floor - 2, BLOCK.DOOR_TOP);
  W.setTile(s.world, x + 4, floor - 1, BLOCK.TABLE);
  W.setTile(s.world, x + 5, floor - 1, BLOCK.CHAIR);
  W.setTile(s.world, x + 7, floor - 1, BLOCK.TORCH);
  W.setTile(s.world, x + 8, floor - 2, BLOCK.HOUSE_SIGN);
  const { notePlaced } = await load('js/interact/villagers.js');
  notePlaced(s.world.meta, BLOCK.HOUSE_SIGN, x + 8, floor - 2);
  const came = await dbg('moveIn');
  ok((s.world.meta.villagers.list || []).length === before + 1, came.msg);
  P().x = x + 5.5;
  const good = await dbg('room');
  ok(s.dbg.room.ok, good.msg);
  s.world.meta.guide = null;
  await dbg('tour');
  ok(s.world.meta.guide, 'the tour is back');
});

await section('Ready-made situations', async () => {
  arena(s);
  await dbg('st_dying');
  ok(P().hp < 10 && s.timeOfDay === 0 && s.ents.hostiles.length === 2, 'almost dead at night');
  arena(s);
  await dbg('st_boss');
  ok(P().hp === 150 && s.inv.worn.every(w => w && w.id.startsWith('diamond')) && s.inv.hotbar[0].id === 'diamond_sword' && s.ents.hostiles.length === 2, 'full armor');
  arena(s);
  await dbg('st_starving');
  step();
  ok(P().hunger === 0 && P().hp > 39 && P().hp <= 40, 'starving');
  await dbg('st_water');
  step();
  ok(P().swimming === 1 && P().energy < 12, 'under water, worn out');
  await dbg('st_cave');
  const y = Math.floor(P().y) - 1;
  let torches = 0;
  for (let dx = -10; dx <= 10; dx++) for (let dy = -4; dy <= 4; dy++) if (W.getTile(s.world, Math.floor(P().x) + dx, y + dy) === BLOCK.TORCH) torches++;
  ok(P().y > s.world.surface[Math.floor(P().x)] + 12 && torches > 0, `deep cave, ${torches} torches`);
  await dbg('st_lava');
  let lava = false;
  for (let dx = -8; dx <= 8; dx++) for (let dy = -6; dy <= 6; dy++) if (W.getTile(s.world, Math.floor(P().x) + dx, Math.floor(P().y) + dy) === BLOCK.LAVA) lava = true;
  ok(lava, 'beside lava');
  await dbg('st_village');
  ok(s.timeOfDay === 0.5 && s.world.meta.villages.some(v => Math.abs(W.wrapDeltaX(P().x, v.cx)) <= 10), 'village at noon');
  await dbg('st_late');
  ok(s.inv.worn.every(Boolean) && Inv.countItem(s.inv, 'diamond') === 64 && P().maxHp === 150, 'late game kit');
  await dbg('st_new');
  ok(P().maxHp === 100 && s.inv.worn.every(w => !w) && !Inv.countItem(s.inv, 'diamond') && Inv.countItem(s.inv, 'wood_pick') === 1, 'new player');
});

await section('In Creative and in the catalog', async () => {
  const ids = DEBUG_OPTIONS.filter(o => !['items', 'gotoXY', 'saves'].includes(o.id)).map(o => o.id);
  ok(ids.every(id => T.canRun(id)), 'every option has an action');
  ok(new Set(DEBUG_OPTIONS.map(o => o.id)).size === DEBUG_OPTIONS.length, 'ids are unique');
  ok(DEBUG_TABS.every(t => DEBUG_OPTIONS.some(o => o.tab === t.id)), 'every tab has something');
  const missed = ids.filter(id => !used.has(id) && getOption(id).tab !== 'shrines');
  ok(!missed.length, 'every option was tried (' + (missed.join() || 'all') + ')');
  const c = await world('creative', 'Creative one');
  const r = await T.runDebug(c, 'hurt');
  ok(/keep you topped up/.test(r.msg), r.msg);
  ok((await T.runDebug(s, 'hurt')).ok === false, 'a world that is no longer open cannot be changed');
});

finish('debug');
